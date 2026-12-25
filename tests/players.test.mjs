import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { isUsableGamePlayers, parseRanking } = require("../build/test/players.js");

const rank = (n, more) => ({ User: `Player${n}`, ULID: `U${n}`, NumAchievements: 5, TotalScore: n * 10, LastAward: `2024-07-${10 + n} 11:22:23`, ...more });
const names = (players) => players.map(({ name }) => name);

test("reads a ranking in the order of the site", () =>
{
	const players = parseRanking([rank(1), rank(3), rank(2)], true);
	assert.deepEqual(names(players), ["Player1", "Player3", "Player2"]);
	assert.deepEqual(players[0], { name: "Player1", at: Date.UTC(2024, 6, 11, 11, 22, 23), points: 10 });
	assert.equal(parseRanking([rank(1)], false)[0].points, undefined);
});

test("skips malformed and repeated players", () =>
{
	assert.deepEqual(names(parseRanking([null, {}, rank(1, { User: " " }), rank(2, { LastAward: "soon" }), rank(3), rank(3)], true)), ["Player3"]);
});

test("rejects other responses", () =>
{
	for (const bad of [null, {}, { success: false }]) assert.throws(() => parseRanking(bad, false));
});

test("accepts only what can be shown from the disk", () =>
{
	const stored = { version: 1, fetchedAt: 5, masters: [{ name: "Player1", at: 5 }], best: [] };
	assert.ok(isUsableGamePlayers(stored));
	for (const bad of [null, {}, { ...stored, version: 0 }, { ...stored, fetchedAt: null }, { ...stored, best: null }, { ...stored, masters: [null] }, { ...stored, masters: [{ name: "a\ud83d", at: 5 }] }, { ...stored, masters: [{ name: "a" }] }])
	{
		assert.ok(!isUsableGamePlayers(bad));
	}
});
