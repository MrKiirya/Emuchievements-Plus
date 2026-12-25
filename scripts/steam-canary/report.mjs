import { FEATURES } from "./markers.mjs";

/**
 * @typedef {{ channel: string, version?: string, missing?: { feature: string, name: string, optional?: boolean }[], error?: string }} Result
 * `error` is set when the client could not be checked.
 */

export function hasProblem({ missing = [] })
{
	return missing.some(({ optional }) => !optional);
}

function describe({ channel, version, missing = [], error })
{
	const title = `### ${channel}${version ? `, client ${version}` : ""}`;
	if (error)
	{
		return `${title}\n\nCould not be checked: ${error}`;
	}
	const list = (entries) => Object.entries(FEATURES).flatMap(([feature, label]) =>
	{
		const names = entries.filter((entry) => entry.feature === feature).map(({ name }) => name);
		return names.length > 0 ? [`- ${label}: ${names.join(", ")}`] : [];
	}).join("\n");
	const required = list(missing.filter(({ optional }) => !optional));
	const optional = list(missing.filter((entry) => entry.optional));
	return [
		title,
		required ? `Missing parts by affected feature:\n\n${required}` : "All required parts were found.",
		...(optional ? [`Missing optional parts, for which the plugin has another way:\n\n${optional}`] : []),
	].join("\n\n");
}

/** Markdown for the summary of the run and for the issue. */
export function createReport(results)
{
	return results.map(describe).join("\n\n");
}
