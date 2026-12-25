import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { parseManifest, verifyArchive } from "../scripts/steam-canary/archive.mjs";
import { syncIssue, TITLE } from "../scripts/steam-canary/issue.mjs";
import { FEATURES, MARKERS } from "../scripts/steam-canary/markers.mjs";
import { createReport, hasProblem } from "../scripts/steam-canary/report.mjs";
import { findMissing } from "../scripts/steam-canary/scan.mjs";

/** Invented code in the style of a minified bundle, one line per marker. */
const SAMPLES = {
	"route of the game page with `renderFunc`": "(0,Y.jsx)(aa,{path:Z.Library.App.Root(),children:(0,Y.jsx)(bb,{renderFunc:cc})})",
	"tabs host with `fnOnCancelFromTabHeader`": "(0,Y.jsx)(dd,{fnOnCancelFromTabHeader:p,overview:e.overview})",
	"tab control with `tabs`": "(0,Y.jsx)(ee,{tabs:i,activeTab:r})",
	"type of a non-Steam game": "ff=e=>e.app_type==1073741824",
	"tab `WhatsNew`": "{id:`WhatsNew`,title:`#AppDetails_Tab_Activity`,content:gg}",
	"tab `YourStuff`": "{id:`YourStuff`,title:`#AppDetails_Tab_YourStuff`,content:gg}",
	"tab `Community`": "{id:`Community`,title:`#AppDetails_Tab_Community`,content:gg}",
	"tab `GameInfo`": "{id:\"GameInfo\",title:\"#AppDetails_Tab_GameInfo\",renderTabAddon:()=>(0,Y.jsx)(hh,{overview:a}),content:gg}",
	"section `achievements` in `setSections`": "e.setSections.has(`achievements`)&&ii",
	"string `#AppDetails_Shortcut_Explanation`": "A(`#AppDetails_Shortcut_Explanation`,name)",
	"translation `AppDetails_Shortcut_Explanation`": "export{jj as AppDetails_Shortcut_Explanation}",
	"field `m_setSectionsMemo`": "this.m_setSectionsMemo=s",
	"query key `achievements`, `schema_v2`": "function ss(e,...t){return[`achievements`,e,...t]}var tt=e=>ss(e,`schema_v2`);",
	"query key `achievements`, `globalpercentages`": "function $s(e,...t){return[`achievements`,e,...t]}var tt=1,uu=e=>$s(e,`globalpercentages`);",
	"query key `achievements`, `user_achievements`": "{queryKey:[\"achievements\",e,\"user_achievements\",t]}",
	"query key `achievements`, `local_user_achievements`": "{queryKey:[`achievements`,e,`local_user_achievements`,t]}",
	"result of `GetSections` passed as `setSections`": "n=this.GetSections(t,e);return(0,Y.jsx)(vv,{parentComponent:this,setSections:n,overview:t})",
	"call of `BHasStoreCategory` for achievements": "case 6:return e.BHasStoreCategory(22)",
	"call of `urlStore.BuildCachedAchievementIconURL`": "window.urlStore=ww;var xx={strImage:ww.BuildCachedAchievementIconURL(t,r.icon())}",
	"call of `RemotePlayStore_SteamUI.BIsStreamingRemotePlayTogetherGame`": "window.RemotePlayStore_SteamUI=yy;var zz=yy.BIsStreamingRemotePlayTogetherGame(e)",
	"field `m_achievementProgress`": "this.m_achievementProgress=void 0",
	"field `mapCache`": "n.mapCache.get(e)",
	"field `m_mapMyAchievements`": "this.m_mapMyAchievements.get(e)",
	"field `m_mapGlobalAchievements`": "this.m_mapGlobalAchievements.get(e)",
	"route `achievements/my/individual`": "Individual:e=>`${kk(e)}/achievements/my/individual`",
	"attribute `data-index` of the rows": "{\"data-index\":e.index}",
	"field `m_history`": "this.m_history.push(e)",
	"field `GamepadUIMainWindowInstance`": "get GamepadUIMainWindowInstance(){return ll}",
	"collection `deckDesktopApps`": "get deckDesktopApps(){return mm}",
	"event `RegisterForAppLifetimeNotifications`": "SteamClient.GameSessions.RegisterForAppLifetimeNotifications(nn)",
	"global `LocalizationManager`": "window.LocalizationManager=oo",
	"field `m_rgLocalesToUse`": "this.m_rgLocalesToUse=e",
};

