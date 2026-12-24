import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { createNoteMatcher } = require("../build/test/shortcutNote.js");

const template = "Some information on %1$s is unavailable because it is a non-Steam game.";

test("recognises the note for any game", () =>
{
	const isNote = createNoteMatcher(template);
	assert.equal(isNote("Some information on Example Quest is unavailable because it is a non-Steam game."), true);
	assert.equal(isNote("Some information on $& (USA) is unavailable because it is a non-Steam game."), true);
	assert.equal(isNote("Some information on Example Quest"), false);
	assert.equal(isNote(""), false);
	assert.equal(isNote(null), false);
});

test("hides nothing when Steam's text is missing or has changed", () =>
{
	for (const value of [undefined, null, "", "%1$s", "No placeholder in this rather long text", "%1$s and %1$s are two placeholders here"])
	{
		assert.equal(createNoteMatcher(value), undefined, String(value));
	}
});
