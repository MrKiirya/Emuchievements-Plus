import { call, fetchNoCors } from "@decky/api";
import { USER_AGENT } from "./AchievementsManager";
import { GameDataSource } from "./GameDataLoader";
import type { Settings } from "./settings";

export function createGameDataSource(settings: Settings, kind: "details" | "records" | "comments" | "players"): GameDataSource
{
	return {
		read: (gameId) => call<[number], unknown>(`get_cached_game_${kind}`, gameId),
		save: (gameId, data) => call<[number, unknown], boolean>(`save_cached_game_${kind}`, gameId, data),
		canRequest: () => Boolean(settings.retroachievements.username && settings.retroachievements.api_key),
		username: () => settings.retroachievements.username,
		async request(endpoint, query)
		{
			const { username, api_key } = settings.retroachievements;
			const response = await fetchNoCors(
				`https://retroachievements.org/API/${endpoint}.php?z=${encodeURIComponent(username)}&y=${encodeURIComponent(api_key)}&${query}`,
				{ headers: { "User-Agent": USER_AGENT } }
			);
			if (response.status !== 200)
			{
				throw Object.assign(new Error(`${endpoint} returned ${response.status}`), { status: response.status, body: await response.text() });
			}
			return JSON.parse(await response.text());
		},
		warn: (message) => void call<[string, string], void>("log_frontend", "warn", message).catch(() => {}),
		now: () => Date.now(),
	};
}
