/**
 * Comments on the RetroAchievements page of a game.
 * Pure functions only: no React, Steam or Decky imports, so they can be tested with plain Node.
 */
import { text, wellFormed } from "./format";

/** Raise when the stored shape changes, so that older files are downloaded again. */
export const GAME_COMMENTS_VERSION = 1;

/** Approximate number of characters per line of a card. */
const LINE_LENGTH = 90;

/** Height of one part of a long comment, in lines. */
const PIECE_LINES = 6;

/** A remainder this short stays with the previous part. */
const SHORT_REST_LINES = 2;

export interface GameComment
{
	/** RetroAchievements sends no id. */
	key: string;
	author: string;
	/** ISO 8601 */
	submitted: string;
	/** User-generated content: render as plain text only. */
	text: string;
}

export interface GameComments
{
	version: number;
	fetchedAt: number;
	/** Total number on the site. */
	total: number;
	/** Number received, including duplicates and malformed ones. Used as the offset of the next page. */
	read: number;
	/** The newest first. */
	comments: GameComment[];
}

/** Comments have no id, so author, time and text identify one. */
function withoutRepeated(comments: GameComment[]): GameComment[]
{
	const seen = new Map<string, Set<string>>();
	return comments.flatMap((comment) =>
	{
		const [base] = comment.key.split("#");
		const known = seen.get(base) ?? new Set<string>();
		if (known.has(comment.text))
		{
			return [];
		}
		const key = known.size > 0 ? `${base}#${known.size}` : base;
		seen.set(base, known.add(comment.text));
		return [{ ...comment, key }];
	});
}

/** @param response of API_GetComments */
export function parseGameComments(response: any, fetchedAt: number): GameComments
{
	if (!Array.isArray(response?.Results))
	{
		throw new Error("unexpected response");
	}
	const total = Number(response.Total);
	return {
		version: GAME_COMMENTS_VERSION,
		fetchedAt,
		total: Number.isFinite(total) ? total : response.Results.length,
		read: response.Results.length,
		comments: withoutRepeated(response.Results.flatMap((item: any): GameComment[] =>
		{
			const author = wellFormed(text(item?.User));
			const submitted = text(item?.Submitted);
			const body = text(item?.CommentText)?.replace(/\r\n?/g, "\n").replace(/[^\S\n]*\n[^\S\n]*/g, "\n").replace(/\n{3,}/g, "\n\n");
			return author && body && submitted && Number.isFinite(Date.parse(submitted))
				? [{ key: `${text(item.ULID) ?? author} ${submitted}`, author, submitted, text: body }]
				: [];
		})),
	};
}

/** A comment posted between two requests shifts the pages, so some comments can be received twice. */
export function addComments(loaded: GameComments, page: GameComments): GameComments
{
	const read = loaded.read + page.read;
	return {
		...loaded,
		// An empty page is the last one, regardless of the reported total
		total: page.read > 0 ? page.total : read,
		read,
		comments: withoutRepeated([...loaded.comments, ...page.comments]),
	};
}

/**
 * Merges a newer first page with the comments already loaded, so that the selected one is not removed.
 * Returns only the new page if the two do not overlap, because comments between them would be missing.
 */
export function refreshComments(loaded: GameComments, fresh: GameComments): GameComments
{
	const oldest = fresh.comments[fresh.comments.length - 1];
	const end = oldest ? loaded.comments.findIndex(({ key }) => key === oldest.key) : -1;
	if (end < 0 || fresh.read >= fresh.total)
	{
		return fresh;
	}
	return {
		...fresh,
		// Shift the offset by the number of comments added or deleted since
		read: Math.min(fresh.total, Math.max(fresh.read, loaded.read + fresh.total - loaded.total)),
		comments: withoutRepeated([...fresh.comments, ...loaded.comments.slice(end + 1)]),
	};
}

export function isUsableGameComments(value: any): value is GameComments
{
	return value?.version === GAME_COMMENTS_VERSION && typeof value.fetchedAt === "number"
		&& typeof value.total === "number" && typeof value.read === "number" && Array.isArray(value.comments)
		&& value.comments.every((item: any) => text(item?.key) && text(item.author) && wellFormed(item.author) === item.author && text(item.text) && Number.isFinite(Date.parse(item.submitted)));
}

/** Splits a line that exceeds one part, between words where possible. */
function splitLine(line: string): string[]
{
	const max = LINE_LENGTH * PIECE_LINES;
	const parts: string[] = [];
	let rest = line;
	// A short remainder is not split off, so it never has to be merged back
	while (rest.length > max + SHORT_REST_LINES * LINE_LENGTH)
	{
		const space = rest.lastIndexOf(" ", max);
		// Do not split a surrogate pair
		const end = space > 0 ? space : max - (/[\ud800-\udbff]/.test(rest[max - 1]) ? 1 : 0);
		parts.push(rest.slice(0, end));
		rest = rest.slice(space > 0 ? end + 1 : end);
	}
	return [...parts, rest];
}

/**
 * Splits a text into parts that fit on the screen. Steam scrolls from one selected element to the next,
 * so the end of an element taller than the screen could not be read with a gamepad.
 */
export function foldText(value: string): string[]
{
	const pieces: Array<{ lines: string[]; height: number; }> = [];
	for (const line of value.split("\n"))
	{
		splitLine(line).forEach((part, i) =>
		{
			const height = Math.max(1, Math.ceil(part.length / LINE_LENGTH));
			const last = pieces[pieces.length - 1];
			if (last && i === 0 && last.height + height <= PIECE_LINES)
			{
				last.lines.push(part);
				last.height += height;
			} else
			{
				pieces.push({ lines: [part], height });
			}
		});
	}
	const last = pieces[pieces.length - 1];
	if (pieces.length > 1 && last.height <= SHORT_REST_LINES)
	{
		pieces.pop();
		pieces[pieces.length - 1].lines.push(...last.lines);
	}
	return pieces.map(({ lines }) => lines.join("\n")).filter((piece) => piece !== "");
}
