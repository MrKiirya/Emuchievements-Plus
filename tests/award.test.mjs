import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { findAward } = require("../build/test/award.js");

const JAN = (day) => `2025-01-0${day} 10:00:00`;
const at = (day) => Date.UTC(2025, 0, day, 10);
const casual = (day) => ({ dateEarned: JAN(day), dateEarnedHardcore: null });
const hardcore = (day) => ({ dateEarned: JAN(1), dateEarnedHardcore: JAN(day) });
const game = (achievements, kind, date) => ({ achievements: { ...achievements }, highestAwardKind: kind, highestAwardDate: date });

test("derives Mastered and Completed from the achievements", () =>
{
	assert.deepEqual(findAward(game([hardcore(3), hardcore(5), hardcore(4)])), { kind: "mastered", at: at(5) });
	assert.deepEqual(findAward(game([hardcore(9), casual(2)])), { kind: "completed", at: at(2) });
});

test("has no award for an unfinished game", () =>
{
	for (const nothing of [undefined, null, {}, game([]), game([hardcore(1), {}]), game([{}], "unknown"), game([{}], null)])
	{
		assert.equal(findAward(nothing), undefined);
	}
});

test("reads the reported award", () =>
{
	const date = "2025-01-02T10:00:00+00:00";
	for (const [reported, kind] of [["beaten-softcore", "beaten"], ["beaten-casual", "beaten"], ["beaten-hardcore", "beaten-hardcore"], ["mastered", "mastered"]])
	{
		assert.deepEqual(findAward(game([hardcore(1), {}], reported, date)), { kind, at: at(2) });
	}
	assert.deepEqual(findAward(game([{}], "completed", "soon")), { kind: "completed", at: undefined });
});

test("uses the higher of the reported and the derived award", () =>
{
	assert.equal(findAward(game([hardcore(1)], "beaten-hardcore", JAN(1))).kind, "mastered");
	assert.equal(findAward(game([casual(1)], "mastered", JAN(1))).kind, "mastered");
});
