import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { rawGameToGame } = require("../build/test/Mappers.js");

test("keeps the release date when a RetroAchievements response is mapped", () =>
{
	const mapped = rawGameToGame({ ID: "1", Title: "Example Quest", Released: "1996-09-09", ReleasedAtGranularity: "day" });
	assert.equal(mapped.id, 1);
	assert.equal(mapped.released, "1996-09-09");
	assert.equal(mapped.releasedAtGranularity, "day");
});