/** Methods, globals and strings have the same form, so their samples are made from the name. */
function sampleOf({ name })
{
	const [, kind, value] = /^(\w+) `(.+)`$/.exec(name) ?? [];
	const byKind = {
		method: `x=1}async ${value}(e,t){return e}`,
		global: `var pp=new qq;window.${value}=pp;`,
		string: `rr(e,\`${value}\`)`,
	};
	return SAMPLES[name] ?? byKind[kind];
}

const sources = MARKERS.map(sampleOf);

test("finds every marker", () =>
{
	assert.deepEqual(findMissing(sources), []);
	assert.deepEqual(findMissing([sources.join(";")]), []);
});

test("reports each marker that is missing, and only that one", () =>
{
	for (const [index, marker] of MARKERS.entries())
	{
		assert.deepEqual(findMissing(sources.filter((_, other) => other !== index)), [marker], marker.name);
	}
});

test("does not accept a marker name in another place", () =>
{
	const missing = (name, source) => findMissing([source], MARKERS.filter((marker) => marker.name === name)).length === 1;
	assert.equal(missing("tab `WhatsNew`", "{id:`WhatsNew`,title:`#HomeTab_WhatsNew`,content:gg}"), true, "tab of the library");
	assert.equal(missing("tab `GameInfo`", "var GameInfo=`Game Info`"), true, "translation");
	assert.equal(missing("method `GetAchievements`", "lj.GetAchievements(e)"), true, "call");
	assert.equal(missing("method `GetAchievements`", "async ForceGetAchievements(e){}"), true, "longer name");
	assert.equal(missing("tabs host with `fnOnCancelFromTabHeader`", "let{fnOnCancelFromTabHeader:t,...n}=e"), true, "reading the property");
});

/** Returns the names of the missing markers whose name contains `part`. */
const missingNames = (part, source) => findMissing([source], MARKERS.filter(({ name }) => name.includes(part))).map(({ name }) => name);

test("reports a renamed query key", () =>
{
	const helper = (key) => `function ss(e,...t){return[\`achievements\`,e,...t]}var tt=e=>ss(e,\`${key}\`);`;
	const name = "query key `achievements`, `schema_v2`";
	assert.deepEqual(missingNames("schema_v2", helper("schema_v2")), []);
	for (const renamed of ["schema", "schema_v3", "schema_v20"])
	{
		assert.deepEqual(missingNames("schema_v2", helper(renamed)), [name], renamed);
	}
	// The old name in an unrelated place does not hide the change
	assert.deepEqual(missingNames("schema_v2", `${helper("schema_v3")}aa(e,\`schema_v2\`);[\`games\`,e,\`schema_v2\`]`), [name]);
	// The first part of the key can be renamed as well
	assert.deepEqual(missingNames("schema_v2", helper("schema_v2").replace("achievements", "achievement_data")), [name]);
	// A longer key does not stand in for a shorter one
	assert.deepEqual(missingNames("`user_achievements`", helper("local_user_achievements")), ["query key `achievements`, `user_achievements`"]);
});

test("reports a method that is no longer used the way the plugin expects", () =>
{
	const icon = "BuildCachedAchievementIconURL";
	assert.equal(missingNames(icon, `window.urlStore=ww;xx.${icon}(e,t)`).length, 1, "called on another object");
	assert.equal(missingNames(icon, `var aa=new bb;aa.${icon}(e,t)`).length, 1, "object without the global");
	assert.equal(missingNames("result of `GetSections`", "n=this.GetSections(t,e);return(0,Y.jsx)(vv,{parentComponent:this,sections:n})").length, 1, "renamed property");
	assert.equal(missingNames("call of `BHasStoreCategory`", "e.BHasStoreCategory(28)").length, 1, "another category");
});

test("every marker has a known feature and its own name", () =>
{
	assert.equal(new Set(MARKERS.map(({ name }) => name)).size, MARKERS.length);
	for (const { feature, name } of MARKERS)
	{
		assert.ok(FEATURES[feature], name);
	}
	for (const feature of Object.keys(FEATURES))
	{
		assert.ok(MARKERS.some((marker) => marker.feature === feature && !marker.optional), feature);
	}
});

const FILE = `steamui_websrc_all.zip.${"a".repeat(40)}`;
const SHA256 = "b".repeat(64);

function manifest({ file = FILE, size = "1000", sha256 = SHA256 } = {})
{
	return `"steamrt64"
{
	"version"		"1700000000"
	"steamui_websrc_sounds_all"
	{
		"file"		"steamui_websrc_sounds_all.zip.${"c".repeat(40)}"
		"size"		"5"
		"sha2"		"${"d".repeat(64)}"
	}
	"steamui_websrc_all"
	{
		"file"		"${file}"
		"size"		"${size}"
		"sha2"		"${sha256}"
		"zipvz"		"steamui_websrc_all.zip.vz.${"e".repeat(40)}_900"
		"sha2vz"		"${"f".repeat(64)}"
	}
}`;
}

