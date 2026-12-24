import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { selectAchievement } = require("../build/test/achievementList.js");

const ROW = 80;
const VIEW = 400;

/** Imitates Steam's list, which only keeps the rows around the visible part. */
function page(achievements, { shown = true } = {})
{
	const listeners = new Map();
	const doc = {
		shown,
		activeElement: null,
		defaultView: { getComputedStyle: () => ({ overflowY: "auto" }) },
		addEventListener: (name, listener) => listeners.set(name, listener),
		removeEventListener: (name) => listeners.delete(name),
		emit: (name) => listeners.get(name)?.(),
		listeners,
	};
	let top = 0;
	const scroller = {
		ownerDocument: doc, parentElement: null, clientHeight: VIEW, scrollHeight: achievements.length * ROW,
		get scrollTop() { return top; },
		set scrollTop(value) { top = Math.max(0, Math.min(value, this.scrollHeight - VIEW)); },
	};
	doc.scroller = scroller;
	const rows = achievements.map(({ title, badge }) =>
	{
		const row = { textContent: `[HARDCORE] ${title} (5) (10)`, focus() { doc.activeElement = row; }, getBoundingClientRect: () => ({ top: 0, bottom: ROW, left: 0 }) };
		return { row, image: { src: `https://example.org/Badge/${badge}.png`, parentElement: scroller, closest: () => row } };
	});
	doc.querySelectorAll = () => doc.shown
		? rows.filter((_, i) => i * ROW >= top - ROW && i * ROW < top + VIEW + ROW).map(({ image }) => image)
		: [];
	doc.selected = () => rows.findIndex(({ row }) => row === doc.activeElement);
	return doc;
}

const many = Array.from({ length: 60 }, (_, i) => ({ title: `Number ${i}!`, badge: `${1000 + i}` }));
const target = (i) => ({ title: `Number ${i}!`, badge: `https://example.org/Badge/${1000 + i}.png` });

test("scrolls to an achievement that is not rendered yet", async () =>
{
	const doc = page(many);
	assert.equal(await selectAchievement(doc, target(47)), true);
	assert.equal(doc.selected(), 47);
	assert.equal(doc.listeners.size, 0);
});

test("waits for the page to open", async () =>
{
	const doc = page(many, { shown: false });
	setTimeout(() => { doc.shown = true; }, 200);
	assert.equal(await selectAchievement(doc, target(2)), true);
	assert.equal(doc.selected(), 2);
});

test("selects again when Steam moves the focus while the page opens", async () =>
{
	const doc = page(many);
	setTimeout(() => { doc.activeElement = null; }, 600);
	await selectAchievement(doc, target(1));
	assert.equal(doc.selected(), 1);
});

test("tells achievements with the same badge or a similar title apart", async () =>
{
	const doc = page([{ title: "Win", badge: "1" }, { title: "Win again", badge: "1" }, { title: "Win again", badge: "2" }]);
	await selectAchievement(doc, { title: "Win again", badge: "https://example.org/Badge/2_lock.png" });
	assert.equal(doc.selected(), 2);
});

test("returns to the top when the achievement is not on the page", async () =>
{
	const doc = page(many);
	assert.equal(await selectAchievement(doc, { title: "Missing" }), false);
	assert.equal(doc.scroller.scrollTop, 0);
	assert.equal(doc.selected(), -1);
});

test("stops on user input", async () =>
{
	const doc = page(many);
	setTimeout(() => doc.emit("keydown"), 120);
	assert.equal(await selectAchievement(doc, target(59)), false);
	assert.equal(doc.selected(), -1);
	assert.equal(doc.listeners.size, 0);
});
