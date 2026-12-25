import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const folder = new URL("../src/ts/localisation/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, folder), "utf8"));
const placeholders = (string) => string.split("%%").length - 1;
const english = read("en.json");

for (const file of readdirSync(folder).filter((name) => name !== "en.json"))
{
	test(`${file} matches the English strings`, () =>
	{
		for (const [key, string] of Object.entries(read(file)))
		{
			assert.ok(key in english, `${key} is unknown`);
			assert.equal(placeholders(string), placeholders(english[key]), `${key} has a different number of placeholders`);
		}
	});
}
