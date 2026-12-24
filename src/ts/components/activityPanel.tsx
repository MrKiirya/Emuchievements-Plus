import React, { CSSProperties, memo, RefObject, useEffect, useMemo, useRef, useState, VFC } from "react";
import { Focusable } from "@decky/ui";
import { FaStopwatch } from "react-icons/fa";
import { AchievementSummary } from "../achievement";
import { Activity, ActivityDay, ActivityRecord, ActivitySource, buildActivity, EarnedAchievement } from "../activity";
import { GameRecordsLoader } from "../GameRecordsLoader";
import { EmuchievementsState } from "../hooks/achievementsContext";
import { format, useTranslations } from "../useTranslations";
import { AchievementBadge, AwardIcon, AWARDS } from "./achievementBadge";
import { OpenAchievement, useOpenAchievement, useReturn } from "./achievementLink";
import { focusable, PanelBoundary, steadyScroll, steamLocale, useCachedGame, useGameData } from "./gamePagePanel";

const PANEL = "activity";

/** Number of badges that fit next to the label. */
const MAX_SMALL_BADGES = 8;

const styles: Record<string, CSSProperties> = {
	panel: { display: "flex", flexDirection: "column", gap: "24px", padding: "16px 24px 24px" },
	header: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "8px" },
	heading: { fontSize: "16px", lineHeight: "20px", fontWeight: 700, color: "#fff" },
	dayTitle: { display: "flex", alignItems: "center", gap: "12px" },
	award: { display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", lineHeight: "20px" },
	count: { fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	next: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "12px" },
	card: { display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "4px", padding: "12px 10px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	cardTop: { display: "flex", gap: "12px" },
	items: { display: "flex", flexDirection: "column", gap: "4px" },
	row: { display: "flex", alignItems: "center", gap: "16px", padding: "10px 16px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	recordIcon: { width: "48px", height: "48px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "24px", color: "#8b929a" },
	body: { flex: 1, minWidth: 0 },
	title: { fontSize: "14px", lineHeight: "20px", color: "#fff", overflowWrap: "anywhere" },
	text: { fontSize: "12px", lineHeight: "16px", color: "#8b929a", overflowWrap: "anywhere" },
	badges: { display: "flex", gap: "6px" },
	side: { flexShrink: 0, textAlign: "right", fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	time: { fontSize: "14px", lineHeight: "20px", color: "#dcdedf" },
};

function useFacts(): (achievement: AchievementSummary) => string
{
	const t = useTranslations();
	return ({ points, percent }) => [
		points && format(t("activityPoints"), points),
		percent && format(t("activityPlayers"), percent),
	].filter(Boolean).join(" · ");
}

const NextAchievements: VFC<{ achievements: AchievementSummary[]; onOpen: OpenAchievement; }> = ({ achievements, onOpen }) =>
{
	const t = useTranslations();
	const facts = useFacts();
	return (
		<div>
			<div style={styles.header}>
				<div style={styles.heading}>{t("activityNext")}</div>
			</div>
			<Focusable flow-children="row" style={styles.next}>
				{achievements.map((achievement) => (
					<Focusable key={achievement.key} data-achievement={achievement.key} style={styles.card} onActivate={({ currentTarget }) => onOpen(achievement, currentTarget)} onOKActionDescription={t("activityOpenAchievements")}>
						<div style={styles.cardTop}>
							<AchievementBadge achievement={achievement} size={48} />
							<div style={styles.body}>
								<div style={styles.title}>{achievement.title}</div>
								<div style={styles.text}>{achievement.description}</div>
							</div>
						</div>
						<div style={styles.text}>{facts(achievement)}</div>
					</Focusable>
				))}
			</Focusable>
		</div>
	);
};

const AchievementRow: VFC<{ item: EarnedAchievement; onOpen: OpenAchievement; rowRef?: RefObject<HTMLDivElement>; }> = ({ item, onOpen, rowRef }) =>
{
	const t = useTranslations();
	const facts = useFacts();
	return (
		<Focusable ref={rowRef} data-achievement={item.key} style={styles.row} onActivate={({ currentTarget }) => onOpen(item, currentTarget)} onOKActionDescription={t("activityOpenAchievements")}>
			<AchievementBadge achievement={item} size={48} />
			<div style={styles.body}>
				<div style={styles.title}>{item.title}</div>
				<div style={styles.text}>{item.description}</div>
			</div>
			<div style={styles.side}>
				<div style={styles.time}>{item.time}</div>
				<div>{facts(item)}</div>
			</div>
		</Focusable>
	);
};

const RecordRow: VFC<{ item: ActivityRecord; }> = ({ item }) =>
{
	const t = useTranslations();
	return (
		<Focusable {...focusable} style={styles.row}>
			<div style={styles.recordIcon}><FaStopwatch /></div>
			<div style={styles.body}>
				<div style={styles.title}>{format(t("activityRecord"), item.title)} · {item.score}</div>
				<div style={styles.text}>{item.description}</div>
			</div>
			<div style={styles.side}>
				<div style={styles.time}>{item.time}</div>
				{item.rank && <div>{format(t("activityRank"), item.rank)}</div>}
			</div>
		</Focusable>
	);
};

/** The achievements of a long day that are not among its rarest ones. */
const MoreAchievements: VFC<{ achievements: EarnedAchievement[]; onOpen: OpenAchievement; returnTo?: string; }> = ({ achievements, onOpen, returnTo }) =>
{
	const t = useTranslations();
	const [open, setOpen] = useState(() => achievements.some(({ key }) => key === returnTo));
	const openedByUser = useRef(false);
	const firstRow = useRef<HTMLDivElement>(null);
	useEffect(() =>
	{
		// The button moves below the new rows, so the first of them is selected
		if (open && openedByUser.current)
		{
			firstRow.current?.focus();
		}
	}, [open]);
	const toggle = () =>
	{
		openedByUser.current = true;
		setOpen(!open);
	};
	const label = open ? t("activityShowLess") : format(t("activityShowMore"), achievements.length);
	return (
		<>
			{open && achievements.map((item, i) => <AchievementRow key={item.key} item={item} onOpen={onOpen} rowRef={i === 0 ? firstRow : undefined} />)}
			<Focusable style={styles.row} onActivate={toggle} onOKActionDescription={label}>
				{!open && <div style={styles.badges}>
					{achievements.slice(0, MAX_SMALL_BADGES).map((item) => <AchievementBadge key={item.key} achievement={item} size={28} />)}
				</div>}
				<div style={styles.title}>{label}</div>
			</Focusable>
		</>
	);
};

const Day: VFC<{ day: ActivityDay; onOpen: OpenAchievement; returnTo?: string; }> = ({ day, onOpen, returnTo }) =>
{
	const t = useTranslations();
	return (
		<div>
			<div style={styles.header}>
				<div style={styles.dayTitle}>
					<div style={styles.heading}>{day.title}</div>
					{day.award && <div style={{ ...styles.award, color: AWARDS[day.award].color }}>
						<AwardIcon award={day.award} size={16} />
						{t(AWARDS[day.award].label)}
					</div>}
				</div>
				<div style={styles.count}>
					{[
						day.achievements > 0 && format(t("activityAchievementCount"), day.achievements),
						day.records > 0 && format(t("activityRecordCount"), day.records),
					].filter(Boolean).join(" · ")}
				</div>
			</div>
			<div style={styles.items}>
				{day.items.map((item) => item.kind === "record"
					? <RecordRow key={item.key} item={item} />
					: <AchievementRow key={item.key} item={item} onOpen={onOpen} />)}
				{day.more.length > 0 && <MoreAchievements achievements={day.more} onOpen={onOpen} returnTo={returnTo} />}
			</div>
		</div>
	);
};

/** Memoized: a library scan sends many updates, and a feed can have more than a hundred rows. */
const ActivityView = memo<{ activity: Activity; onOpen: OpenAchievement; }>(({ activity, onOpen }) =>
{
	const panel = useRef<HTMLDivElement>(null);
	const returnTo = useReturn(PANEL, panel);
	return (
		<Focusable ref={panel} {...steadyScroll} style={styles.panel}>
			{activity.next.length > 0 && <NextAchievements achievements={activity.next} onOpen={onOpen} />}
			{activity.days.map((day) => <Day key={day.key} day={day} onOpen={onOpen} returnTo={returnTo} />)}
		</Focusable>
	);
});

const ActivityContent: VFC<{ appId: number; state: EmuchievementsState; loader: GameRecordsLoader; }> = ({ appId, state, loader }) =>
{
	const enabled = state.settings.general.activity !== false;
	const game = useCachedGame<ActivitySource & { id: number; }>(appId, state, enabled);
	const records = useGameData(loader, enabled ? game?.id : undefined, game);
	const locale = steamLocale();
	const activity = useMemo(() => enabled ? buildActivity(game, records?.records, locale) : undefined, [enabled, game, records, locale]);
	const openAchievements = useOpenAchievement(appId, PANEL);
	return activity ? <ActivityView activity={activity} onOpen={openAchievements} /> : null;
};

export const ActivityPanel: VFC<{ appId: number; state: EmuchievementsState; loader: GameRecordsLoader; onError(error: unknown): void; }> = ({ onError, ...props }) => (
	<PanelBoundary onError={onError}>
		<ActivityContent {...props} />
	</PanelBoundary>
);
