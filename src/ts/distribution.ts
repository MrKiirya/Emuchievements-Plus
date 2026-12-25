/**
 * Turns the players of a game by achievements earned into the bars of the Your Stuff tab.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { formatPercent } from "./format";
import { Distribution } from "./gameDetails";

/** From this many achievements, the site groups the bars into `GROUPS` groups. */
const GROUPED_FROM = 44;
const GROUPS = 20;

/** With fewer players the distribution is not meaningful. */
const MIN_PLAYERS = 10;

type Mode = keyof Distribution;

export interface Bar
{
	/** Achievements earned. */
	from: number;
	to: number;
	/** Players, as a share of the highest bar. */
	hardcore: number;
	casual: number;
}

export interface DistributionChart
{
	/** The last bar stands for all achievements. */
	bars: Bar[];
	/** Index of the user's bar in each mode. */
	user: Record<Mode, number | undefined>;
	/** The mode that the shares below refer to. */
	mode: Mode;
	/** Share of the players who have fewer achievements than the user. */
	ahead?: string;
	/** Share of the players who have all achievements. */
	all: string;
}

const sum = (counts: number[]) => counts.reduce((total, count) => total + count, 0);

function groupEnds(total: number): number[]
{
	const groups = total >= GROUPED_FROM ? GROUPS : total - 1;
	return [...Array.from({ length: groups }, (_, i) => Math.round((total - 1) / groups * (i + 1))), total];
}

/**
 * Returns undefined when there is not enough data for a comparison.
 * @param earned the user's achievements. Casual counts only what was not earned in hardcore.
 */
export function buildDistribution(players: Distribution, earned: Record<Mode, number>, locale?: string): DistributionChart | undefined
{
	const total = Math.max(players.hardcore.length, players.casual.length);
	if (total < 2 || sum(players.hardcore) + sum(players.casual) < MIN_PLAYERS)
	{
		return undefined;
	}

	const ends = groupEnds(total);
	const groups = ends.map((to, i) =>
	{
		const from = (ends[i - 1] ?? 0) + 1;
		return { from, to, hardcore: sum(players.hardcore.slice(from - 1, to)), casual: sum(players.casual.slice(from - 1, to)) };
	});
	const highest = Math.max(...groups.map(({ hardcore, casual }) => hardcore + casual));
	const barOf = (count: number) => count > 0 ? ends.findIndex((to) => Math.min(count, total) <= to) : undefined;

	const mode: Mode = earned.hardcore === 0 && (earned.casual > 0 || sum(players.hardcore) === 0) ? "casual" : "hardcore";
	const counts = players[mode];
	const all = sum(counts);
	const share = (count: number) => all > 0 ? count / all : 0;
	const behind = sum(counts.slice(0, Math.max(0, Math.min(earned[mode], total) - 1)));
	return {
		bars: groups.map((group) => ({ ...group, hardcore: group.hardcore / highest, casual: group.casual / highest })),
		user: { hardcore: barOf(earned.hardcore), casual: barOf(earned.casual) },
		mode,
		ahead: behind > 0 ? formatPercent(share(behind), locale) : undefined,
		all: formatPercent(share(counts[total - 1] ?? 0), locale),
	};
}
