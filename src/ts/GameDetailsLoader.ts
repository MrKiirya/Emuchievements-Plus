import { GameDetails, isUsableGameDetails, parseGameDetails } from "./gameDetails";

/** Game data rarely changes, and RetroAchievements asks clients to cache it. */
const FRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** Keeps a game that fails to load from being requested each time its tab is opened. */
const RETRY_AFTER_MS = 5 * 60 * 1000;

/** What the loader needs from the outside, passed in so that it can be tested without Decky. */
export interface GameDetailsSource
{
	read(gameId: number): Promise<unknown>;
	save(gameId: number, details: GameDetails): Promise<unknown>;
	/** False while logged out. */
	canRequest(): boolean;
	/** Resolves to the parsed response, rejects on any other status than 200. */
	request(endpoint: string, query: string): Promise<unknown>;
	warn(message: string): void;
	now(): number;
}

/**
 * Loads what the Game Info tab needs beyond the cached achievements, only when the tab is opened.
 * The disk is the only cache, so clearing it there is enough to have everything loaded again.
 */
export class GameDetailsLoader
{
	private readonly downloads = new Map<number, Promise<GameDetails | undefined>>();
	private readonly failedAt = new Map<number, number>();
	private queue: Promise<unknown> = Promise.resolve();

	constructor(private readonly source: GameDetailsSource) { }

	/** Calls back with stored data at once, even if it is old, and again after it was refreshed. */
	async load(gameId: number, onLoaded: (details: GameDetails) => void): Promise<void>
	{
		const stored = await this.source.read(gameId).catch(() => undefined);
		if (isUsableGameDetails(stored))
		{
			onLoaded(stored);
			const age = this.source.now() - stored.fetchedAt;
			// A negative age means that the clock was wrong when the file was written
			if (age >= 0 && age < FRESH_MS)
			{
				return;
			}
		}

		let download = this.downloads.get(gameId);
		if (!download)
		{
			// Games wait for each other: one request at a time stays well below the rate limit
			download = this.queue.then(() => this.download(gameId));
			this.queue = download;
			this.downloads.set(gameId, download);
			void download.then(() => this.downloads.delete(gameId));
		}
		const details = await download;
		if (details)
		{
			onLoaded(details);
		}
	}

	/** Never rejects, because a rejection would stop the queue. */
	private async download(gameId: number): Promise<GameDetails | undefined>
	{
		const { source } = this;
		const failedAt = this.failedAt.get(gameId);
		if (!source.canRequest() || (failedAt !== undefined && source.now() - failedAt < RETRY_AFTER_MS))
		{
			return undefined;
		}
		try
		{
			const progression = await source.request("API_GetGameProgression", `i=${gameId}`);
			const distribution = await source.request("API_GetAchievementDistribution", `i=${gameId}&h=1`);
			const hashes = await source.request("API_GetGameHashes", `i=${gameId}`);
			const details = parseGameDetails(progression, distribution, hashes, source.now());

			this.failedAt.delete(gameId);
			await source.save(gameId, details).catch(() => source.warn(`Could not store details of game ${gameId}`));
			return details;
		} catch (error: any)
		{
			this.failedAt.set(gameId, source.now());
			source.warn(`Could not load details of game ${gameId}: ${error?.message ?? String(error)}`);
			return undefined;
		}
	}
}
