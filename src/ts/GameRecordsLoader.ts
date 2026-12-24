import { GameDataLoader, GameDataSource } from "./GameDataLoader";
import { GameRecords, isUsableGameRecords, parseGameRecords } from "./gameRecords";

/** Loads the user's leaderboard entries for the Activity tab. */
export class GameRecordsLoader extends GameDataLoader<GameRecords>
{
	constructor(source: GameDataSource)
	{
		super(source, {
			name: "records",
			// Short, so that new records appear soon after playing
			freshMs: 10 * 60 * 1000,
			isUsable: (stored, source): stored is GameRecords => isUsableGameRecords(stored, source.username()),
			async download({ request, username, now }, gameId)
			{
				const user = username();
				try
				{
					const query = `i=${gameId}&u=${encodeURIComponent(user)}&c=500`;
					return parseGameRecords(await request("API_GetUserGameLeaderboards", query), user, now());
				} catch (error: any)
				{
					// Both "Game has no leaderboards" and "User has no leaderboards on this game" are reported as errors
					if (error?.status === 422 && /has no leaderboards/i.test(error.body))
					{
						return parseGameRecords({ Results: [] }, user, now());
					}
					throw error;
				}
			},
		});
	}
}
