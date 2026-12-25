/**
 * Parts of Steam's interface that the plugin relies on, as they appear in the minified bundle.
 *
 * Local names change with every build, so the patterns use only property names, strings and method names.
 * A word that also occurs elsewhere in the client is matched together with its surroundings.
 * Update this list when the plugin starts or stops using a part of Steam.
 */

export const FEATURES = {
	tabs: "Panels in the tabs of the game page",
	gameInfo: "Game Info",
	activity: "Activity",
	yourStuff: "Your Stuff",
	community: "Community",
	achievements: "Achievements of non-Steam games in Steam's interface",
	achievementList: "Achievement list and opening an achievement from a panel",
	library: "Library and running games",
	language: "Language of the panels",
};

/** Any quote: the bundler replaces plain quotes with backticks. */
const Q = "[\"'`]";
const NAME = "[\\w$]+";

function tab(feature, id)
{
	// The library home page also has a tab with the id WhatsNew
	return marker(feature, `tab \`${id}\``, `id:${Q}${id}${Q},title:${Q}#AppDetails_Tab_\\w+${Q},.{0,200}?content:`);
}

function method(feature, name)
{
	return marker(feature, `method \`${name}\``, `(?<![.\\w$])${name}\\([^()]*\\)\\{`);
}

function global(feature, name)
{
	return marker(feature, `global \`${name}\``, `window\\.${name}=`);
}

function text(feature, value)
{
	return marker(feature, `string \`${value}\``, `${Q}${value}${Q}`);
}

/** The key `["achievements", appid, key]`, written in place or made by a helper that adds the first part. */
function queryKey(key)
{
	const helper = `function (${NAME})\\(${NAME},\\.\\.\\.${NAME}\\)\\{return\\[${Q}achievements${Q},[^\\]]*\\]\\}`;
	return marker(
		"achievements",
		`query key \`achievements\`, \`${key}\``,
		`\\[${Q}achievements${Q},${NAME},${Q}${key}${Q}[,\\]]|${helper}[^]{0,20000}?(?<![.\\w$])\\1\\(${NAME},${Q}${key}${Q}[,)]`
	);
}

/** The interface has to call the method on the object that it keeps in the global, because the plugin patches it there. */
function globalMethod(feature, object, name)
{
	return marker(feature, `call of \`${object}.${name}\``, `window\\.${object}=(${NAME})[;,][^]*?(?<![.\\w$])\\1\\.${name}\\([^()]`);
}

function marker(feature, name, pattern)
{
	return { feature, name, pattern: new RegExp(pattern) };
}

/** The plugin has another way to do the same, so a missing marker is only listed in the report. */
function optional(entry)
{
	return { ...entry, optional: true };
}

export const MARKERS = [
	marker("tabs", "route of the game page with `renderFunc`", `path:[\\w$.]+\\.Library\\.App\\.Root\\(\\),.{0,80}?renderFunc:`),
	marker("tabs", "tabs host with `fnOnCancelFromTabHeader`", `${NAME},\\{[^{}]*\\bfnOnCancelFromTabHeader:${NAME}[^{}]*\\}\\)`),
	marker("tabs", "tab control with `tabs`", `,\\{[^{}]*\\btabs:${NAME}[,}]`),
	marker("tabs", "type of a non-Steam game", "\\b1073741824\\b"),

	tab("activity", "WhatsNew"),
	tab("yourStuff", "YourStuff"),
	tab("community", "Community"),
	tab("gameInfo", "GameInfo"),

	marker("yourStuff", "section `achievements` in `setSections`", `\\bsetSections\\.has\\(${Q}achievements${Q}\\)`),

	text("gameInfo", "#AppDetails_Shortcut_Explanation"),
	marker("gameInfo", "translation `AppDetails_Shortcut_Explanation`", "\\bas AppDetails_Shortcut_Explanation\\b"),

	method("achievements", "GetSections"),
	marker("achievements", "result of `GetSections` passed as `setSections`", `(${NAME})=this\\.GetSections\\([^()]*\\)(?=.{0,2000}?\\bparentComponent:this\\b).{0,2000}?\\bsetSections:\\1[,}]`),
	optional(marker("achievements", "field `m_setSectionsMemo`", "\\bm_setSectionsMemo\\b")),
	queryKey("schema_v2"),
	queryKey("globalpercentages"),
	queryKey("user_achievements"),
	queryKey("local_user_achievements"),
	method("achievements", "setQueryData"),
	method("achievements", "getQueryCache"),
	method("achievements", "invalidateQueries"),
	method("achievements", "BHasStoreCategory"),
	marker("achievements", "call of `BHasStoreCategory` for achievements", `\\b${NAME}\\.BHasStoreCategory\\(22\\)`),
	globalMethod("achievements", "urlStore", "BuildCachedAchievementIconURL"),
	globalMethod("achievements", "RemotePlayStore_SteamUI", "BIsStreamingRemotePlayTogetherGame"),
	global("achievements", "appAchievementProgressCache"),
	marker("achievements", "field `m_achievementProgress`", "\\bm_achievementProgress\\b"),
	marker("achievements", "field `mapCache`", "\\bmapCache\\b"),
	method("achievements", "RequestCacheUpdate"),
	method("achievements", "SaveCacheFile"),
	optional(marker("achievements", "field `m_mapMyAchievements`", "\\bm_mapMyAchievements\\b")),
	optional(marker("achievements", "field `m_mapGlobalAchievements`", "\\bm_mapGlobalAchievements\\b")),
	optional(method("achievements", "LoadMyAchievements")),
	optional(global("achievements", "appDetailsCache")),
	optional(method("achievements", "SetCachedDataForApp")),

	marker("achievementList", "route `achievements/my/individual`", "/achievements/my/individual\\b"),
	marker("achievementList", "attribute `data-index` of the rows", `${Q}data-index${Q}`),
	marker("achievementList", "field `m_history`", "\\bm_history\\b"),
	marker("achievementList", "field `GamepadUIMainWindowInstance`", "\\bGamepadUIMainWindowInstance\\b"),
	text("achievementList", "vgp_onbuttondown"),
	text("achievementList", "vgp_ondirection"),

	global("library", "appStore"),
	method("library", "GetAppOverviewByAppID"),
	global("library", "appDetailsStore"),
	method("library", "GetAppData"),
	method("library", "GetAppDetails"),
	method("library", "GetAchievements"),
	method("library", "RegisterForAppData"),
	global("library", "collectionStore"),
	marker("library", "collection `deckDesktopApps`", "\\bdeckDesktopApps\\b"),
	marker("library", "event `RegisterForAppLifetimeNotifications`", "\\bGameSessions\\.RegisterForAppLifetimeNotifications\\b"),

	marker("language", "global `LocalizationManager`", "\\bwindow\\.LocalizationManager\\b"),
	method("language", "LocalizeString"),
	marker("language", "field `m_rgLocalesToUse`", "\\bm_rgLocalesToUse\\b"),
];
