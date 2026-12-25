import React, { CSSProperties, memo, ReactNode, useMemo, useRef, useState, VFC } from "react";
import { Focusable } from "@decky/ui";
import { withoutSection } from "../GamePageTabs";
import { GameDataLoader } from "../GameDataLoader";
import { buildDistribution, DistributionChart } from "../distribution";
import { GameDetails } from "../gameDetails";
import { AchievementRow, buildProgress, Progress, ProgressSource } from "../progress";
import { EmuchievementsState } from "../hooks/achievementsContext";
import { format, useTranslations } from "../useTranslations";
import { AchievementBadge, AwardIcon, AWARDS, MODE_COLORS } from "./achievementBadge";
import { OpenAchievement, useOpenAchievement, useReturn } from "./achievementLink";
import { Distribution } from "./distributionChart";
import { PanelBoundary, steadyScroll, steamLocale, useCachedGame, useGameData } from "./gamePagePanel";

const PANEL = "your-stuff";

const BADGE_SIZE = 48;

const styles: Record<string, CSSProperties> = {
	panel: { padding: "16px 24px 8px" },
	heading: { fontSize: "16px", lineHeight: "20px", fontWeight: 700, color: "#fff", marginBottom: "8px" },
	card: { borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)", padding: "16px" },
	// Room for the focus ring, without moving the content
	summary: { borderRadius: "4px", padding: "8px", margin: "-8px" },
	date: { marginLeft: "8px", fontSize: "14px", color: "#8b929a" },
	award: { display: "flex", alignItems: "center", gap: "12px" },
	body: { flex: 1, minWidth: 0 },
	title: { fontSize: "16px", lineHeight: "22px", color: "#fff" },
	text: { fontSize: "12px", lineHeight: "16px", color: "#8b929a", overflowWrap: "anywhere" },
	modes: { display: "flex", gap: "16px", fontSize: "14px", lineHeight: "20px" },
	bar: { display: "flex", height: "8px", margin: "12px 0", borderRadius: "4px", overflow: "hidden", background: "rgba(0, 0, 0, 0.5)" },
	stats: { display: "flex", justifyContent: "space-between", gap: "12px" },
	value: { fontSize: "14px", lineHeight: "20px", color: "#fff" },
	row: { marginTop: "16px" },
	badges: { display: "flex", gap: "8px", margin: "6px 0" },
	badge: { borderRadius: "4px" },
	more: {
		display: "flex", alignItems: "center", justifyContent: "center", width: `${BADGE_SIZE}px`, height: `${BADGE_SIZE}px`,
		borderRadius: "4px", background: "rgba(255, 255, 255, 0.1)", color: "#dcdedf", fontSize: "14px",
	},
};

/** Opens the whole list. */
const Summary: VFC<{ progress: Progress; onOpen: OpenAchievement; }> = ({ progress, onOpen }) =>
{
	const t = useTranslations();
	const { award, total, earned, hardcore, casual, left, points } = progress;
	const part = (count: number, color: string): CSSProperties => ({ width: `${100 * count / total}%`, background: color });
	const stats: Array<[string, string | undefined]> = [
		[t("gameInfoPoints"), `${points.earned} / ${points.possible}`],
		[t("progressRetroPoints"), progress.retroPoints],
		[t("progressPlaytime"), progress.playtime],
		[t("progressFirst"), progress.first],
		[t("progressLast"), progress.last],
	];
	return (
		<Focusable
			data-achievement="summary"
			style={styles.summary}
			onActivate={({ currentTarget }) => onOpen(undefined, currentTarget)}
			onOKActionDescription={t("progressViewAll")}
		>
			<div style={styles.award}>
				<AwardIcon award={award?.kind} size={28} />
				<div style={styles.body}>
					<div style={styles.title}>
						{t(award ? AWARDS[award.kind].label : earned > 0 ? "awardNone" : "awardNotStarted")}
						{award?.date && <span style={styles.date}>{award.date}</span>}
					</div>
					<div style={styles.text}>
						{[format(t("progressCount"), String(earned), total), left > 0 && format(t("progressLeft"), left)].filter(Boolean).join(" · ")}
					</div>
				</div>
				<div style={styles.modes}>
					{hardcore > 0 && <div style={{ color: MODE_COLORS.hardcore }}>{format(t("progressHardcore"), hardcore)}</div>}
					{casual > 0 && <div style={{ color: MODE_COLORS.casual }}>{format(t("progressCasual"), casual)}</div>}
				</div>
			</div>
			<div style={styles.bar}>
				<div style={part(hardcore, MODE_COLORS.hardcore)} />
				<div style={part(casual, MODE_COLORS.casual)} />
			</div>
			{earned > 0 && <div style={styles.stats}>
				{stats.map(([label, value]) => value && <div key={label}>
					<div style={styles.value}>{value}</div>
					<div style={styles.text}>{label}</div>
				</div>)}
			</div>}
		</Focusable>
	);
};

