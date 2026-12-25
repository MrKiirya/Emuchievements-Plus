/**
 * Other players of a game: who mastered it lately and the best scores.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { parseUtc } from "./achievement";
import { positive, text, wellFormed } from "./format";

/** Raise when the stored shape changes, so that older files are downloaded again. */
export const GAME_PLAYERS_VERSION = 1;

/** With fewer masters than this, the best scores are shown as well. */
export const MIN_MASTERS = 3;

export interface GamePlayer
{
	name: string;
	/** Unix time in milliseconds. */
	at: number;
	/** Hardcore points in this game, only for the best scores. */
	points?: number;
}

export interface GamePlayers
{
	version: number;
	fetchedAt: number;
	/** The latest first. */
	masters: GamePlayer[];
	/** The best first, only if there are few masters. */
	best: GamePlayer[];
}

/** @param response of API_GetGameRankAndScore, in the order of the site */
export function parseRanking(response: any, withPoints: boolean): GamePlayer[]
{
	if (!Array.isArray(response))
	{
		throw new Error("unexpected response");
	}
	const names = new Set<string>();
	return response.flatMap((item): GamePlayer[] =>
	{
		const name = wellFormed(text(item?.User));
		const at = parseUtc(item?.LastAward);
		const points = withPoints ? positive(item?.TotalScore) : undefined;
		if (!name || at === undefined || names.has(name))
		{
			return [];
		}
		names.add(name);
		return [{ name, at, ...(points && { points }) }];
	});
}

export function isUsableGamePlayers(value: any): value is GamePlayers
{
	return value?.version === GAME_PLAYERS_VERSION && typeof value.fetchedAt === "number"
		&& [value.masters, value.best].every((list) => Array.isArray(list)
			&& list.every((player: any) => text(player?.name) && wellFormed(player.name) === player.name && Number.isFinite(player.at)));
}
