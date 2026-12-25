import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { MARKERS } from "./markers.mjs";

/** Returns the markers that none of the sources contains. */
export function findMissing(sources, markers = MARKERS)
{
	return markers.filter(({ pattern }) => !sources.some((source) => pattern.test(source)));
}

/** Reads the scripts of the unpacked `steamui` folder. */
export async function readSources(steamui)
{
	const entries = await readdir(steamui, { withFileTypes: true });
	const scripts = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".js"));
	if (scripts.length === 0)
	{
		throw new Error("The archive has no scripts in the steamui folder");
	}
	return Promise.all(scripts.map(({ name }) => readFile(join(steamui, name), "utf8")));
}
