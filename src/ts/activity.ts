/**
 * Turns a cached RetroAchievements game into the feed shown in the Activity tab.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { formatNumber, formatPercent, positive, supportedLocale, text } from "./format";

const BADGES = "https://media.retroachievements.org/Badge/";

const MAX_NEXT = 3;

interface AchievementSource
{
	id?: number | null;
	title?: string | null;
	description?: string | null;
	points?: number | null;
	badgeName?: string | null;
	numAwarded?: number | null;
	/** `YYYY-MM-DD HH:MM:SS` in UTC. */
	dateEarned?: unknown;
	dateEarnedHardcore?: unknown;
}

/** The fields used here. Cached games can come from older plugin versions, so any field can be absent. */
export interface ActivitySource
{
	numDistinctPlayers?: number | null;
	achievements?: Record<string, AchievementSource> | null;
}

export interface ActivityAchievement
{
	key: string;
	title: string;
	description?: string;
	badge?: string;
	points?: string;
	/** Share of the game's players who have it. */
	percent?: string;
}

export interface EarnedAchievement extends ActivityAchievement
{
	hardcore: boolean;
	time: string;
}

export interface ActivityDay
{
	key: string;
	title: string;
	items: EarnedAchievement[];
}

export interface Activity
{
	/** Suggested next: the locked achievements that most players have earned. */
	next: ActivityAchievement[];
	/** Newest first, also within a day. */
	days: ActivityDay[];
}

/** RetroAchievements dates are in UTC, but do not always include a UTC designator. */
export function parseUtc(value: unknown): number | undefined
{
	const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|\+00:00)?$/.exec(text(value) ?? "");
	const time = match ? Date.parse(`${match[1]}T${match[2]}Z`) : NaN;
	return Number.isNaN(time) ? undefined : time;
}

function describe(achievement: AchievementSource, key: string, players: number | undefined, earned: boolean, locale?: string): ActivityAchievement
{
	const badge = text(achievement.badgeName);
	const points = positive(achievement.points);
	const awarded = positive(achievement.numAwarded) ?? 0;
	return {
		key,
		// "[m]" is an old way to mark missable achievements
		title: (text(achievement.title) ?? "").replace(/\[m\]/g, "").trim(),
		description: text(achievement.description),
		badge: badge && `${BADGES}${badge}${earned ? "" : "_lock"}.png`,
		points: points === undefined ? undefined : formatNumber(points, locale),
		percent: players !== undefined && awarded <= players ? formatPercent(awarded / players, locale) : undefined,
	};
}

/**
 * Returns undefined when there is nothing to show.
 * @param timeZone defaults to the time zone of the device
 */
export function buildActivity(game: ActivitySource | null | undefined, locale?: string, timeZone?: string): Activity | undefined
{
	const players = positive(game?.numDistinctPlayers);
	const missing: Array<{ awarded: number; item: ActivityAchievement; }> = [];
	const earned: Array<{ at: number; item: EarnedAchievement; }> = [];
	const timeFormat = new Intl.DateTimeFormat(supportedLocale(locale), { timeZone, hour: "numeric", minute: "2-digit" });

	for (const [key, achievement] of Object.entries(game?.achievements ?? {}))
	{
		if (!text(achievement?.title))
		{
			continue;
		}
		// The same date as in the achievement list: hardcore first
		const date = achievement.dateEarnedHardcore || achievement.dateEarned;
		if (!date)
		{
			missing.push({ awarded: positive(achievement.numAwarded) ?? 0, item: describe(achievement, key, players, false, locale) });
			continue;
		}
		const at = parseUtc(date);
		if (at !== undefined)
		{
			earned.push({
				at,
				item: {
					...describe(achievement, key, players, true, locale),
					hardcore: Boolean(achievement.dateEarnedHardcore),
					time: timeFormat.format(at),
				},
			});
		}
	}

	const dayFormat = new Intl.DateTimeFormat(supportedLocale(locale), { timeZone, year: "numeric", month: "long", day: "numeric" });
	const days: ActivityDay[] = [];
	for (const { at, item } of earned.sort((a, b) => b.at - a.at))
	{
		const title = dayFormat.format(at);
		const last = days[days.length - 1];
		if (last?.title === title)
		{
			last.items.push(item);
		} else
		{
			days.push({ key: title, title, items: [item] });
		}
	}

	const next = missing.sort((a, b) => b.awarded - a.awarded).slice(0, MAX_NEXT).map(({ item }) => item);
	return next.length > 0 || days.length > 0 ? { next, days } : undefined;
}
