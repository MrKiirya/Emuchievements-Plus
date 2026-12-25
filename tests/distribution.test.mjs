import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { buildDistribution } = require("../build/test/distribution.js");

const players = { hardcore: [40, 30, 20, 10], casual: [10, 0, 0, 5] };
const build = (user, distribution = players) => buildDistribution(distribution, { hardcore: 0, casual: 0, ...user }, "en-US");

test("has a bar for every number of achievements in a small set", () =>
{
	const { bars } = build({});
	assert.deepEqual(bars.map(({ from, to }) => [from, to]), [[1, 1], [2, 2], [3, 3], [4, 4]]);
	// Shares of the highest bar, which has 50 players
	assert.deepEqual(bars.map(({ hardcore, casual }) => [hardcore, casual]), [[0.8, 0.2], [0.6, 0], [0.4, 0], [0.2, 0.1]]);
});

test("groups a large set like the site and keeps the last bar for all achievements", () =>
{
	const counts = Array.from({ length: 54 }, () => 1);
	const { bars } = build({ hardcore: 54 }, { hardcore: counts, casual: [] });
	assert.equal(bars.length, 21);
	assert.deepEqual([bars[0].from, bars[19].to], [1, 53]);
	assert.deepEqual([bars[20].from, bars[20].to, bars[20].hardcore], [54, 54, 1 / 3]);
	bars.slice(1).forEach(({ from }, i) => assert.equal(from, bars[i].to + 1));
	assert.equal(build({}, { hardcore: counts.slice(0, 43), casual: [] }).bars.length, 43);
});

test("compares the user with the players of the same mode", () =>
{
	const { user, ahead, all, mode } = build({ hardcore: 3 });
	assert.deepEqual([user, ahead, all, mode], [{ hardcore: 2, casual: undefined }, "70%", "10%", "hardcore"]);
	assert.deepEqual(build({ hardcore: 1, casual: 2 }).user, { hardcore: 0, casual: 1 });
	const casual = build({ casual: 4 });
	assert.deepEqual([casual.ahead, casual.all, casual.mode], ["66.7%", "33.3%", "casual"]);
});

test("shows no share for a user who is ahead of nobody", () =>
{
	assert.equal(build({ hardcore: 1 }).ahead, undefined);
	const { user, ahead, mode } = build({});
	assert.deepEqual([user, ahead, mode], [{ hardcore: undefined, casual: undefined }, undefined, "hardcore"]);
});

test("handles achievements that were added or removed since", () =>
{
	assert.equal(build({ hardcore: 9 }).user.hardcore, 3);
	assert.equal(build({ hardcore: 2 }, { hardcore: [20], casual: [0, 0, 1] }).bars.length, 3);
});

test("shows nothing when there is not enough data", () =>
{
	assert.equal(build({ hardcore: 1 }, { hardcore: [], casual: [] }), undefined);
	assert.equal(build({ hardcore: 1 }, { hardcore: [100], casual: [5] }), undefined);
	assert.equal(build({ hardcore: 1 }, { hardcore: [5, 2], casual: [1, 1] }), undefined);
});
