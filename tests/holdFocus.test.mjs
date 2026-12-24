import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { holdFocus } = require("../build/test/holdFocus.js");

/** @param tops where the element is at each step, the last one for the rest of the time */
async function hold(...tops)
{
	const doc = { activeElement: undefined, defaultView: { innerHeight: 500 } };
	let shown = 0;
	const element = {
		focus: () => { doc.activeElement = element; },
		scrollIntoView: () => { shown++; tops = [200]; },
		getBoundingClientRect: () =>
		{
			const top = tops.length > 1 ? tops.shift() : tops[0];
			return { top, bottom: top + 50, left: 0 };
		},
	};
	await holdFocus(doc, () => element, () => false);
	assert.equal(doc.activeElement, element);
	return shown;
}

test("brings the element back once the page has stopped away from it", async () =>
{
	assert.equal(await hold(200, 400, 600, 800), 1);
	assert.equal(await hold(200, 0, -300), 1);
});

test("does not scroll while the element is in view", async () =>
{
	assert.equal(await hold(200, 300, 250), 0);
});
