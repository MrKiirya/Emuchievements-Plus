import { call, fetchNoCors } from "@decky/api";
import { USER_AGENT } from "./AchievementsManager";
import { GameDetails } from "./gameDetails";
import { GameDetailsSource } from "./GameDetailsLoader";
import type { Settings } from "./settings";

export function createGameDetailsSource(settings: Settings): GameDetailsSource
{
	return {
		read: (gameId) => call<[number], unknown>("get_cached_game_details", gameId),
		save: (gameId, details) => call<[number, GameDetails], boolean>("save_cached_game_details", gameId, details),
		canRequest: () => Boolean(settings.retroachievements.username && settings.retroachievements.api_key),
		async request(endpoint, query)
		{
			const { username, api_key } = settings.retroachievements;
			const response = await fetchNoCors(
				`https://retroachievements.org/API/${endpoint}.php?z=${encodeURIComponent(username)}&y=${encodeURIComponent(api_key)}&${query}`,
				{ headers: { "User-Agent": USER_AGENT } }
			);
			if (response.status !== 200)
			{
				throw new Error(`${endpoint} returned ${response.status}`);
			}
			return JSON.parse(await response.text());
		},
		warn: (message) => void call<[string, string], void>("log_frontend", "warn", message).catch(() => {}),
		now: () => Date.now(),
	};
}
