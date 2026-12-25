/** Keeps a game that fails to load from being requested each time its tab is opened. */
const RETRY_AFTER_MS = 5 * 60 * 1000;

/** Minimum time between a request and the next manual refresh. */
export const REFRESH_PAUSE_MS = 30 * 1000;

/** Dependencies of a loader, injected so that it can be tested without Decky. */
export interface GameDataSource
{
	read(gameId: number): Promise<unknown>;
	save(gameId: number, data: unknown): Promise<unknown>;
	/** False while logged out. */
	canRequest(): boolean;
	username(): string;
	/** Resolves to the parsed response. Any other status than 200 rejects with `status` and `body` set. */
	request(endpoint: string, query: string): Promise<unknown>;
	warn(message: string): void;
	now(): number;
}

/** One kind of data about a game. */
export interface GameDataKind<T>
{
	/** For the log. */
	name: string;
	/** Data newer than this is not requested again. */
	freshMs: number;
	/** Checks data from the disk, which may come from another version of the plugin or another account. */
	isUsable(stored: any, source: GameDataSource): stored is T;
	download(source: GameDataSource, gameId: number): Promise<T>;
}

/**
 * Loads additional data for a tab, only when the tab is opened.
 * Data is cached only on disk, so deleting the files is enough to have it requested again.
 */
export class GameDataLoader<T extends { fetchedAt: number; }>
{
	private readonly downloads = new Map<number, Promise<T | undefined>>();
	private readonly failedAt = new Map<number, number>();
	private readonly requestedAt = new Map<number, number>();
	private readonly expired = new Set<number>();
	private queue: Promise<unknown> = Promise.resolve();

	constructor(protected readonly source: GameDataSource, private readonly kind: GameDataKind<T>) { }

	/** Forces a request on the next load, even if the data is recent or the last request failed. */
	expire(gameId: number): void
	{
		this.expired.add(gameId);
		this.failedAt.delete(gameId);
	}

	/** How long the user has to wait before the game can be requested again, in milliseconds. */
	refreshPause(gameId: number): number
	{
		const requestedAt = this.requestedAt.get(gameId);
		const passed = requestedAt === undefined ? -1 : this.source.now() - requestedAt;
		// Also negative when the clock was set back
		return passed < 0 ? 0 : Math.max(0, REFRESH_PAUSE_MS - passed);
	}

	/**
	 * Calls back with stored data at once, even if it is old, and again after it was refreshed.
	 * Resolves to false if the data is missing or old because it could not be loaded.
	 */
	async load(gameId: number, onLoaded: (data: T) => void): Promise<boolean>
	{
		const stored = await this.source.read(gameId).catch(() => undefined);
		if (this.kind.isUsable(stored, this.source))
		{
			onLoaded(stored);
			const age = this.source.now() - stored.fetchedAt;
			// A negative age means that the clock was wrong when the file was written
			if (age >= 0 && age < this.kind.freshMs && !this.expired.has(gameId))
			{
				return true;
			}
		}

		let download = this.downloads.get(gameId);
		if (!download)
		{
			// Games wait for each other: one request at a time per kind stays well below the rate limit
			download = this.queue.then(() => this.download(gameId));
			this.queue = download;
			this.downloads.set(gameId, download);
			void download.then(() => this.downloads.delete(gameId));
		}
		const data = await download;
		// The account can change during a download
		if (data && this.kind.isUsable(data, this.source))
		{
			onLoaded(data);
			return true;
		}
		return false;
	}

	/** Never rejects, because a rejection would stop the queue. */
	private async download(gameId: number): Promise<T | undefined>
	{
		const { source, kind } = this;
		const failedAt = this.failedAt.get(gameId);
		if (!source.canRequest() || (failedAt !== undefined && source.now() - failedAt < RETRY_AFTER_MS))
		{
			return undefined;
		}
		// Cleared before the download, because the data can expire again during it
		const expired = this.expired.delete(gameId);
		try
		{
			const data = await kind.download(source, gameId);

			this.failedAt.delete(gameId);
			await source.save(gameId, data).catch(() => source.warn(`Could not store ${kind.name} of game ${gameId}`));
			return data;
		} catch (error: any)
		{
			this.failedAt.set(gameId, source.now());
			if (expired)
			{
				this.expired.add(gameId);
			}
			source.warn(`Could not load ${kind.name} of game ${gameId}: ${error?.message ?? String(error)}`);
			return undefined;
		} finally
		{
			this.requestedAt.set(gameId, source.now());
		}
	}
}
