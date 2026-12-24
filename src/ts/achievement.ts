/**
 * Reads one achievement of a cached RetroAchievements game.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { formatNumber, formatPercent, positive, text } from "./format";

const BADGES = "https://media.retroachievements.org/Badge/";

/** The fields used here. Cached games can come from older plugin versions, so any field can be absent. */
export interface AchievementSource
{
	id?: number | null;
	title?: string | null;
	description?: string | null;
	points?: number | null;
	trueRatio?: number | null;
	badgeName?: string | null;
	numAwarded?: number | null;
	/** `YYYY-MM-DD HH:MM:SS` in UTC. */
	dateEarned?: unknown;
	dateEarnedHardcore?: unknown;
}

export interface AchievementSummary
{
	key: string;
	title: string;
	/** The mode it was earned in, undefined if it is locked. */
	mode?: "hardcore" | "casual";
	description?: string;
	badge?: string;
	points?: string;
	/** Share of the game's players who have it. */
	percent?: string;
}

/** RetroAchievements dates are in UTC, but do not always include a UTC designator. */
export function parseUtc(value: unknown): number | undefined
{
	const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|\+00:00)?$/.exec(text(value) ?? "");
	const time = match ? Date.parse(`${match[1]}T${match[2]}Z`) : NaN;
	return Number.isNaN(time) ? undefined : time;
}

export function describeAchievement(achievement: AchievementSource, key: string, players: number | undefined, earned: boolean, locale?: string): AchievementSummary
{
	const badge = text(achievement.badgeName);
	const points = positive(achievement.points);
	const awarded = positive(achievement.numAwarded) ?? 0;
	return {
		key,
		// "[m]" is an old way to mark missable achievements
		title: (text(achievement.title) ?? "").replace(/\[m\]/g, "").trim(),
		mode: !earned ? undefined : achievement.dateEarnedHardcore ? "hardcore" : "casual",
		description: text(achievement.description),
		badge: badge && `${BADGES}${badge}${earned ? "" : "_lock"}.png`,
		points: points === undefined ? undefined : formatNumber(points, locale),
		percent: players !== undefined && awarded <= players ? formatPercent(awarded / players, locale) : undefined,
	};
}
