import { GameDetails, isUsableGameDetails, parseGameDetails } from "./gameDetails";
import { GameDataLoader, GameDataSource } from "./GameDataLoader";

/** Loads what the Game Info tab needs beyond the cached achievements. */
export class GameDetailsLoader extends GameDataLoader<GameDetails>
{
	constructor(source: GameDataSource)
	{
		super(source, {
			name: "details",
			// Game data rarely changes, and RetroAchievements asks clients to cache it
			freshMs: 7 * 24 * 60 * 60 * 1000,
			isUsable: isUsableGameDetails,
			async download({ request, now }, gameId)
			{
				const progression = await request("API_GetGameProgression", `i=${gameId}`);
				const distribution = await request("API_GetAchievementDistribution", `i=${gameId}&h=1`);
				const hashes = await request("API_GetGameHashes", `i=${gameId}`);
				return parseGameDetails(progression, distribution, hashes, now());
			},
		});
	}
}
