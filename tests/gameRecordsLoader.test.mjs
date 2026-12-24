import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { GameRecordsLoader } = require("../build/test/GameRecordsLoader.js");

const MINUTE = 60 * 1000;

function setup(respond)
{
	const world = { disk: new Map(), requests: [], user: "Player & Co", now: 1000 * MINUTE };
	const loader = new GameRecordsLoader({
		read: async (id) => world.disk.get(id) ?? null,
		save: async (id, records) => world.disk.set(id, records),
		canRequest: () => true,
		username: () => world.user,
		async request(endpoint, query)
		{
			world.requests.push(`${endpoint}?${query}`);
			return respond();
		},
		warn() { },
		now: () => world.now,
	});
	world.expire = () => loader.expire(1);
	world.load = async () =>
	{
		const loaded = [];
		await loader.load(1, (data) => loaded.push(data.records.length));
		return loaded;
	};
	return world;
}

const failure = (status, body) => () => { throw Object.assign(new Error("failed"), { status, body }); };

test("asks for the user's own entries and keeps them for ten minutes", async () =>
{
	const entry = { FormattedScore: "10", Rank: 1, DateUpdated: "2024-12-01T10:00:00+00:00" };
	const world = setup(() => ({ Results: [{ ID: 7, Title: "Level 1", UserEntry: entry }] }));
	assert.deepEqual(await world.load(), [1]);
	assert.deepEqual(world.requests, ["API_GetUserGameLeaderboards?i=1&u=Player%20%26%20Co&c=500"]);

	world.now += 9 * MINUTE;
	assert.deepEqual(await world.load(), [1]);
	assert.equal(world.requests.length, 1);

	world.now += 2 * MINUTE;
	assert.deepEqual(await world.load(), [1, 1]);
	assert.equal(world.requests.length, 2);
});

test("remembers that there are no records", async () =>
{
	for (const body of ['["Game has no leaderboards"]', '["User has no leaderboards on this game"]'])
	{
		const world = setup(failure(422, body));
		assert.deepEqual(await world.load(), [0]);
		assert.deepEqual(await world.load(), [0]);
		assert.equal(world.requests.length, 1);
	}
});

test("does not treat other errors as an empty list", async () =>
{
	for (const respond of [failure(422, '{"message":"invalid"}'), failure(500, "has no leaderboards"), failure(undefined, undefined)])
	{
		const world = setup(respond);
		assert.deepEqual(await world.load(), []);
		assert.equal(world.disk.size, 0);
	}
});

test("never shows the records of another account", async () =>
{
	const world = setup(() => ({ Results: [] }));
	assert.deepEqual(await world.load(), [0]);
	world.user = "Someone";
	assert.deepEqual(await world.load(), [0]);
	assert.equal(world.requests.length, 2);

	const switched = setup(() =>
	{
		switched.user = "Someone";
		return { Results: [] };
	});
	assert.deepEqual(await switched.load(), []);
});

test("asks again after playing, even if the last answer is recent or failed", async () =>
{
	let online = true;
	const world = setup(() => online ? { Results: [] } : failure(500, "")());
	await world.load();
	world.expire();
	assert.deepEqual(await world.load(), [0, 0]);
	assert.deepEqual(await world.load(), [0]);
	assert.equal(world.requests.length, 2);

	online = false;
	world.expire();
	assert.deepEqual(await world.load(), [0]);
	online = true;
	world.expire();
	assert.deepEqual(await world.load(), [0, 0]);
	assert.equal(world.requests.length, 4);
});
