/**
 * Turns a cached RetroAchievements game into the feed shown in the Activity tab.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { AchievementSummary, describeAchievement, parseUtc } from "./achievement";
import { AwardKind, AwardSource, findAward } from "./award";
import { formatNumber, positive, supportedLocale, text } from "./format";
import { GameRecord } from "./gameRecords";

const MAX_NEXT = 3;

/** A day with more achievements than this shows only its highlights at first. */
const MAX_SHOWN = 4;

const HIGHLIGHTS = 3;

/** The fields used here. Cached games can come from older plugin versions, so any field can be absent. */
export interface ActivitySource extends AwardSource
{
	numDistinctPlayers?: number | null;
}

export interface EarnedAchievement extends AchievementSummary
{
	kind: "achievement";
	time: string;
}

/** An entry in a leaderboard of the game, on the day it last improved. */
export interface ActivityRecord
{
	kind: "record";
	key: string;
	title: string;
	description?: string;
	score: string;
	/** The current rank. RetroAchievements does not keep the rank of that day. */
	rank?: string;
	time: string;
}

export type ActivityItem = EarnedAchievement | ActivityRecord;

export interface ActivityDay
{
	key: string;
	title: string;
	achievements: number;
	records: number;
	/** The highest award for the game, on the day it was given. */
	award?: AwardKind;
	/** Always visible: every record, and either all achievements or the rarest ones. */
	items: ActivityItem[];
	/** The other achievements of the day, newest first. */
	more: EarnedAchievement[];
}

export interface Activity
{
	/** Suggested next: the locked achievements that most players have earned. */
	next: AchievementSummary[];
	/** Newest first, also within a day. */
	days: ActivityDay[];
}

interface Event<T extends ActivityItem = ActivityItem>
{
	at: number;
	item: T;
}

interface EarnedEvent extends Event<EarnedAchievement>
{
	/** Infinity if unknown, so that it is not treated as rare. */
	awarded: number;
	points: number;
}

/** @param earned newest first, like the records */
function splitDay(earned: EarnedEvent[], records: Event<ActivityRecord>[]): Pick<ActivityDay, "items" | "more">
{
	if (earned.length <= MAX_SHOWN)
	{
		const events: Event[] = [...earned, ...records];
		return { items: events.sort((a, b) => b.at - a.at).map(({ item }) => item), more: [] };
	}
	const highlights = [...earned].sort((a, b) => a.awarded === b.awarded ? b.points - a.points : a.awarded - b.awarded).slice(0, HIGHLIGHTS);
	return {
		items: [...highlights, ...records].map(({ item }) => item),
		more: earned.filter((event) => !highlights.includes(event)).map(({ item }) => item),
	};
}

/**
 * Returns undefined when there is nothing to show.
 * @param timeZone defaults to the time zone of the device
 */
export function buildActivity(
	game: ActivitySource | null | undefined,
	records: GameRecord[] = [],
	locale?: string,
	timeZone?: string
): Activity | undefined
{
	const players = positive(game?.numDistinctPlayers);
	const missing: Array<{ awarded: number; item: AchievementSummary; }> = [];
	const events: Array<EarnedEvent | Event<ActivityRecord>> = [];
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
			missing.push({ awarded: positive(achievement.numAwarded) ?? 0, item: describeAchievement(achievement, key, players, false, locale) });
			continue;
		}
		const at = parseUtc(date);
		if (at !== undefined)
		{
			events.push({
				at,
				awarded: positive(achievement.numAwarded) ?? Infinity,
				points: positive(achievement.points) ?? 0,
				item: {
					kind: "achievement",
					...describeAchievement(achievement, key, players, true, locale),
					time: timeFormat.format(at),
				},
			});
		}
	}

	for (const { id, title, description, score, rank, updated } of records)
	{
		const at = parseUtc(updated);
		if (at !== undefined)
		{
			events.push({
				at,
				item: {
					kind: "record",
					key: `record-${id}`,
					title,
					description,
					score,
					rank: rank === undefined ? undefined : formatNumber(rank, locale),
					time: timeFormat.format(at),
				},
			});
		}
	}

	const dayFormat = new Intl.DateTimeFormat(supportedLocale(locale), { timeZone, year: "numeric", month: "long", day: "numeric" });
	const byDay = new Map<string, { earned: EarnedEvent[]; records: Event<ActivityRecord>[]; }>();
	for (const event of events.sort((a, b) => b.at - a.at))
	{
		const title = dayFormat.format(event.at);
		const day = byDay.get(title) ?? { earned: [], records: [] };
		byDay.set(title, day);
		if ("awarded" in event)
		{
			day.earned.push(event);
		} else
		{
			day.records.push(event);
		}
	}
	const award = findAward(game);
	const awardDay = award?.at === undefined ? undefined : dayFormat.format(award.at);
	const days = Array.from(byDay, ([title, day]): ActivityDay => ({
		key: title,
		title,
		achievements: day.earned.length,
		records: day.records.length,
		award: title === awardDay ? award?.kind : undefined,
		...splitDay(day.earned, day.records),
	}));

	const next = missing.sort((a, b) => b.awarded - a.awarded).slice(0, MAX_NEXT).map(({ item }) => item);
	return next.length > 0 || days.length > 0 ? { next, days } : undefined;
}
