/**
 * Checks whether the current Steam clients still have the parts of the interface that the plugin uses.
 * Exit code: 0 if they do, 1 if a required part is missing, 2 if a client could not be checked.
 */
import { appendFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHANNELS, readManifest, unpackInterface } from "./archive.mjs";
import { createReport, hasProblem } from "./report.mjs";
import { findMissing, readSources } from "./scan.mjs";

async function check(channel)
{
	const result = { channel };
	const folder = await mkdtemp(join(tmpdir(), "steam-canary-"));
	try
	{
		const manifest = await readManifest(channel);
		result.version = manifest.version;
		const sources = await readSources(await unpackInterface(manifest, folder));
		result.missing = findMissing(sources).map(({ feature, name, optional }) => ({ feature, name, optional }));
	} catch (error)
	{
		result.error = error.message;
	} finally
	{
		await rm(folder, { recursive: true, force: true });
	}
	return result;
}

const results = await Promise.all(Object.keys(CHANNELS).map(check));
const report = createReport(results);
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY)
{
	await appendFile(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
}
if (process.env.GITHUB_OUTPUT)
{
	await appendFile(process.env.GITHUB_OUTPUT, `results=${JSON.stringify(results)}\n`);
}
process.exitCode = results.some(hasProblem) ? 1 : results.some(({ error }) => error) ? 2 : 0;
