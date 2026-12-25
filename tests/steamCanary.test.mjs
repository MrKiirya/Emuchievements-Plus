import assert from "node:assert/strict";
import { test } from "node:test";
import { FEATURES, MARKERS } from "../scripts/steam-canary/markers.mjs";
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
	"query key `achievements`": "[`achievements`,e,...t]",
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
