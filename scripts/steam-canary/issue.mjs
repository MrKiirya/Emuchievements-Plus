/** Keeps one open issue while a required part is missing and closes it when all parts are found again. */
import { pathToFileURL } from "node:url";
import { createReport, hasProblem } from "./report.mjs";

export const TITLE = "Steam client update may affect the plugin";

const AUTHOR = "github-actions[bot]";

function createBody(results, runUrl)
{
	return [
		"The weekly check did not find some parts of Steam's interface that the plugin uses. The features listed below may not work with these clients.",
		createReport(results),
		`Details: [last run](${runUrl}). The check is described in \`scripts/steam-canary/README.md\`.`,
	].join("\n\n");
}

/** @param request calls the API of the repository: (method, path, body) => parsed response */
export async function syncIssue(request, results, runUrl)
{
	const broken = results.some(hasProblem);
	if (!broken && results.some(({ error }) => error))
	{
		// Unknown state: an open issue stays as it is
		return "unchanged";
	}
	const issues = await request("GET", `/issues?state=open&per_page=100&creator=${encodeURIComponent(AUTHOR)}`);
	const issue = issues.find(({ title, pull_request: pullRequest }) => title === TITLE && !pullRequest);
	if (broken)
	{
		const body = createBody(results, runUrl);
		if (issue)
		{
			await request("PATCH", `/issues/${issue.number}`, { body });
			return "updated";
		}
		await request("POST", "/issues", { title: TITLE, body });
		return "created";
	}
	if (!issue)
	{
		return "unchanged";
	}
	await request("POST", `/issues/${issue.number}/comments`, { body: `All required parts were found in the current clients: [run](${runUrl}).` });
	await request("PATCH", `/issues/${issue.number}`, { state: "closed", state_reason: "completed" });
	return "closed";
}

async function main()
{
	const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN, RESULTS, RUN_URL } = process.env;
	const request = async (method, path, body) =>
	{
		const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
			method,
			headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${GITHUB_TOKEN}` },
			body: body && JSON.stringify(body),
		});
		if (!response.ok)
		{
			throw new Error(`${method} ${path}: HTTP ${response.status}`);
		}
		return response.json();
	};
	console.log(`Issue: ${await syncIssue(request, JSON.parse(RESULTS), RUN_URL)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
{
	await main();
}
