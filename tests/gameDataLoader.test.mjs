import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { GameDataLoader, REFRESH_PAUSE_MS } = require("../build/test/GameDataLoader.js");

const HOUR = 60 * 60 * 1000;

function setup()
{
	const world = { disk: new Map(), requests: 0, now: 1000 * HOUR, online: true, loggedIn: true };
	const source = {
		read: async (id) => world.disk.get(id) ?? null,
		save: async (id, data) => world.disk.set(id, data),
		canRequest: () => world.loggedIn,
		username: () => "Player",
		async request()
		{
			world.requests++;
			world.onRequest?.();
			world.now += 2000;
			if (!world.online) throw new Error("offline");
		},
		warn() { },
		now: () => world.now,
	};
	world.loader = new GameDataLoader(source, {
		name: "data",
		freshMs: HOUR,
		isUsable: (stored) => Boolean(stored),
		async download({ request, now })
		{
			await request();
			return { fetchedAt: now() };
		},
	});
	world.load = async () =>
	{
		let calls = 0;
		return [await world.loader.load(1, () => calls++), calls];
	};
	return world;
}

test("tells whether the data is up to date", async () =>
{
	const world = setup();
	assert.deepEqual(await world.load(), [true, 1]);
	assert.deepEqual(await world.load(), [true, 1]);
	assert.equal(world.requests, 1);

	world.online = false;
	world.now += 2 * HOUR;
	assert.deepEqual(await world.load(), [false, 1]);
	// Not requested again yet, but still reported as out of date
	assert.deepEqual(await world.load(), [false, 1]);
	assert.equal(world.requests, 2);
});

test("tells that nothing can be loaded while logged out", async () =>
{
	const world = setup();
	world.loggedIn = false;
	assert.deepEqual(await world.load(), [false, 0]);
	assert.equal(world.loader.refreshPause(1), 0);
});

test("asks for a pause after each request, even a failed one", async () =>
{
	const world = setup();
	assert.equal(world.loader.refreshPause(1), 0);
	await world.load();
	assert.equal(world.loader.refreshPause(1), REFRESH_PAUSE_MS);
	assert.equal(world.loader.refreshPause(2), 0);
	world.now += REFRESH_PAUSE_MS - 1;
	assert.equal(world.loader.refreshPause(1), 1);
	world.now += 1;
	assert.equal(world.loader.refreshPause(1), 0);

	world.online = false;
	world.loader.expire(1);
	await world.load();
	assert.equal(world.loader.refreshPause(1), REFRESH_PAUSE_MS);
});

test("does not wait for a clock that was set back", async () =>
{
	const world = setup();
	await world.load();
	world.now -= 5 * HOUR;
	assert.equal(world.loader.refreshPause(1), 0);
});

test("loads again what expired during a download", async () =>
{
	const world = setup();
	let first = true;
	world.onRequest = () => first && (first = false, world.loader.expire(1));
	await world.load();
	await world.load();
	assert.equal(world.requests, 2);
	await world.load();
	assert.equal(world.requests, 2);
});
