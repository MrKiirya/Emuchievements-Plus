/**
 * The user's own leaderboard entries in a game.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { positive, text } from "./format";

/** Raise when the stored shape changes, so that older files are downloaded again. */
export const GAME_RECORDS_VERSION = 1;

export interface GameRecord
{
	id: number;
	title: string;
	description?: string;
	/** Formatted by RetroAchievements: a time, points or any other unit. */
	score: string;
	rank?: number;
	/** ISO 8601, when the entry last improved. */
	updated: string;
}

export interface GameRecords
{
	version: number;
	fetchedAt: number;
	/** The account the records belong to. They must not be shown to another one. */
	username: string;
	records: GameRecord[];
}

/** @param response of API_GetUserGameLeaderboards */
export function parseGameRecords(response: any, username: string, fetchedAt: number): GameRecords
{
	if (!Array.isArray(response?.Results))
	{
		throw new Error("unexpected response");
	}
	return {
		version: GAME_RECORDS_VERSION,
		fetchedAt,
		username,
		records: response.Results.flatMap((board: any): GameRecord[] =>
		{
			const id = positive(board?.ID);
			const title = text(board?.Title);
			const score = text(board?.UserEntry?.FormattedScore);
			const updated = text(board?.UserEntry?.DateUpdated);
			return id && title && score && updated
				? [{ id, title, description: text(board.Description), score, rank: positive(board.UserEntry.Rank), updated }]
				: [];
		}),
	};
}

export function isUsableGameRecords(value: any, username: string): value is GameRecords
{
	return value?.version === GAME_RECORDS_VERSION && typeof value.fetchedAt === "number"
		&& typeof value.username === "string" && value.username.toLowerCase() === username.toLowerCase()
		&& Array.isArray(value.records);
}
