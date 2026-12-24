import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { buildGameInfo, formatReleaseDate, imageUrl } = require("../build/test/gameInfo.js");

const game = {
	title: "Example Quest",
	consoleName: "PlayStation",
	developer: "Example Studio",
	publisher: "Example Publisher",
	genre: "Platforming",
	released: "1996-09-09",
	releasedAtGranularity: "day",
	imageBoxArt: "/Images/100003.png",
	imageTitle: "/Images/100001.png",
	imageIngame: "/Images/100002.png",
	numDistinctPlayers: 12345,
	numAchievements: 2,
	achievements: { 1: { points: 5 }, 2: { points: 1000 } },
};

test("maps a complete game", () =>
{
	assert.deepEqual(buildGameInfo(game, "en"), {
		title: "Example Quest",
		platform: "PlayStation",
		developer: "Example Studio",
		publisher: "Example Publisher",
		genre: "Platforming",
		released: "September 9, 1996",
		achievements: "2",
		points: "1,005",
		players: "12,345",
		boxArt: "https://media.retroachievements.org/Images/100003.png",
		screenshots: [
			"https://media.retroachievements.org/Images/100001.png",
			"https://media.retroachievements.org/Images/100002.png",
		],
	});
});

test("leaves out empty, zero and missing values", () =>
{
	const info = buildGameInfo({
		title: "Example Quest",
		consoleName: "PlayStation",
		developer: "",
		publisher: "  ",
		genre: null,
		released: null,
		releasedAtGranularity: "day",
		imageBoxArt: "/Images/000002.png",
		numDistinctPlayers: 0,
	}, "en");
	assert.deepEqual(
		Object.keys(info).filter((key) => info[key] !== undefined && key !== "screenshots"),
		["title", "platform"]
	);
	assert.deepEqual(info.screenshots, []);
});

test("returns nothing when only the title is known", () =>
{
	assert.equal(buildGameInfo(undefined), undefined);
	assert.equal(buildGameInfo(null), undefined);
	assert.equal(buildGameInfo({}), undefined);
	assert.equal(buildGameInfo({ title: "Example Quest" }), undefined);
});

test("shows only the known part of the release date", () =>
{
	assert.equal(formatReleaseDate("1996-09-09", "day", "en"), "September 9, 1996");
	assert.equal(formatReleaseDate("1996-09-01", "month", "en"), "September 1996");
	assert.equal(formatReleaseDate("1996-01-01", "year", "en"), "1996");
	assert.equal(formatReleaseDate("1992-06-02 00:00:00", "day", "en"), "June 2, 1992");
});

test("ignores release dates it cannot read", () =>
{
	for (const value of [null, undefined, "", NaN, 1996, "unknown", "1996-13-40", "1996-02-31"])
	{
		assert.equal(formatReleaseDate(value, "day", "en"), undefined, String(value));
	}
});

test("falls back to English for a locale Intl does not accept", () =>
{
	assert.equal(formatReleaseDate("1996-09-09", "day", "not_a_locale"), "September 9, 1996");
});

test("accepts only RetroAchievements image paths", () =>
{
	assert.equal(imageUrl("/Images/123456.png"), "https://media.retroachievements.org/Images/123456.png");
	assert.equal(imageUrl("https://example.com/a.png"), undefined);
	assert.equal(imageUrl("/Images/000001.png"), undefined);
	assert.equal(imageUrl(""), undefined);
});
