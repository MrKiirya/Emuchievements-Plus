import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { GameDetailsLoader } = require("../build/test/GameDetailsLoader.js");

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

function setup()
{
	const world = { disk: new Map(), requests: [], active: 0, maxActive: 0, now: 100 * DAY, online: true, loggedIn: true };
	world.loader = new GameDetailsLoader({
		read: async (id) => world.disk.get(id) ?? null,
		save: async (id, details) => world.disk.set(id, details),
		canRequest: () => world.loggedIn,
		async request(endpoint, query)
		{
			world.requests.push(`${endpoint}?${query}`);
			world.maxActive = Math.max(world.maxActive, ++world.active);
			await new Promise((resolve) => setImmediate(resolve));
			world.active--;
			if (!world.online) throw new Error("offline");
			return {
				API_GetGameProgression: { ID: 1, NumDistinctPlayers: 10 },
				API_GetAchievementDistribution: { 1: 4 },
				API_GetGameHashes: { Results: [] },
			}[endpoint];
		},
		warn() { },
		now: () => world.now,
	});
	world.load = async (id = 1) =>
	{
		const times = [];
		await world.loader.load(id, (details) => times.push(details.fetchedAt));
		return times;
	};
	return world;
}

test("downloads once and then uses the disk for a week", async () =>
{
	const world = setup();
	assert.deepEqual(await world.load(), [world.now]);
	assert.deepEqual(world.requests, [
		"API_GetGameProgression?i=1", "API_GetAchievementDistribution?i=1&h=1", "API_GetAchievementDistribution?i=1&h=0", "API_GetGameHashes?i=1",
	]);
	world.now += 6 * DAY;
	await world.load();
	assert.equal(world.requests.length, 4);
});

test("shows old data first and then refreshes it", async () =>
{
	const world = setup();
	const [first] = await world.load();
	world.now += 8 * DAY;
	assert.deepEqual(await world.load(), [first, world.now]);
});

test("refreshes data stored with a clock that was ahead", async () =>
{
	const world = setup();
	await world.load();
	world.now -= 30 * DAY;
	assert.equal((await world.load()).length, 2);
});

test("downloads again after the disk cache was cleared", async () =>
{
	const world = setup();
	await world.load();
	world.disk.clear();
	assert.equal((await world.load()).length, 1);
	assert.equal(world.requests.length, 8);
	assert.equal(world.disk.size, 1);
});

test("waits before repeating a failed download", async () =>
{
	const world = setup();
	world.online = false;
	assert.deepEqual(await world.load(), []);
	world.online = true;
	assert.deepEqual(await world.load(), []);
	assert.equal(world.requests.length, 1);
	world.now += 6 * MINUTE;
	assert.equal((await world.load()).length, 1);
});

test("shares a running download and never sends requests in parallel", async () =>
{
	const world = setup();
	await Promise.all([world.load(1), world.load(1), world.load(2)]);
	assert.equal(world.requests.length, 8);
	assert.equal(world.maxActive, 1);
});

test("sends nothing while logged out, and recovers after the login", async () =>
{
	const world = setup();
	world.loggedIn = false;
	assert.deepEqual(await world.load(), []);
	assert.equal(world.requests.length, 0);
	world.loggedIn = true;
	assert.equal((await world.load()).length, 1);
});
