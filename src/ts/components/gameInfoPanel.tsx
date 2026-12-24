import React, { CSSProperties, useEffect, useRef, useState, VFC } from "react";
import { DialogButton, Focusable } from "@decky/ui";
import { EmuchievementsState } from "../hooks/achievementsContext";
import { buildPlaytimeStats, GameDetails, GameHash, PlaytimeStats, StatCell } from "../gameDetails";
import { GameDetailsLoader } from "../GameDetailsLoader";
import { buildGameInfo, GameInfo, GameInfoSource } from "../gameInfo";
import { hideShortcutNote } from "../shortcutNote";
import { format, useTranslations } from "../useTranslations";
import { focusable, PanelBoundary, RemoteImage, steamLocale, useCachedGame } from "./gamePagePanel";

const styles: Record<string, CSSProperties> = {
	panel: { display: "flex", flexDirection: "column", gap: "16px", padding: "16px 24px 24px" },
	summary: { display: "flex", gap: "24px", padding: "16px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	boxArt: { width: "150px", maxHeight: "220px", objectFit: "contain", objectPosition: "top", flexShrink: 0 },
	body: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "16px" },
	title: { fontSize: "22px", lineHeight: "28px", fontWeight: 700, color: "#fff" },
	facts: { display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: "16px", rowGap: "4px", fontSize: "14px", lineHeight: "20px" },
	label: { color: "#8b929a" },
	value: { color: "#dcdedf", overflowWrap: "anywhere" },
	stats: { display: "flex", flexWrap: "wrap", gap: "12px 32px" },
	statValue: { fontSize: "18px", lineHeight: "24px", color: "#fff" },
	statLabel: { fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	block: { padding: "16px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	heading: { marginBottom: "12px", fontSize: "16px", lineHeight: "20px", fontWeight: 700, color: "#fff" },
	table: { display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px 16px", fontSize: "14px", lineHeight: "20px" },
	hash: { padding: "8px 16px" },
	hashName: { fontSize: "14px", lineHeight: "20px", color: "#dcdedf", overflowWrap: "anywhere" },
	hashValue: { fontSize: "12px", lineHeight: "16px", fontFamily: "monospace", color: "#8b929a", overflowWrap: "anywhere" },
	screenshots: { display: "flex", gap: "16px" },
	screenshotFrame: { flex: "0 1 50%", minWidth: 0, borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	screenshot: { display: "block", width: "100%", height: "220px", objectFit: "contain" },
};

const Screenshot: VFC<{ src: string; }> = ({ src }) =>
{
	const [failed, setFailed] = useState(false);
	return failed ? null : (
		<Focusable {...focusable} style={styles.screenshotFrame}>
			<RemoteImage src={src} style={styles.screenshot} onFailed={() => setFailed(true)} />
		</Focusable>
	);
};

const Stat: VFC<{ label: string; value: string; }> = ({ label, value }) => (
	<div>
		<div style={styles.statValue}>{value}</div>
		<div style={styles.statLabel}>{label}</div>
	</div>
);

const Cell: VFC<{ cell: StatCell; timed?: boolean; }> = ({ cell, timed }) =>
{
	const t = useTranslations();
	return (
		<div>
			{timed && <div style={styles.value}>{cell.time ?? t("gameInfoNotEnoughData")}</div>}
			<div style={timed ? styles.statLabel : styles.value}>
				{format(t("gameInfoPlayerCount"), cell.players)}{cell.percent && ` (${cell.percent})`}
			</div>
		</div>
	);
};

const PlaytimeStatsView: VFC<{ stats: PlaytimeStats; }> = ({ stats }) =>
{
	const t = useTranslations();
	return (
		<Focusable {...focusable} style={styles.block}>
			<div style={styles.heading}>{t("gameInfoPlaytimeStats")}</div>
			<div style={styles.table}>
				<div style={styles.label}>{t("gameInfoMedianTime")}</div>
				<div style={styles.label}>{t("gameInfoCasual")}</div>
				<div style={styles.label}>{t("gameInfoHardcore")}</div>
				<div>{t("gameInfoUnlocked")}</div>
				<Cell cell={stats.unlocked.casual} />
				<Cell cell={stats.unlocked.hardcore} />
				<div>{t("gameInfoBeaten")}</div>
				<Cell cell={stats.beaten.casual} timed />
				<Cell cell={stats.beaten.hardcore} timed />
				<div>{t("gameInfoFinished")}</div>
				<Cell cell={stats.finished.casual} timed />
				<Cell cell={stats.finished.hardcore} timed />
			</div>
		</Focusable>
	);
};

/** Collapsed by default, because some games have dozens of hashes. */
const HashList: VFC<{ hashes: GameHash[]; }> = ({ hashes }) =>
{
	const t = useTranslations();
	const [open, setOpen] = useState(false);
	return (
		<Focusable>
			<DialogButton onClick={() => setOpen(!open)}>
				{format(t(open ? "gameInfoHideHashes" : "gameInfoShowHashes"), hashes.length)}
			</DialogButton>
			{open && hashes.map(({ md5, name, labels }) => (
				<Focusable key={md5} {...focusable} style={styles.hash}>
					<div style={styles.hashName}>{name}</div>
					<div style={styles.hashValue}>{[md5, ...labels].join(" · ")}</div>
				</Focusable>
			))}
		</Focusable>
	);
};

const GameInfoView: VFC<{ info: GameInfo; details?: GameDetails; locale?: string; }> = ({ info, details, locale }) =>
{
	const t = useTranslations();
	const facts: Array<[string, string | undefined]> = [
		[t("gameInfoPlatform"), info.platform],
		[t("gameInfoDeveloper"), info.developer],
		[t("gameInfoPublisher"), info.publisher],
		[t("gameInfoGenre"), info.genre],
		[t("gameInfoReleased"), info.released],
	];
	const panel = useRef<HTMLDivElement>(null);
	useEffect(() =>
	{
		const tab = panel.current?.closest("[role=tabpanel]");
		// Missing in Decky's types
		const steam = window.LocalizationManager as { LocalizeString?(token: string): unknown; } | undefined;
		return tab ? hideShortcutNote(tab, steam?.LocalizeString?.("#AppDetails_Shortcut_Explanation")) : undefined;
	}, []);
	const stats = details && buildPlaytimeStats(details, locale);

	return (
		<Focusable ref={panel} style={styles.panel}>
			<Focusable {...focusable} style={styles.summary}>
				{info.boxArt && <RemoteImage key={info.boxArt} src={info.boxArt} style={styles.boxArt} />}
				<div style={styles.body}>
					{info.title && <div style={styles.title}>{info.title}</div>}
					<div style={styles.facts}>
						{facts.map(([label, value]) => value && <React.Fragment key={label}>
							<div style={styles.label}>{label}</div>
							<div style={styles.value}>{value}</div>
						</React.Fragment>)}
					</div>
					<div style={styles.stats}>
						{info.achievements && <Stat label={t("achievements")} value={info.achievements} />}
						{info.points && <Stat label={t("gameInfoPoints")} value={info.points} />}
						{info.players && <Stat label={t("gameInfoPlayers")} value={info.players} />}
					</div>
				</div>
			</Focusable>
			{stats && <PlaytimeStatsView stats={stats} />}
			{info.screenshots.length > 0 && <Focusable flow-children="row" style={styles.screenshots}>
				{info.screenshots.map((src) => <Screenshot key={src} src={src} />)}
			</Focusable>}
			{details && details.hashes.length > 0 && <HashList hashes={details.hashes} />}
		</Focusable>
	);
};

function useGameDetails(loader: GameDetailsLoader, gameId: number | undefined): GameDetails | undefined
{
	const [loaded, setLoaded] = useState<{ gameId: number; details: GameDetails; }>();
	useEffect(() =>
	{
		if (gameId === undefined)
		{
			return;
		}
		let active = true;
		void loader.load(gameId, (details) => active && setLoaded({ gameId, details }));
		return () =>
		{
			active = false;
		};
	}, [loader, gameId]);
	// The game can be matched again while the tab is open
	return loaded?.gameId === gameId ? loaded?.details : undefined;
}

const GameInfoContent: VFC<{ appId: number; state: EmuchievementsState; loader: GameDetailsLoader; }> = ({ appId, state, loader }) =>
{
	const enabled = state.settings.general.game_info !== false;
	const shown = useCachedGame<GameInfoSource & { id: number; }>(appId, state, enabled);
	const gameId = enabled ? shown?.id : undefined;
	const details = useGameDetails(loader, gameId);
	if (!enabled)
	{
		return null;
	}

	const locale = steamLocale();
	const info = buildGameInfo(shown, locale);
	return info ? <GameInfoView info={info} details={details} locale={locale} /> : null;
};

export const GameInfoPanel: VFC<{ appId: number; state: EmuchievementsState; loader: GameDetailsLoader; onError(error: unknown): void; }> = ({ onError, ...props }) => (
	<PanelBoundary onError={onError}>
		<GameInfoContent {...props} />
	</PanelBoundary>
);
