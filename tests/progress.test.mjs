import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { buildProgress } = require("../build/test/progress.js");

const item = (title, numAwarded, more = {}) => ({ title, points: 5, trueRatio: 8, badgeName: "00001", numAwarded, ...more });
const casual = (date) => ({ dateEarned: date });
const hardcore = (date) => ({ dateEarned: date, dateEarnedHardcore: date });
const build = (...achievements) => buildProgress({ numDistinctPlayers: 200, achievements: { ...achievements } }, "en-US", "UTC");
const titles = (row) => row.items.map(({ title }) => title);

test("separates hardcore from casual", () =>
{
	const progress = build(
		item("Old", 100, hardcore("2025-01-01 10:00:00")),
		item("New", 20, { ...hardcore("2025-01-03 10:00:00"), points: 10, trueRatio: 25 }),
		item("Casual", 50, casual("2025-01-02 10:00:00")),
		item("Easy casual", 150, casual("2025-01-01 09:00:00")),
		item("Rare", 1), item("Common", 190),
	);
	assert.deepEqual([progress.total, progress.earned, progress.hardcore, progress.casual, progress.left], [6, 4, 2, 2, 4]);
	assert.deepEqual(progress.points, { earned: "25", possible: "35" });
	assert.equal(progress.retroPoints, "33");
	assert.equal(progress.first, "Jan 1, 2025");
	assert.equal(progress.last, "Jan 3, 2025");
	assert.deepEqual(titles(progress.recent), ["New", "Casual", "Old", "Easy casual"]);
	assert.deepEqual(progress.recent.items.map(({ mode }) => mode), ["hardcore", "casual", "hardcore", "casual"]);
	assert.deepEqual(titles(progress.retry), ["Easy casual", "Casual"]);
	assert.deepEqual(titles(progress.missing), ["Common", "Rare"]);
	assert.equal(progress.award, undefined);
});

test("dates the award in the device's time zone", () =>
{
	const game = { achievements: { 1: item("One", 5, hardcore("2025-01-03 22:00:00")) } };
	assert.deepEqual(buildProgress(game, "en-US", "UTC").award, { kind: "mastered", date: "Jan 3, 2025" });
	assert.deepEqual(buildProgress(game, "en-US", "Asia/Tokyo").award, { kind: "mastered", date: "Jan 4, 2025" });
});

test("shows the playtime, and the first achievement if there is more than one", () =>
{
	const game = (userTotalPlaytime, ...achievements) => buildProgress({ userTotalPlaytime, achievements: { ...achievements } }, "en-US", "UTC");
	const one = item("One", 5, hardcore("2025-01-03 10:00:00"));
	const { playtime, first, last } = game(5400, one, item("Two", 5, casual("2025-01-05 10:00:00")), item("Undated", 5, hardcore("someday")));
	assert.deepEqual([playtime, first, last], ["1 hr 30 min", "Jan 3, 2025", "Jan 5, 2025"]);
	for (const none of [0, null, undefined]) assert.deepEqual([game(none, one).playtime, game(none, one).first], [undefined, undefined]);
});

test("limits a row, unless only one achievement would be hidden", () =>
{
	const many = (count) => build(...Array.from({ length: count }, (_, i) => item(`No ${i}`, 1))).missing;
	assert.deepEqual([many(13).items.length, many(13).more], [13, 0]);
	assert.deepEqual([many(14).items.length, many(14).more, many(14).total], [12, 2, 14]);
});

test("lists the rarest earned achievements unless the recent row shows them all", () =>
{
	const day = (i) => `2025-01-${10 + i} 10:00:00`;
	const earned = (count) => Array.from({ length: count }, (_, i) => item(`No ${i}`, 100 - i, i % 2 ? casual(day(i)) : hardcore(day(i))));
	assert.deepEqual(build(...earned(13)).rarest.items, []);
	const { rarest } = build(...earned(14), item("Unknown", null, hardcore(day(0))), item("Locked", 1));
	assert.deepEqual([rarest.items.length, rarest.more], [12, 0]);
	assert.deepEqual(titles(rarest).slice(0, 3), ["No 13", "No 12", "No 11"]);
});

test("handles a game that was not started and missing data", () =>
{
	const progress = build(item("One", null), { title: null }, null);
	assert.deepEqual([progress.total, progress.earned, progress.left], [1, 0, 1]);
	assert.deepEqual(progress.rarest.items, []);
	assert.equal(progress.last, undefined);
	assert.equal(progress.retroPoints, "0");
	const unknown = buildProgress({ achievements: { 1: item("One", 5, hardcore("someday")) } });
	assert.deepEqual([unknown.award, unknown.last], [{ kind: "mastered", date: undefined }, undefined]);
	for (const nothing of [undefined, null, {}, { achievements: {} }]) assert.equal(buildProgress(nothing), undefined);
});
