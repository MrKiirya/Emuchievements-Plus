import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { formatAgo, formatPercent, formatPlaytime } = require("../build/test/format.js");

test("formats playtime given in seconds", () =>
{
	assert.equal(formatPlaytime(20, "en"), "1 min");
	assert.equal(formatPlaytime(19845, "en"), "5 hr 30 min");
	assert.equal(formatPlaytime(null, "en"), undefined);
});

test("shows 100% only for everything", () =>
{
	assert.equal(formatPercent(1, "en"), "100%");
	assert.equal(formatPercent(2999 / 3000, "en"), "99.9%");
});

test("tells how long ago something was", () =>
{
	const MINUTE = 60 * 1000;
	assert.equal(formatAgo(59 * 1000, "en"), "now");
	assert.equal(formatAgo(-5 * MINUTE, "en"), "now");
	assert.equal(formatAgo(MINUTE, "en"), "1 minute ago");
	assert.equal(formatAgo(119 * MINUTE, "en"), "1 hour ago");
	assert.equal(formatAgo(49 * 60 * MINUTE, "en"), "2 days ago");
	assert.equal(formatAgo(29 * 24 * 60 * MINUTE, "en"), "29 days ago");
	assert.equal(formatAgo(364 * 24 * 60 * MINUTE, "en"), "12 months ago");
	assert.equal(formatAgo(800 * 24 * 60 * MINUTE, "en"), "2 years ago");
	assert.equal(formatAgo(5 * MINUTE, "xx-unknown"), "5 minutes ago");
});
