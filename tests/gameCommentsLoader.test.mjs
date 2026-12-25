import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { GameCommentsLoader } = require("../build/test/GameCommentsLoader.js");

const MINUTE = 60 * 1000;

const comment = (n) => ({ User: "Player", ULID: "U1", Submitted: new Date(Date.UTC(2024, 0, 1) + n * MINUTE).toISOString(), CommentText: `Comment ${n}` });

/** A game with comments 1 to `count`, the newest first. */
function setup(count)
{
	const world = { count, disk: new Map(), requests: [], warnings: 0, online: true, now: 1000 * MINUTE };
	world.loader = new GameCommentsLoader({
		read: async (id) => world.disk.get(id) ?? null,
		save: async (id, comments) => world.disk.set(id, comments),
		canRequest: () => true,
		username: () => "Player",
		async request(endpoint, query)
		{
			world.requests.push(`${endpoint}?${query}`);
			if (!world.online) throw new Error("offline");
			const offset = Number(new URLSearchParams(query).get("o") ?? 0);
			const all = Array.from({ length: world.count }, (_, i) => comment(world.count - i));
			return { Total: world.count, Results: all.slice(offset, offset + 100) };
		},
		warn: () => world.warnings++,
		now: () => world.now,
	});
	world.load = async () =>
	{
		let last;
		await world.loader.load(1, (data) => last = data);
		return last;
	};
	return world;
}

test("asks for the newest comments and keeps them for an hour", async () =>
{
	const world = setup(3);
	assert.deepEqual((await world.load()).comments.map(({ text }) => text), ["Comment 3", "Comment 2", "Comment 1"]);
	assert.deepEqual(world.requests, ["API_GetComments?i=1&t=1&c=100&sort=-submitted"]);
	world.now += 59 * MINUTE;
	await world.load();
	assert.equal(world.requests.length, 1);
	world.now += 2 * MINUTE;
	await world.load();
	assert.equal(world.requests.length, 2);
});

test("loads the following pages until every comment is there", async () =>
{
	const world = setup(250);
	const first = await world.load();
	assert.deepEqual([first.comments.length, first.total], [100, 250]);
	const second = await world.loader.loadMore(1, first);
	const third = await world.loader.loadMore(1, second);
	assert.deepEqual(world.requests.slice(1), ["API_GetComments?i=1&t=1&c=100&sort=-submitted&o=100", "API_GetComments?i=1&t=1&c=100&sort=-submitted&o=200"]);
	assert.equal(new Set(third.comments.map(({ text }) => text)).size, 250);
	assert.equal(third.read, third.total);
	// Only the first page is stored
	assert.equal(world.disk.get(1).comments.length, 100);
});

test("skips no comments when new ones are posted meanwhile", async () =>
{
	const world = setup(150);
	const first = await world.load();
	world.count = 153;
	const all = await world.loader.loadMore(1, first);
	assert.equal(all.comments.length, 150);
	assert.equal(all.comments[149].text, "Comment 1");
	assert.equal(all.read, all.total);
});

test("returns nothing when a page cannot be loaded", async () =>
{
	const world = setup(150);
	const first = await world.load();
	world.online = false;
	assert.equal(await world.loader.loadMore(1, first), undefined);
	assert.equal(world.warnings, 1);
	world.online = true;
	assert.equal((await world.loader.loadMore(1, first)).comments.length, 150);
});
