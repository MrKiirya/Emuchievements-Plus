import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { unmountAll } = require("../build/test/unmount.js");

const unexpected = (error) => assert.fail(error);

test("does not remove the pages of a plugin that was loaded in the meantime", async () =>
{
	const routes = new Set(["/settings"]);
	let answer;
	const page = { unMount: () => { routes.delete("/settings"); } };
	const backend = { unMount: () => new Promise((resolve) => { answer = resolve; }) };

	const unmounted = unmountAll([page, backend], unexpected);
	assert.equal(routes.size, 0);
	routes.add("/settings");
	answer();
	await unmounted;

	assert.deepEqual([...routes], ["/settings"]);
});

test("starts with the last hook", async () =>
{
	const order = [];
	await unmountAll([1, 2, 3].map((id) => ({ unMount: () => { order.push(id); } })), unexpected);
	assert.deepEqual(order, [3, 2, 1]);
});

test("removes the other hooks if one fails", async () =>
{
	const errors = [];
	let removed = false;
	await unmountAll([
		{ unMount: () => { removed = true; } },
		{ unMount: async () => { throw new Error("rejected"); } },
		{ unMount: () => { throw new Error("thrown"); } },
	], (error) => errors.push(error.message));
	assert.equal(removed, true);
	assert.deepEqual(errors.sort(), ["rejected", "thrown"]);
});
