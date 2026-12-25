import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { addComments, foldText, isUsableGameComments, parseGameComments, refreshComments } = require("../build/test/comments.js");

const raw = (n, more) => ({ User: `Player${n}`, ULID: `U${n}`, Submitted: `2024-07-${10 + n}T11:22:23.000000Z`, CommentText: `Comment ${n}`, ...more });
const page = (results, total = results.length) => ({ Count: results.length, Total: total, Results: results });
const texts = ({ comments }) => comments.map(({ text }) => text);

test("keeps what the tab needs", () =>
{
	assert.deepEqual(parseGameComments(page([raw(1)], 137), 5), {
		version: 1, fetchedAt: 5, total: 137, read: 1,
		comments: [{ key: "U1 2024-07-11T11:22:23.000000Z", author: "Player1", submitted: "2024-07-11T11:22:23.000000Z", text: "Comment 1" }],
	});
});

test("keeps markup and entities, and normalizes line breaks", () =>
{
	const written = "<b>bold</b>\r\n\r\n\r\n  [url=https://example.com]link[/url] &amp; ";
	assert.deepEqual(texts(parseGameComments(page([raw(1, { CommentText: written })]), 5)), ["<b>bold</b>\n\n[url=https://example.com]link[/url] &amp;"]);
});

test("skips malformed comments but counts them as read", () =>
{
	const bad = [null, {}, raw(1, { CommentText: " " }), raw(2, { User: null }), raw(3, { Submitted: "soon" })];
	const parsed = parseGameComments(page([...bad, raw(4)], 6), 5);
	assert.deepEqual(texts(parsed), ["Comment 4"]);
	assert.equal(parsed.read, 6);
});

test("distinguishes comments sent by one author within a second", () =>
{
	const { comments } = parseGameComments(page([raw(1), raw(1, { CommentText: "Another" })]), 5);
	assert.equal(new Set(comments.map(({ key }) => key)).size, 2);
});

test("rejects something that is not a list of comments", () =>
{
	for (const bad of [null, [], {}, { Results: {} }]) assert.throws(() => parseGameComments(bad, 5));
});

test("adds the next page without repeating comments that moved to it", () =>
{
	const first = parseGameComments(page([raw(5), raw(4)], 4), 5);
	// A new comment shifted everything by one
	const second = parseGameComments(page([raw(4), raw(3)], 5), 9);
	const both = addComments(first, second);
	assert.deepEqual(texts(both), ["Comment 5", "Comment 4", "Comment 3"]);
	assert.deepEqual([both.total, both.read, both.fetchedAt], [5, 4, 5]);
	assert.equal(new Set(both.comments.map(({ key }) => key)).size, 3);
});

test("stops at an empty page, even if the total is higher", () =>
{
	const first = parseGameComments(page([raw(1)], 3), 5);
	const both = addComments(first, parseGameComments(page([], 3), 9));
	assert.equal(both.read, both.total);
});

test("accepts only its own stored version", () =>
{
	const stored = parseGameComments(page([raw(1)]), 5);
	assert.ok(isUsableGameComments(stored));
	for (const bad of [null, {}, { ...stored, version: 0 }, { ...stored, fetchedAt: null }, { ...stored, total: null }, { ...stored, read: null }, { ...stored, comments: null }])
	{
		assert.ok(!isUsableGameComments(bad));
	}
});

test("rejects stored comments that could not be shown", () =>
{
	const stored = parseGameComments(page([raw(1)]), 5);
	for (const bad of [null, {}, { ...stored.comments[0], submitted: "soon" }, { ...stored.comments[0], author: null }, { ...stored.comments[0], author: "a\ud83d" }, { ...stored.comments[0], text: 1 }])
	{
		assert.ok(!isUsableGameComments({ ...stored, comments: [stored.comments[0], bad] }));
	}
});

test("replaces an unpaired surrogate in a name", () =>
{
	const { comments } = parseGameComments(page([raw(1, { User: "a\ud83d" }), raw(2, { User: "a😀" })]), 5);
	assert.deepEqual(comments.map(({ author }) => author), ["a\ufffd", "a😀"]);
});

test("puts new comments on top and keeps the pages loaded before", () =>
{
	const loaded = addComments(parseGameComments(page([raw(6), raw(5)], 6), 5), parseGameComments(page([raw(4), raw(3)], 6), 6));
	const both = refreshComments(loaded, parseGameComments(page([raw(7), raw(6)], 7), 9));
	assert.deepEqual(texts(both), ["Comment 7", "Comment 6", "Comment 5", "Comment 4", "Comment 3"]);
	assert.deepEqual([both.total, both.read, both.fetchedAt], [7, 5, 9]);
});

test("drops comments that were deleted on the site", () =>
{
	const loaded = addComments(parseGameComments(page([raw(6), raw(5)], 6), 5), parseGameComments(page([raw(4), raw(3)], 6), 6));
	const both = refreshComments(loaded, parseGameComments(page([raw(6), raw(4)], 5), 9));
	assert.deepEqual(texts(both), ["Comment 6", "Comment 4", "Comment 3"]);
	assert.equal(both.read, 3);
});

test("starts over when the new page does not reach the old ones", () =>
{
	const fresh = parseGameComments(page([raw(9), raw(8)], 9), 9);
	assert.equal(refreshComments(parseGameComments(page([raw(2), raw(1)], 2), 5), fresh), fresh);
	const empty = parseGameComments(page([]), 9);
	assert.equal(refreshComments(fresh, empty), empty);
});

test("does not split a short text", () =>
{
	assert.deepEqual(foldText("Nice game"), ["Nice game"]);
	assert.deepEqual(foldText("one\ntwo\n\nthree"), ["one\ntwo\n\nthree"]);
	assert.deepEqual(foldText(""), []);
});

test("splits a long text between words without losing any", () =>
{
	const text = Array.from({ length: 330 }, (_, i) => `word${i}`).join(" ").slice(0, 2000);
	const pieces = foldText(text);
	assert.ok(pieces.length > 2);
	assert.ok(pieces.every((piece) => piece.length <= 800));
	assert.equal(pieces.join(" "), text);
});

test("adds no line break to a line that is a little too long", () =>
{
	for (const length of [541, 600, 720, 1100, 1260])
	{
		const text = "word ".repeat(400).slice(0, length).trim();
		assert.equal(foldText(text).join(" "), text);
	}
});

test("splits a text with many short lines by height", () =>
{
	const lines = Array.from({ length: 40 }, (_, i) => `- ${i}`);
	const pieces = foldText(lines.join("\n"));
	assert.ok(pieces.every((piece) => piece.split("\n").length <= 9));
	assert.equal(pieces.join("\n"), lines.join("\n"));
});

test("does not split off a few remaining words", () =>
{
	const lines = Array.from({ length: 7 }, (_, i) => `line ${i}`).join("\n");
	assert.equal(foldText(lines).length, 1);
});

test("splits text without spaces and keeps emoji intact", () =>
{
	const text = "😀".repeat(1000);
	const pieces = foldText(text);
	assert.ok(pieces.length > 1);
	assert.equal(pieces.join(""), text);
	assert.ok(pieces.every((piece) => piece.isWellFormed?.() ?? !/^[\udc00-\udfff]/.test(piece)));
});
