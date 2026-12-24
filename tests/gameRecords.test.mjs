import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { isUsableGameRecords, parseGameRecords } = require("../build/test/gameRecords.js");

const entry = { User: "Player", Score: 12620, FormattedScore: "2:06.20", Rank: 2, DateUpdated: "2024-12-12T16:40:59+00:00" };
const board = { ID: 7, Title: "Level 1", Description: "Finish fast", UserEntry: entry };

test("keeps what the feed needs", () =>
{
	assert.deepEqual(parseGameRecords({ Results: [board] }, "Player", 5), {
		version: 1, fetchedAt: 5, username: "Player",
		records: [{ id: 7, title: "Level 1", description: "Finish fast", score: "2:06.20", rank: 2, updated: "2024-12-12T16:40:59+00:00" }],
	});
});

test("skips incomplete entries", () =>
{
	const incomplete = [null, {}, { ...board, Title: " " }, { ...board, UserEntry: null }, { ...board, UserEntry: { ...entry, DateUpdated: null } }];
	assert.deepEqual(parseGameRecords({ Results: incomplete }, "Player", 5).records, []);
});

test("rejects something that is not a list of leaderboards", () =>
{
	for (const bad of [null, [], {}, { Results: {} }]) assert.throws(() => parseGameRecords(bad, "Player", 5));
});

test("accepts only its own stored version and account", () =>
{
	const stored = parseGameRecords({ Results: [] }, "Player", 5);
	assert.ok(isUsableGameRecords(stored, "player"));
	assert.ok(!isUsableGameRecords(stored, "Someone"));
	for (const bad of [null, {}, { ...stored, version: 0 }, { ...stored, fetchedAt: null }, { ...stored, username: null }, { ...stored, records: null }])
	{
		assert.ok(!isUsableGameRecords(bad, "Player"));
	}
});
