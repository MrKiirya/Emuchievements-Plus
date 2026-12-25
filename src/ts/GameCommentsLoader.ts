import { addComments, GameComments, isUsableGameComments, parseGameComments } from "./comments";
import { GameDataLoader, GameDataSource } from "./GameDataLoader";

const PAGE_SIZE = 100;

const pageQuery = (gameId: number) => `i=${gameId}&t=1&c=${PAGE_SIZE}&sort=-submitted`;

/** Loads the comments on a game for the Community tab. Only the newest ones are stored. */
export class GameCommentsLoader extends GameDataLoader<GameComments>
{
	constructor(source: GameDataSource)
	{
		super(source, {
			name: "comments",
			freshMs: 60 * 60 * 1000,
			isUsable: isUsableGameComments,
			async download({ request, now }, gameId)
			{
				return parseGameComments(await request("API_GetComments", pageQuery(gameId)), now());
			},
		});
	}

	/** Returns the comments with the next page added, or undefined if it could not be loaded. */
	async loadMore(gameId: number, loaded: GameComments): Promise<GameComments | undefined>
	{
		const { request, now, warn } = this.source;
		try
		{
			const response = await request("API_GetComments", `${pageQuery(gameId)}&o=${loaded.read}`);
			return addComments(loaded, parseGameComments(response, now()));
		} catch (error: any)
		{
			warn(`Could not load more comments of game ${gameId}: ${error?.message ?? String(error)}`);
			return undefined;
		}
	}
}