/** Steam reports gamepad focus separately. The browser sends no focus event while its window is in the background. */
const onSelected = (select: () => void) => ({ onFocus: select, onGamepadFocus: select });

/** A row of badges. The text below describes the selected badge, or the first one if none has been selected. */
const Badges: VFC<{ id: string; title: string; row: AchievementRow; onOpen: OpenAchievement; }> = ({ id, title, row, onOpen }) =>
{
	const t = useTranslations();
	/** Key of the selected badge, null for the button after the badges. */
	const [selected, setSelected] = useState<string | null>();
	// The row can change while the tab is open
	const shown = selected === null && row.more > 0 ? undefined : row.items.find(({ key }) => key === selected) ?? row.items[0];
	if (row.items.length === 0)
	{
		return null;
	}
	const facts = shown && [
		shown.description,
		shown.points && format(t("activityPoints"), shown.points),
		shown.percent && format(t("activityPlayers"), shown.percent),
	];
	return (
		<div style={styles.row}>
			<div style={styles.text}>{title}</div>
			<Focusable flow-children="row" style={styles.badges}>
				{row.items.map((item) => (
					<Focusable
						key={item.key}
						data-achievement={`${id}-${item.key}`}
						style={styles.badge}
						{...onSelected(() => setSelected(item.key))}
						onActivate={({ currentTarget }) => onOpen(item, currentTarget)}
						onOKActionDescription={t("activityOpenAchievements")}
					>
						<AchievementBadge achievement={item} size={BADGE_SIZE} />
					</Focusable>
				))}
				{row.more > 0 && <Focusable
					data-achievement={`${id}-more`}
					style={styles.more}
					{...onSelected(() => setSelected(null))}
					onActivate={({ currentTarget }) => onOpen(undefined, currentTarget)}
					onOKActionDescription={t("progressViewAll")}
				>+{row.more}</Focusable>}
			</Focusable>
			<div style={styles.value}>{shown ? shown.title : t("progressViewAll")}</div>
			<div style={styles.text}>{facts ? facts.filter(Boolean).join(" · ") : "\u00a0"}</div>
		</div>
	);
};

/** Memoized: a library scan sends many updates. */
const ProgressView = memo<{ progress: Progress; chart?: DistributionChart; onOpen: OpenAchievement; onError(error: unknown): void; }>(({ progress, chart, onOpen, onError }) =>
{
	const t = useTranslations();
	const panel = useRef<HTMLDivElement>(null);
	useReturn(PANEL, panel);
	return (
		<Focusable ref={panel} {...steadyScroll} style={styles.panel}>
			<div style={styles.heading}>{t("achievements")}</div>
			<div style={styles.card}>
				<Summary progress={progress} onOpen={onOpen} />
				<Badges id="recent" title={t("progressRecent")} row={progress.recent} onOpen={onOpen} />
				<Badges id="rarest" title={t("progressRarest")} row={progress.rarest} onOpen={onOpen} />
				<Badges id="retry" title={format(t("progressRetry"), progress.retry.total)} row={progress.retry} onOpen={onOpen} />
				<Badges id="missing" title={format(t("progressMissing"), progress.missing.total)} row={progress.missing} onOpen={onOpen} />
			</div>
			{chart && <PanelBoundary onError={onError}>
				<div style={{ ...styles.heading, marginTop: "24px" }}>{t("distributionTitle")}</div>
				<Distribution chart={chart} />
			</PanelBoundary>}
		</Focusable>
	);
});

interface YourStuffProps
{
	appId: number;
	state: EmuchievementsState;
	loader: GameDataLoader<GameDetails>;
	steamContent: ReactNode;
	onError(error: unknown): void;
}

const YourStuffContent: VFC<YourStuffProps> = ({ appId, state, loader, steamContent, onError }) =>
{
	const { game_page, your_stuff } = state.settings.general;
	const enabled = Boolean(game_page) && your_stuff !== false;
	const game = useCachedGame<ProgressSource & { id: number; }>(appId, state, enabled);
	const locale = steamLocale();
	const progress = useMemo(() => enabled ? buildProgress(game, locale) : undefined, [enabled, game, locale]);
	const details = useGameData(loader, progress && game?.id);
	const chart = useMemo(() => details && progress && buildDistribution(details.distribution, progress, locale), [details, progress, locale]);
	const otherSections = useMemo(() => withoutSection(steamContent, "achievements"), [steamContent]);
	const openAchievement = useOpenAchievement(appId, PANEL);
	return <>
		{progress && <ProgressView progress={progress} chart={chart} onOpen={openAchievement} onError={onError} />}
		{progress ? otherSections : steamContent}
	</>;
};

/** Replaces Steam's achievements while there is something to show, and keeps its other sections. */
export const YourStuffPanel: VFC<YourStuffProps> = (props) => (
	<PanelBoundary onError={props.onError} fallback={props.steamContent}>
		<YourStuffContent {...props} />
	</PanelBoundary>
);
