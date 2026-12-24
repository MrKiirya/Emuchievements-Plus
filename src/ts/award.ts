/** The highest award of the user for a game. Pure functions only, so they can be tested with plain Node. */
import { AchievementSource, parseUtc } from "./achievement";

/** From the lowest to the highest. */
const KINDS = ["beaten", "beaten-hardcore", "completed", "mastered"] as const;

export type AwardKind = typeof KINDS[number];

export interface Award
{
	kind: AwardKind;
	/** Unix time in milliseconds. */
	at?: number;
}

/** The fields used here. Games cached by older plugin versions have no award. */
export interface AwardSource
{
	achievements?: Record<string, AchievementSource> | null;
	highestAwardKind?: unknown;
	highestAwardDate?: unknown;
}

function reportedAward(game: AwardSource): Award | undefined
{
	// RetroAchievements renamed "softcore" to "casual"
	const name = String(game.highestAwardKind ?? "").replace(/^beaten-(softcore|casual)$/, "beaten");
	const kind = KINDS.find((known) => known === name);
	return kind && { kind, at: parseUtc(game.highestAwardDate) };
}

/** Completed and Mastered can be derived from the cached achievements. */
function countedAward(game: AwardSource): Award | undefined
{
	const achievements = Object.values(game.achievements ?? {});
	const lastOf = (dates: unknown[]) =>
	{
		const times = dates.map(parseUtc).filter((time): time is number => time !== undefined);
		return times.length > 0 ? Math.max(...times) : undefined;
	};
	if (achievements.length === 0 || !achievements.every((item) => item?.dateEarned || item?.dateEarnedHardcore))
	{
		return undefined;
	}
	return achievements.every((item) => item.dateEarnedHardcore)
		? { kind: "mastered", at: lastOf(achievements.map((item) => item.dateEarnedHardcore)) }
		: { kind: "completed", at: lastOf(achievements.map((item) => item.dateEarned || item.dateEarnedHardcore)) };
}

/** An award stays when a game gets new achievements later, so the reported one can be higher than the counted one. */
export function findAward(game: AwardSource | null | undefined): Award | undefined
{
	const reported = game ? reportedAward(game) : undefined;
	const counted = game ? countedAward(game) : undefined;
	if (!reported || !counted)
	{
		return reported ?? counted;
	}
	return KINDS.indexOf(counted.kind) > KINDS.indexOf(reported.kind) ? counted : reported;
}
