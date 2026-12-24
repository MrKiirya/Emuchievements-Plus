/**
 * Turns a cached RetroAchievements game into the achievements block of the Your Stuff tab.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { AchievementSource, AchievementSummary, describeAchievement, parseUtc } from "./achievement";
import { AwardKind, AwardSource, findAward } from "./award";
import { formatNumber, formatPlaytime, positive, supportedLocale, text } from "./format";

/** Number of badges that fit in a row next to the button for the remaining ones. */
const MAX_ROW = 12;

export interface ProgressSource extends AwardSource
{
	numDistinctPlayers?: number | null;
	/** In seconds. */
	userTotalPlaytime?: number | null;
}

export interface AchievementRow
{
	items: AchievementSummary[];
	total: number;
	/** Number of achievements not included in the items. */
	more: number;
}

export interface Progress
{
	award?: { kind: AwardKind; date?: string; };
	total: number;
	/** In any mode. */
	earned: number;
	hardcore: number;
	/** Earned in casual mode only. */
	casual: number;
	/** Number of achievements left for the "Mastered" award. */
	left: number;
	points: { earned: string; possible: string; };
	/** Points weighted by rarity. RetroAchievements gives them for hardcore only. */
	retroPoints: string;
	/** Measured by RetroAchievements. */
	playtime?: string;
	/** Day of the user's first achievement, unless it is the only one. */
	first?: string;
	/** Day of the user's last achievement. */
	last?: string;
	/** Newest first. */
	recent: AchievementRow;
	/** Empty while the recent row already shows every earned achievement. */
	rarest: AchievementRow;
	/** Earned in casual mode only, the most common ones first. */
	retry: AchievementRow;
	/** The most common ones first. */
	missing: AchievementRow;
}

interface Entry
{
	source: AchievementSource;
	item: AchievementSummary;
	at: number;
	awarded: number;
}

function toRow(entries: Entry[]): AchievementRow
{
	// The button would take as much space as the single achievement it hides
	const shown = entries.length <= MAX_ROW + 1 ? entries.length : MAX_ROW;
	return { items: entries.slice(0, shown).map(({ item }) => item), total: entries.length, more: entries.length - shown };
}

/**
 * Returns undefined when the game has no achievements.
 * @param timeZone defaults to the time zone of the device
 */
export function buildProgress(game: ProgressSource | null | undefined, locale?: string, timeZone?: string): Progress | undefined
{
	const players = positive(game?.numDistinctPlayers);
	const entries = Object.entries(game?.achievements ?? {})
		.filter(([, source]) => text(source?.title))
		.map(([key, source]): Entry =>
		{
			// The same date as in the achievement list: hardcore first
			const date = source.dateEarnedHardcore || source.dateEarned;
			return {
				source,
				item: describeAchievement(source, key, players, Boolean(date), locale),
				at: parseUtc(date) ?? 0,
				awarded: positive(source.numAwarded) ?? 0,
			};
		});
	if (entries.length === 0)
	{
		return undefined;
	}

	const byAwarded = (a: Entry, b: Entry) => b.awarded - a.awarded;
	const earned = entries.filter(({ item }) => item.mode).sort((a, b) => b.at - a.at);
	const hardcore = earned.filter(({ item }) => item.mode === "hardcore");
	const casual = earned.filter(({ item }) => item.mode === "casual").sort(byAwarded);
	const sum = (list: Entry[], field: "points" | "trueRatio") =>
		formatNumber(list.reduce((total, { source }) => total + (positive(source[field]) ?? 0), 0), locale);
	const recent = toRow(earned);
	const rarest = recent.more > 0 ? earned.filter(({ awarded }) => awarded).sort((a, b) => a.awarded - b.awarded).slice(0, MAX_ROW) : [];
	const dated = earned.filter(({ at }) => at);
	const dateFormat = new Intl.DateTimeFormat(supportedLocale(locale), { timeZone, year: "numeric", month: "short", day: "numeric" });
	const formatDate = (at: number | undefined) => at ? dateFormat.format(at) : undefined;
	const award = findAward(game);

	return {
		award: award && { kind: award.kind, date: formatDate(award.at) },
		total: entries.length,
		earned: earned.length,
		hardcore: hardcore.length,
		casual: casual.length,
		left: entries.length - hardcore.length,
		points: { earned: sum(earned, "points"), possible: sum(entries, "points") },
		retroPoints: sum(hardcore, "trueRatio"),
		playtime: formatPlaytime(game?.userTotalPlaytime, locale),
		first: formatDate(dated.length > 1 ? dated[dated.length - 1].at : undefined),
		last: formatDate(earned[0]?.at),
		recent,
		rarest: toRow(rarest),
		retry: toRow(casual),
		missing: toRow(entries.filter(({ item }) => !item.mode).sort(byAwarded)),
	};
}
