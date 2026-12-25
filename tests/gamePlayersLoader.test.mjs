import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { GamePlayersLoader } = require("../build/test/GamePlayersLoader.js");

const MINUTE = 60 * 1000;
const rank = (n) => ({ User: `Player${n}`, TotalScore: 10 * n, LastAward: "2024-07-11 11:22:23" });

function setup({ masters = 5 } = {})
{
	const world = { disk: new Map(), requests: [], broken: "", now: 1000 * MINUTE };
	const loader = new GamePlayersLoader({
		read: async (id) => world.disk.get(id) ?? null,
		save: async (id, players) => world.disk.set(id, players),
		canRequest: () => true,
		username: () => "Player",
		async request(endpoint, query)
		{
			world.requests.push(`${endpoint}?${query}`);
			if (world.broken === endpoint) throw new Error("offline");
			return Array.from({ length: query.endsWith("t=1") ? masters : 8 }, (_, i) => rank(i + 1));
		},
		warn() { },
		now: () => world.now,
	});
	world.load = async () =>
	{
		let last;
		world.upToDate = await loader.load(1, (data) => last = data);
		return last;
	};
	return world;
}

test("asks for the latest masters and keeps them for an hour", async () =>
{
	const world = setup();
	const { masters, best } = await world.load();
	assert.deepEqual([masters.length, best.length], [5, 0]);
	assert.deepEqual(world.requests, ["API_GetGameRankAndScore?g=1&t=1"]);
	world.now += 59 * MINUTE;
	await world.load();
	assert.equal(world.requests.length, 1);
	world.now += 2 * MINUTE;
	await world.load();
	assert.equal(world.requests.length, 2);
});

test("asks for the best scores if there are few masters", async () =>
{
	const world = setup({ masters: 2 });
	const { masters, best } = await world.load();
	assert.deepEqual([masters.length, best.length, best[0].points], [2, 8, 10]);
	assert.equal(world.requests[1], "API_GetGameRankAndScore?g=1&t=0");
});

test("keeps the old players if one of the requests fails", async () =>
{
	const world = setup();
	const before = await world.load();
	world.now += 61 * MINUTE;
	world.broken = "API_GetGameRankAndScore";
	assert.deepEqual(await world.load(), before);
	assert.equal(world.upToDate, false);
});
