import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { buildPlaytimeStats, isUsableGameDetails, parseGameDetails } = require("../build/test/gameDetails.js");

const progression = {
	ID: 1,
	NumDistinctPlayers: 1000,
	TimesUsedInBeatMedian: 100,
	MedianTimeToBeat: 18000,
	TimesUsedInHardcoreBeatMedian: 150,
	MedianTimeToBeatHardcore: 19800,
	TimesUsedInCompletionMedian: 4,
	MedianTimeToComplete: 60000,
	TimesUsedInMasteryMedian: 30,
	MedianTimeToMaster: 79200,
};
const distribution = { 1: 400, 2: 170, 3: 30 };
const casualDistribution = { 1: 50, 2: 0, 3: 4 };
const hashes = {
	Results: [
		{ MD5: "0123456789abcdef0123456789abcdef", Name: "Example Quest (USA).chd", Labels: ["redump"], PatchUrl: null },
		{ MD5: "fedcba9876543210fedcba9876543210", Name: "", Labels: { 1: "rapatches" } },
		{ Name: "No hash" },
	],
};

test("splits players and medians by mode", () =>
{
	const details = parseGameDetails(progression, distribution, casualDistribution, hashes, 1);
	assert.deepEqual(buildPlaytimeStats(details, "en"), {
		unlocked: { casual: { players: "400" }, hardcore: { players: "600" } },
		beaten: {
			casual: { players: "100", percent: "25%", time: "5 hr" },
			hardcore: { players: "150", percent: "25%", time: "5 hr 30 min" },
		},
		finished: {
			// Fewer than five players, so the median is left out
			casual: { players: "4", percent: "1%", time: undefined },
			hardcore: { players: "30", percent: "5%", time: "22 hr" },
		},
	});
});

test("handles a game nobody has finished", () =>
{
	// An empty distribution arrives as an array
	const details = parseGameDetails({ ID: 1, NumDistinctPlayers: 3, MedianTimeToBeat: null }, [], [], { Results: [] }, 1);
	const stats = buildPlaytimeStats(details, "en");
	assert.deepEqual(stats.unlocked, { casual: { players: "3" }, hardcore: { players: "0" } });
	assert.deepEqual(stats.beaten.hardcore, { players: "0", percent: undefined, time: undefined });
	assert.equal(buildPlaytimeStats(parseGameDetails({ ID: 1 }, [], [], { Results: [] }, 1)), undefined);
});

test("keeps hashes that can be shown", () =>
{
	assert.deepEqual(parseGameDetails(progression, distribution, casualDistribution, hashes, 1).hashes, [
		{ name: "Example Quest (USA).chd", md5: "0123456789abcdef0123456789abcdef", labels: ["redump"] },
		{ name: "fedcba9876543210fedcba9876543210", md5: "fedcba9876543210fedcba9876543210", labels: ["rapatches"] },
	]);
});

test("keeps the players by achievements earned", () =>
{
	assert.deepEqual(parseGameDetails(progression, distribution, casualDistribution, hashes, 1).distribution, { hardcore: [400, 170, 30], casual: [50, 0, 4] });
	assert.deepEqual(parseGameDetails(progression, [], [], hashes, 1).distribution, { hardcore: [], casual: [] });
	assert.throws(() => parseGameDetails(progression, distribution, null, hashes, 1));
});

test("rejects responses and stored files of another shape", () =>
{
	assert.throws(() => parseGameDetails([], distribution, casualDistribution, hashes, 1));
	assert.throws(() => parseGameDetails(progression, null, casualDistribution, hashes, 1));
	assert.throws(() => parseGameDetails(progression, distribution, casualDistribution, { message: "Unauthenticated." }, 1));
	assert.equal(isUsableGameDetails(null), false);
	assert.equal(isUsableGameDetails({ version: 0, fetchedAt: 1, hashes: [] }), false);
	assert.equal(isUsableGameDetails({ version: 1, fetchedAt: 1, hashes: [] }), false);
	assert.equal(isUsableGameDetails(JSON.parse(JSON.stringify(parseGameDetails(progression, distribution, casualDistribution, hashes, 1)))), true);
});
