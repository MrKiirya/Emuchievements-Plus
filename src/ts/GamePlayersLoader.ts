import { GameDataLoader, GameDataSource } from "./GameDataLoader";
import { GAME_PLAYERS_VERSION, GamePlayers, isUsableGamePlayers, MIN_MASTERS, parseRanking } from "./players";

/** Loads other players of a game for the Community tab. */
export class GamePlayersLoader extends GameDataLoader<GamePlayers>
{
	constructor(source: GameDataSource)
	{
		super(source, {
			name: "players",
			freshMs: 60 * 60 * 1000,
			isUsable: isUsableGamePlayers,
			async download({ request, now }, gameId)
			{
				const masters = parseRanking(await request("API_GetGameRankAndScore", `g=${gameId}&t=1`), false);
				const best = masters.length < MIN_MASTERS ? parseRanking(await request("API_GetGameRankAndScore", `g=${gameId}&t=0`), true) : [];
				return { version: GAME_PLAYERS_VERSION, fetchedAt: now(), masters, best };
			},
		});
	}
}