test("reads the version and the archive from a manifest", () =>
{
	const expected = { version: "1700000000", file: FILE, size: 1000, sha256: SHA256 };
	assert.deepEqual(parseManifest(manifest()), expected);
	assert.deepEqual(parseManifest(manifest().replaceAll("\n", "\r\n")), expected);
});

test("rejects a manifest with unexpected content", () =>
{
	for (const text of ["", "<html></html>", manifest({ file: "../other.zip" }), manifest({ size: "0" }), manifest({ size: "9999999999" }), manifest({ sha256: "" })])
	{
		assert.throws(() => parseManifest(text), /unexpected format/);
	}
});

test("rejects an archive that differs from the manifest", () =>
{
	const data = Buffer.from("archive");
	const sha256 = createHash("sha256").update(data).digest("hex");
	assert.doesNotThrow(() => verifyArchive(data, { size: 7, sha256 }));
	assert.throws(() => verifyArchive(data, { size: 8, sha256 }), /does not match/);
	assert.throws(() => verifyArchive(Buffer.from("changed"), { size: 7, sha256 }), /does not match/);
});

const OK = { channel: "stable", version: "1700000000", missing: [] };
const BROKEN = {
	channel: "beta",
	version: "1700000001",
	missing: [
		{ feature: "community", name: "tab `Community`" },
		{ feature: "achievements", name: "field `m_setSectionsMemo`", optional: true },
	],
};
const FAILED = { channel: "stable", error: "HTTP 503" };

test("only a missing required part is a problem", () =>
{
	assert.equal(hasProblem(OK), false);
	assert.equal(hasProblem(BROKEN), true);
	assert.equal(hasProblem({ ...BROKEN, missing: BROKEN.missing.slice(1) }), false);
	assert.equal(hasProblem(FAILED), false);
});

test("the report names the client, the feature and the missing part", () =>
{
	const report = createReport([OK, BROKEN, FAILED]);
	assert.match(report, /### stable, client 1700000000\n\nAll required parts were found\./);
	assert.match(report, /### beta, client 1700000001\n\nMissing parts by affected feature:\n\n- Community: tab `Community`\n/);
	assert.match(report, /Missing optional parts.*\n\n- Achievements of non-Steam games.*m_setSectionsMemo/);
	assert.match(report, /Could not be checked: HTTP 503/);
});

const RUN_URL = "https://example.com/run";

/** Runs `syncIssue` against a repository with the given open issues and returns the changes it makes. */
async function sync(results, issues = [])
{
	const changes = [];
	const outcome = await syncIssue(async (method, path, body) =>
	{
		if (method === "GET")
		{
			return issues;
		}
		changes.push({ method, path, body });
		return {};
	}, results, RUN_URL);
	return { outcome, changes };
}

test("opens one issue and then updates it", async () =>
{
	const created = await sync([OK, BROKEN], [{ number: 3, title: "Another issue" }]);
	assert.equal(created.outcome, "created");
	assert.deepEqual(created.changes.map(({ method, path }) => `${method} ${path}`), ["POST /issues"]);
	assert.equal(created.changes[0].body.title, TITLE);
	assert.match(created.changes[0].body.body, /Community: tab `Community`/);

	const updated = await sync([FAILED, BROKEN], [{ number: 7, title: TITLE }]);
	assert.equal(updated.outcome, "updated");
	assert.deepEqual(updated.changes.map(({ method, path }) => `${method} ${path}`), ["PATCH /issues/7"]);
});

test("closes the issue when all parts are found again", async () =>
{
	const { outcome, changes } = await sync([OK, { ...OK, channel: "beta" }], [{ number: 7, title: TITLE }]);
	assert.equal(outcome, "closed");
	assert.deepEqual(changes.map(({ method, path }) => `${method} ${path}`), ["POST /issues/7/comments", "PATCH /issues/7"]);
	assert.equal(changes[1].body.state, "closed");
});

test("changes nothing when there is no problem or a client could not be checked", async () =>
{
	assert.deepEqual(await sync([OK]), { outcome: "unchanged", changes: [] });
	assert.deepEqual(await sync([OK, FAILED], [{ number: 7, title: TITLE }]), { outcome: "unchanged", changes: [] });
});
