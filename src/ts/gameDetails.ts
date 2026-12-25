/**
 * Playtime statistics and supported hashes of a game, as shown on its RetroAchievements page.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { formatNumber, formatPercent, formatPlaytime, positive, text } from "./format";

/** Raise when the stored shape changes, so that older files are downloaded again. */
export const GAME_DETAILS_VERSION = 2;

/** The site does not show a median that is based on fewer players than this. */
const MIN_SAMPLES_FOR_MEDIAN = 5;

export interface Milestone
{
	players: number;
	/** Seconds. */
	medianTime: number | null;
}

export interface GameHash
{
	name: string;
	md5: string;
	labels: string[];
}

/** Players by achievements earned: the first number is for one achievement, the last one for all of them. */
export interface Distribution
{
	hardcore: number[];
	/** Counts only what was not earned in hardcore. A player who used both modes is in both lists. */
	casual: number[];
}

export interface GameDetails
{
	version: number;
	fetchedAt: number;
	playersTotal: number;
	playersHardcore: number;
	beaten: Milestone;
	beatenHardcore: Milestone;
	completed: Milestone;
	mastered: Milestone;
	distribution: Distribution;
	hashes: GameHash[];
}

export interface StatCell
{
	players: string;
	/** Share of the players of the same mode. */
	percent?: string;
	/** Median time, unset when RetroAchievements has too little data. */
	time?: string;
}

export interface PlaytimeStats
{
	unlocked: { casual: StatCell; hardcore: StatCell; };
	beaten: { casual: StatCell; hardcore: StatCell; };
	/** Every achievement earned: "Completed" in casual, "Mastered" in hardcore. */
	finished: { casual: StatCell; hardcore: StatCell; };
}

function milestone(players: unknown, medianTime: unknown): Milestone
{
	return { players: positive(players) ?? 0, medianTime: positive(medianTime) ?? null };
}

/** An empty distribution arrives as an array, any other as an object with a count for every number of achievements. */
function toCounts(distribution: any): number[]
{
	const counts = Array.isArray(distribution) ? {} : distribution;
	return Array.from({ length: Object.keys(counts).length }, (_, i) => positive(counts[i + 1]) ?? 0);
}

/**
 * @param progression response of API_GetGameProgression
 * @param hardcoreDistribution response of API_GetAchievementDistribution with h=1: the number of
 * players by achievements earned. Its sum is the number of hardcore players, which no other endpoint has.
 * @param casualDistribution the same with h=0
 * @param hashes response of API_GetGameHashes
 */
export function parseGameDetails(progression: any, hardcoreDistribution: any, casualDistribution: any, hashes: any, fetchedAt: number): GameDetails
{
	const isMissing = (distribution: any) => !distribution || typeof distribution !== "object";
	if (!positive(progression?.ID) || isMissing(hardcoreDistribution) || isMissing(casualDistribution) || !Array.isArray(hashes?.Results))
	{
		throw new Error("unexpected response");
	}
	return {
		version: GAME_DETAILS_VERSION,
		fetchedAt,
		playersTotal: positive(progression.NumDistinctPlayers) ?? 0,
		playersHardcore: Object.values(hardcoreDistribution).reduce<number>((sum, count) => sum + (positive(count) ?? 0), 0),
		beaten: milestone(progression.TimesUsedInBeatMedian, progression.MedianTimeToBeat),
		beatenHardcore: milestone(progression.TimesUsedInHardcoreBeatMedian, progression.MedianTimeToBeatHardcore),
		completed: milestone(progression.TimesUsedInCompletionMedian, progression.MedianTimeToComplete),
		mastered: milestone(progression.TimesUsedInMasteryMedian, progression.MedianTimeToMaster),
		distribution: { hardcore: toCounts(hardcoreDistribution), casual: toCounts(casualDistribution) },
		hashes: hashes.Results.flatMap((hash: any): GameHash[] =>
		{
			const md5 = text(hash?.MD5);
			return md5 ? [{
				name: text(hash.Name) ?? md5,
				md5,
				// PHP turns a filtered list into an object with numeric keys
				labels: Object.values(hash.Labels ?? {}).filter((label): label is string => text(label) !== undefined),
			}] : [];
		}),
	};
}

export function isUsableGameDetails(value: any): value is GameDetails
{
	return value?.version === GAME_DETAILS_VERSION
		&& [value.fetchedAt, value.playersTotal, value.playersHardcore].every((number) => typeof number === "number")
		&& [value.beaten, value.beatenHardcore, value.completed, value.mastered].every((item) => typeof item?.players === "number")
		&& [value.distribution?.hardcore, value.distribution?.casual, value.hashes].every(Array.isArray);
}

function cell({ players, medianTime }: Milestone, modePlayers: number, locale?: string): StatCell
{
	return {
		players: formatNumber(players, locale),
		percent: modePlayers > 0 && players <= modePlayers ? formatPercent(players / modePlayers, locale) : undefined,
		time: players >= MIN_SAMPLES_FOR_MEDIAN ? formatPlaytime(medianTime, locale) : undefined,
	};
}

/** Returns undefined for a game nobody has played on RetroAchievements yet. */
export function buildPlaytimeStats(details: GameDetails, locale?: string): PlaytimeStats | undefined
{
	if (details.playersTotal === 0)
	{
		return undefined;
	}
	const hardcore = details.playersHardcore;
	const casual = Math.max(0, details.playersTotal - hardcore);
	return {
		unlocked: { casual: { players: formatNumber(casual, locale) }, hardcore: { players: formatNumber(hardcore, locale) } },
		beaten: { casual: cell(details.beaten, casual, locale), hardcore: cell(details.beatenHardcore, hardcore, locale) },
		finished: { casual: cell(details.completed, casual, locale), hardcore: cell(details.mastered, hardcore, locale) },
	};
}
