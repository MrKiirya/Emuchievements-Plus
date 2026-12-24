/**
 * Turns a cached RetroAchievements game into the values shown in the Game Info tab.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { formatNumber, positive, supportedLocale, text } from "./format";

const MEDIA_HOST = "https://media.retroachievements.org";

/** Images RetroAchievements serves when a game has no icon or screenshot of its own. */
const PLACEHOLDER_IMAGES = new Set(["/Images/000001.png", "/Images/000002.png"]);

/** The fields used here. Cached games can come from older plugin versions, so any field can be absent. */
export interface GameInfoSource
{
	title?: string | null;
	consoleName?: string | null;
	developer?: string | null;
	publisher?: string | null;
	genre?: string | null;
	/** `YYYY-MM-DD`, see `releasedAtGranularity` for how much of it is meaningful. */
	released?: unknown;
	/** `day`, `month` or `year`. */
	releasedAtGranularity?: string | null;
	imageBoxArt?: string | null;
	imageTitle?: string | null;
	imageIngame?: string | null;
	numDistinctPlayers?: number | null;
	numAchievements?: number | null;
	achievements?: Record<string, { points?: number | null; }> | null;
}

export interface GameInfo
{
	title?: string;
	platform?: string;
	developer?: string;
	publisher?: string;
	genre?: string;
	released?: string;
	achievements?: string;
	points?: string;
	players?: string;
	boxArt?: string;
	screenshots: string[];
}

export function imageUrl(path: unknown): string | undefined
{
	const value = text(path);
	return value?.startsWith("/Images/") && !PLACEHOLDER_IMAGES.has(value) ? MEDIA_HOST + value : undefined;
}

export function formatReleaseDate(released: unknown, granularity: unknown, locale?: string): string | undefined
{
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(released) ?? "");
	if (!match)
	{
		return undefined;
	}
	const [year, month, day] = match.slice(1).map(Number);
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
	{
		return undefined;
	}
	return new Intl.DateTimeFormat(supportedLocale(locale), {
		timeZone: "UTC",
		year: "numeric",
		month: granularity === "year" ? undefined : "long",
		day: granularity === "year" || granularity === "month" ? undefined : "numeric",
	}).format(date);
}

/** Returns undefined when there is nothing to show. */
export function buildGameInfo(game: GameInfoSource | null | undefined, locale?: string): GameInfo | undefined
{
	if (!game)
	{
		return undefined;
	}
	const players = positive(game.numDistinctPlayers);
	const achievements = positive(game.numAchievements);
	const points = Object.values(game.achievements ?? {}).reduce((sum, achievement) => sum + (positive(achievement?.points) ?? 0), 0);
	const screenshots = [imageUrl(game.imageTitle), imageUrl(game.imageIngame)]
		.filter((url): url is string => url !== undefined);

	const info: GameInfo = {
		title: text(game.title),
		platform: text(game.consoleName),
		developer: text(game.developer),
		publisher: text(game.publisher),
		genre: text(game.genre),
		released: formatReleaseDate(game.released, game.releasedAtGranularity, locale),
		achievements: achievements === undefined ? undefined : formatNumber(achievements, locale),
		points: points === 0 ? undefined : formatNumber(points, locale),
		players: players === undefined ? undefined : formatNumber(players, locale),
		boxArt: imageUrl(game.imageBoxArt),
		screenshots: Array.from(new Set(screenshots)),
	};

	const { title, screenshots: shots, ...rest } = info;
	return shots.length > 0 || Object.values(rest).some((value) => value !== undefined) ? info : undefined;
}
