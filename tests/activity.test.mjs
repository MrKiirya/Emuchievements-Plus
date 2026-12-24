import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { parseUtc } = require("../build/test/achievement.js");
const { buildActivity } = require("../build/test/activity.js");

const achievement = (title, numAwarded, dateEarned = null, more = {}) => ({
	title, description: `Do ${title}`, points: 5, badgeName: "00001", numAwarded, dateEarned, dateEarnedHardcore: null, ...more,
});
const game = (...achievements) => ({ numDistinctPlayers: 200, achievements: Object.fromEntries(achievements.map((item, i) => [i + 1, item])) });
const build = (source, timeZone = "UTC", records = []) => buildActivity(source, records, "en-US", timeZone);

test("reads dates as UTC, with or without a UTC designator", () =>
{
	const expected = Date.UTC(2024, 11, 1, 18, 42, 26);
	assert.equal(parseUtc("2024-12-01 18:42:26"), expected);
	assert.equal(parseUtc("2024-12-01T18:42:26+00:00"), expected);
	assert.equal(parseUtc("2024-12-01T18:42:26.000000Z"), expected);
	for (const bad of [null, "", "yesterday", "2024-13-01 00:00:00", {}]) assert.equal(parseUtc(bad), undefined);
});

test("groups earned achievements by day, newest first", () =>
{
	const { days } = build(game(
		achievement("First", 100, "2024-11-30 10:00:00"),
		achievement("Third", 50, "2024-12-01 12:30:00"),
		achievement("Second", 60, "2024-12-01 09:00:00"),
	));
	assert.deepEqual(days.map((day) => [day.title, day.items.map((item) => item.title)]), [
		["December 1, 2024", ["Third", "Second"]],
		["November 30, 2024", ["First"]],
	]);
});

test("uses the day of the device's time zone", () =>
{
	const source = game(achievement("Late", 1, "2024-12-01 22:30:00"));
	assert.equal(build(source).days[0].title, "December 1, 2024");
	assert.equal(build(source, "Asia/Tokyo").days[0].title, "December 2, 2024");
	assert.match(build(source, "Asia/Tokyo").days[0].items[0].time, /^7:30\sAM$/);
});

test("describes an earned achievement", () =>
{
	const { days: [{ items: [item] }] } = build(game(
		achievement("Win [m]", 50, "2024-12-01 09:00:00", { dateEarnedHardcore: "2024-12-02 09:00:00" })
	));
	assert.match(item.time, /^9:00\sAM$/);
	assert.deepEqual({ ...item, time: "" }, {
		kind: "achievement", key: "1", title: "Win", description: "Do Win [m]", points: "5", percent: "25%", mode: "hardcore", time: "",
		badge: "https://media.retroachievements.org/Badge/00001.png",
	});
});

test("suggests the three locked achievements most players have earned", () =>
{
	const { next, days } = build(game(
		achievement("Rare", 1), achievement("Common", 150), achievement("Have it", 199, "2024-12-01 09:00:00"),
		achievement("Half", 100), achievement("Some", 40),
	));
	assert.deepEqual(next.map((item) => item.title), ["Common", "Half", "Some"]);
	assert.equal(next[0].badge, "https://media.retroachievements.org/Badge/00001_lock.png");
	assert.equal(days.length, 1);
});

test("suggests nothing once everything is earned", () =>
{
	assert.deepEqual(build(game(achievement("Only", 10, "2024-12-01 09:00:00"))).next, []);
});

test("handles missing and malformed data", () =>
{
	for (const empty of [null, undefined, {}, { achievements: null }, { achievements: {} }, game({ title: "" }, null)])
	{
		assert.equal(build(empty), undefined);
	}
	const { next, days } = buildActivity({ achievements: { 7: { title: "Bare" }, 8: { title: "Bad date", dateEarned: "soon" } } }, undefined, "xx-invalid");
	assert.deepEqual(next, [{ key: "7", title: "Bare", mode: undefined, description: undefined, badge: undefined, points: undefined, percent: undefined }]);
	assert.deepEqual(days, []);
});

test("puts records into the feed on their day", () =>
{
	const record = { id: 7, title: "Level 1", description: "Finish fast", score: "2:06.20", rank: 1234, updated: "2024-12-01T10:00:00+00:00" };
	const { days } = build(
		game(achievement("Before", 1, "2024-12-01 09:00:00"), achievement("After", 1, "2024-12-01 11:00:00")),
		"UTC",
		[record, { ...record, id: 8, updated: "2024-11-20T10:00:00+00:00" }, { ...record, id: 9, updated: "never" }]
	);
	assert.deepEqual(days.map((day) => [day.title, day.achievements, day.records, day.items.map((item) => item.key)]), [
		["December 1, 2024", 2, 1, ["2", "record-7", "1"]],
		["November 20, 2024", 0, 1, ["record-8"]],
	]);
	assert.deepEqual({ ...days[0].items[1], time: "" }, {
		kind: "record", key: "record-7", title: "Level 1", description: "Finish fast", score: "2:06.20", rank: "1,234", time: "",
	});
});

test("shows a short day in full and in order", () =>
{
	const { days: [day] } = build(game(...[40, 10, 30, 20].map((awarded, i) => achievement(`At ${i}`, awarded, `2024-12-01 0${i}:00:00`))));
	assert.deepEqual(day.items.map((item) => item.title), ["At 3", "At 2", "At 1", "At 0"]);
	assert.deepEqual(day.more, []);
});

test("starts a long day with its rarest achievements and all records", () =>
{
	const record = { id: 7, title: "Level 1", score: "2:06.20", updated: "2024-12-01T10:00:00+00:00" };
	const { days: [day] } = build(game(
		achievement("Common", 150, "2024-12-01 01:00:00"),
		achievement("Rare", 5, "2024-12-01 02:00:00"),
		achievement("Unknown", null, "2024-12-01 03:00:00"),
		achievement("Same, few points", 20, "2024-12-01 04:00:00"),
		achievement("Same, many points", 20, "2024-12-01 05:00:00", { points: 25 }),
		achievement("Usual", 100, "2024-12-01 06:00:00"),
	), "UTC", [record]);
	assert.deepEqual(day.items.map((item) => item.title), ["Rare", "Same, many points", "Same, few points", "Level 1"]);
	assert.deepEqual(day.more.map((item) => item.title), ["Usual", "Unknown", "Common"]);
	assert.deepEqual([day.achievements, day.records], [6, 1]);
});

test("marks the day of the award", () =>
{
	const source = game(achievement("One", 5, "2024-12-01 01:00:00"), achievement("Two", 5, "2024-12-03 01:00:00"), achievement("Missing", 5));
	const awards = (more) => build({ ...source, ...more }).days.map((day) => [day.title, day.award]);
	assert.deepEqual(awards({ highestAwardKind: "beaten-hardcore", highestAwardDate: "2024-12-01T01:00:00+00:00" }), [
		["December 3, 2024", undefined], ["December 1, 2024", "beaten-hardcore"],
	]);
	assert.deepEqual(awards({}), [["December 3, 2024", undefined], ["December 1, 2024", undefined]]);
	const all = build(game(...["2024-12-01", "2024-12-03"].map((day) => achievement(day, 5, `${day} 01:00:00`, { dateEarnedHardcore: `${day} 01:00:00` }))));
	assert.deepEqual(all.days.map((day) => day.award), ["mastered", undefined]);
});
