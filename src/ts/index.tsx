import React from "react";
import
{
	afterPatch,
	beforePatch,
	callOriginal,
	findModuleExport,
	modules,
	Patch,
	replacePatch,
	Router,
	staticClasses
} from "@decky/ui";
import { call, definePlugin, routerHook } from "@decky/api";
import { FaClipboardCheck } from "react-icons/fa";
import { SettingsComponent } from "./components/settingsComponent";
import { EmuchievementsComponent } from "./components/emuchievementsComponent";
import { EmuchievementsState, EmuchievementsStateContextProvider } from "./hooks/achievementsContext";
import Logger from "./logger";
import
{
	AppDetailsStore, AppStore,
	CollectionStore,
	SteamAppAchievement,
	SteamAppOverview
} from "./SteamTypes";
import { EventBus, MountManager } from "./System";
import { patchAppPage } from "./RoutePatches";
import { createGamePageTabsWrapper } from "./GamePageTabs";
import { getTranslateFunc } from "./useTranslations";
import { GameListComponent } from "./components/gameListComponent";
import { GameDetailsLoader } from "./GameDetailsLoader";
import { GameRecordsLoader } from "./GameRecordsLoader";
import { GameCommentsLoader } from "./GameCommentsLoader";
import { GamePlayersLoader } from "./GamePlayersLoader";
import { createGameDataSource } from "./deckyGameDataSource";
import { ActivityPanel } from "./components/activityPanel";
import { CommunityPanel } from "./components/communityPanel";
import { GameInfoPanel } from "./components/gameInfoPanel";
import { YourStuffPanel } from "./components/yourStuffPanel";
import { FetchedAchievements, StoreCategory } from "./AchievementsManager";
import { retroGameToSteamQueryData } from "./Mappers";
declare global
{
	// @ts-ignore
	let SteamClient: SteamClient;
	let appStore: AppStore;
	// @ts-ignore
	let appDetailsStore: AppDetailsStore;

	let appDetailsCache: any;
	// let appDetailsCache: {
	// 	SetCachedDataForApp(appid: number, field: string, number: number, data: any): void;
	// };

	let appAchievementProgressCache: {
		m_achievementProgress: {
			nVersion: number,
			mapCache: Map<number, {
				all_unlocked: boolean,
				appid: number,
				cache_time: number,
				percentage: number,
				total: number,
				unlocked: number;
			}>;
		};
		RequestCacheUpdate(): Promise<void>;
		LoadCacheFile(): Promise<void>;
		SaveCacheFile(): Promise<void>;
	};

	let collectionStore: CollectionStore;
}

function safeFindModuleExport(filter: (moduleExport: any) => boolean)
{
	try
	{
		return findModuleExport(filter);
	} catch (_)
	{
		return undefined;
	}
}

const AppDetailsSections = safeFindModuleExport((m) =>
	typeof m === 'function' &&
	typeof m.prototype?.GetSections === 'function' &&
	m.toString().includes("m_setSectionsMemo")
) ?? safeFindModuleExport((m) =>
	typeof m === 'function' &&
	typeof m.prototype?.GetSections === 'function'
);

const Achievements = safeFindModuleExport((m) =>
	Boolean(m && typeof m === 'object' && m.m_mapMyAchievements)
);

interface QueryClientLike
{
	setQueryData(queryKey: unknown[], data: unknown, options?: { updatedAt?: number; }): unknown;
	getQueryCache(): {
		subscribe(callback: (event: any) => void): () => void;
		getAll?(): any[];
	};
	invalidateQueries(filters?: unknown): Promise<void>;
	cancelQueries?(filters?: unknown): Promise<void>;
}

function findQueryClients(): QueryClientLike[]
{
	const clients: QueryClientLike[] = [];
	const seen = new Set<unknown>();
	for (const m of modules.values())
	{
		for (const mod of [m?.default, m])
		{
			if (!mod || typeof mod !== "object" || mod === window) continue;
			for (const prop in mod)
			{
				try
				{
					const val = mod[prop];
					if (
						val &&
						typeof val === "object" &&
						!seen.has(val) &&
						typeof val.setQueryData === "function" &&
						typeof val.getQueryCache === "function" &&
						typeof val.invalidateQueries === "function"
					)
					{
						seen.add(val);
						clients.push(val as QueryClientLike);
					}
				} catch (_) {}
			}
		}
	}
	return clients;
}

const flog = (level: "info" | "warn" | "error", message: string) =>
	call<[string, string], void>("log_frontend", level, message).catch(() => {});

const QUERY_CACHE_FRESH_OFFSET_MS = 30 * 24 * 60 * 60 * 1000;

interface Hook
{
	unregister(): void;
}

export default definePlugin(function ()
{
	const t = getTranslateFunc();
	const logger = new Logger("Index");
	const state = new EmuchievementsState();
	let lifetimeHook: Hook;

	const eventBus = new EventBus();
	const mountManager = new MountManager(eventBus, logger);

	let queryClients: QueryClientLike[] = [];
	const knownQueryClients = new Set<QueryClientLike>();
	const subscribedQueryClients = new Map<QueryClientLike, () => void>();
	const syncingQueryApps = new Set<number>();
	const pendingQuerySyncApps = new Set<number>();
	const runningAppDetailsHandles = new Map<number, Hook>();
	const sectionsMemo = new WeakMap<object, { source: Set<string>; result: Set<string>; gamePage: boolean; }>();
	const patchedAppDetailsSectionsProtos = new Set<object>();
	const lazyAppDetailsSectionsPatches: Patch[] = [];
	const patchedAppOverviewProtos = new Set<object>();
	const lazyAppOverviewPatches: Patch[] = [];
	const loggedDiagKeys = new Set<string>();
	let lastDebugLogging = false;
	let lastKnownSteamId = "";

	function isDebugLoggingEnabled(): boolean
	{
		return Boolean(state.settings.general?.debug_logging);
	}

	function dlog(message: string): void
	{
		if (isDebugLoggingEnabled())
		{
			flog("info", `[diag] ${message}`);
		}
	}

	function dlogOnce(key: string, message: string): void
	{
		if (!isDebugLoggingEnabled() || loggedDiagKeys.has(key))
		{
			return;
		}
		if (loggedDiagKeys.size >= 250)
		{
			loggedDiagKeys.clear();
		}
		loggedDiagKeys.add(key);
		flog("info", `[diag] ${message}`);
	}

	function logDiagnosticSnapshot(reason: string): void
	{
		if (!isDebugLoggingEnabled())
		{
			return;
		}
		try
		{
			const clientSummaries = queryClients.map((c, idx) =>
			{
				let count: number | string = "?";
				try
				{
					const all = c.getQueryCache()?.getAll?.();
					if (Array.isArray(all))
					{
						count = all.length;
					}
				} catch (_) {}
				return `#${idx}:${count}q`;
			});
			const gamesCount = state.managers.achievementManager.getGamesWithAchievements().length;
			const ramCount = state.managers.achievementManager.getLoadedAppIds().length;
			flog(
				"info",
				`[diag] Snapshot (${reason}): game_page=${Boolean(state.settings.general?.game_page)}, store_category=${Boolean(state.settings.general?.store_category)}, queryClients=[${clientSummaries.join(",")}], steamId=${Boolean(getCurrentSteamId())}, sectionsPatched=${patchedAppDetailsSectionsProtos.size}, overviewPatched=${patchedAppOverviewProtos.size}, games=${gamesCount}, ram=${ramCount}`
			);
		} catch (e: any)
		{
			flog("warn", `[diag] Snapshot failed: ${e?.message ?? String(e)}`);
		}
	}

	function patchSectionsSet(cacheKey: object | undefined, source: Set<string>, overview: SteamAppOverview | undefined): Set<string>
	{
		if (overview?.app_type !== 1073741824 || !(source instanceof Set))
		{
			return source;
		}
		const wantAchievements = Boolean(state.settings.general?.game_page);
		const hadAchievements = source.has("achievements");
		if (hadAchievements === wantAchievements)
		{
			dlogOnce(
				`sec:${overview.appid}:${wantAchievements}:${hadAchievements}:${hadAchievements}`,
				`patchSectionsSet app=${overview.appid} ("${overview.display_name}") unchanged game_page=${wantAchievements} ready=${state.managers.achievementManager.isReady(overview.appid)} inRam=${Boolean(state.managers.achievementManager.getCachedAchievements(overview.appid))} hasAch=${hadAchievements} sections=[${Array.from(source).join(",")}]`
			);
			return source;
		}
		const memo = cacheKey && typeof cacheKey === "object" ? sectionsMemo.get(cacheKey) : undefined;
		if (memo && memo.source === source && memo.gamePage === wantAchievements)
		{
			return memo.result;
		}
		const next = new Set(source);
		if (wantAchievements)
		{
			next.add("achievements");
		} else
		{
			next.delete("achievements");
		}
		if (cacheKey && typeof cacheKey === "object")
		{
			sectionsMemo.set(cacheKey, { source, result: next, gamePage: wantAchievements });
		}
		dlogOnce(
			`sec:${overview.appid}:${wantAchievements}:${hadAchievements}:${next.has("achievements")}`,
			`patchSectionsSet app=${overview.appid} ("${overview.display_name}") game_page=${wantAchievements} ready=${state.managers.achievementManager.isReady(overview.appid)} inRam=${Boolean(state.managers.achievementManager.getCachedAchievements(overview.appid))} hadAch=${hadAchievements}->${next.has("achievements")} sections=[${Array.from(next).join(",")}]`
		);
		return next;
	}

	function ensureAppDetailsSectionsPatched(proto: any, sourceLabel: string): Patch | undefined
	{
		if (!proto || typeof proto !== "object" || typeof proto.GetSections !== "function" || patchedAppDetailsSectionsProtos.has(proto))
		{
			return undefined;
		}
		patchedAppDetailsSectionsProtos.add(proto);
		const patch = afterPatch(proto, "GetSections", function(this: any, args: any[], ret: Set<string>)
		{
			const arg0 = args?.[0];
			const overview: SteamAppOverview | undefined =
				(arg0 && typeof arg0 === "object" && "app_type" in arg0 ? arg0 : undefined) ?? this?.props?.overview;
			return patchSectionsSet(this && typeof this === "object" ? this : overview, ret, overview);
		});
		if (sourceLabel !== "module")
		{
			lazyAppDetailsSectionsPatches.push(patch);
			flog("info", `Lazily patched AppDetailsSections.prototype.GetSections (${sourceLabel})`);
		}
		return patch;
	}

	function ensureAppOverviewPatched(proto: any, sourceLabel: string): Patch | undefined
	{
		if (!proto || typeof proto !== "object" || typeof proto.BHasStoreCategory !== "function" || patchedAppOverviewProtos.has(proto))
		{
			return undefined;
		}
		patchedAppOverviewProtos.add(proto);
		const patch = replacePatch(
			proto,
			"BHasStoreCategory",
			function (args)
			{
				// @ts-ignore
				if ((this as SteamAppOverview).app_type == 1073741824)
				{
					// @ts-ignore
					if (state.settings.general?.store_category && state.managers.achievementManager.isReady((this as SteamAppOverview).appid) && args[0] === StoreCategory.Achievements)
					{
						return true;
					}
				}
				return callOriginal;
			}
		);
		if (sourceLabel !== "module")
		{
			lazyAppOverviewPatches.push(patch);
			flog("info", `Lazily patched AppOverview.prototype.BHasStoreCategory (${sourceLabel})`);
		}
		return patch;
	}

	function subscribeToQueryClient(client: QueryClientLike): void
	{
		if (subscribedQueryClients.has(client))
		{
			return;
		}
		try
		{
			const unsub = client.getQueryCache().subscribe((event: any) =>
			{
				const key = event?.query?.queryKey;
				if (!Array.isArray(key) || key[0] !== "achievements" || typeof key[1] !== "number")
				{
					return;
				}
				const appid: number = key[1];
				const subKey = key[2];
				if (syncingQueryApps.has(appid))
				{
					return;
				}
				if (appStore?.GetAppOverviewByAppID?.(appid)?.app_type !== 1073741824)
				{
					return;
				}
				if (
					subKey !== "schema_v2" &&
					subKey !== "schema" &&
					subKey !== "globalpercentages" &&
					subKey !== "user_achievements" &&
					subKey !== "local_user_achievements"
				)
				{
					// Steam computes "summary" and "by_status" locally as derived queries from the above keys
					if (subKey !== "summary" && subKey !== "by_status")
					{
						dlogOnce(
							`unknown-subkey:${String(subKey)}`,
							`Unknown achievements QueryCache subKey="${String(subKey)}" for non-Steam app=${appid}, key=${JSON.stringify(key)}`
						);
					}
					return;
				}

				const isUserSubKey = subKey === "user_achievements" || subKey === "local_user_achievements";
				const querySteamId = isUserSubKey && typeof key[3] === "string" && key[3] !== "" && key[3] !== "0"
					? key[3]
					: undefined;
				if (isUserSubKey && !querySteamId)
				{
					dlogOnce(
						`missing-steamid:${appid}:${subKey}`,
						`QueryCache ${subKey} for non-Steam app=${appid} had empty/zero steamId in key=${JSON.stringify(key)}`
					);
					return;
				}
				if (querySteamId)
				{
					lastKnownSteamId = querySteamId;
				}

				const queryState = event?.query?.state;
				const qData = queryState?.data;
				const needsData =
					subKey === "local_user_achievements"
						? (queryState?.status === "error" || (qData === undefined && queryState?.status === "pending"))
						: (
							queryState?.status === "error" ||
							qData == null ||
							((subKey === "schema_v2" || subKey === "schema") && !(qData?.groups?.length > 0)) ||
							(subKey === "globalpercentages" && (!qData?.percentages || Object.keys(qData.percentages).length === 0)) ||
							(subKey === "user_achievements" && !qData?.groups?.[0]?.is_achievable)
						);

				if (event?.type === "added" || event?.type === "updated")
				{
					dlogOnce(
						`q:${appid}:${subKey}:${event.type}:${queryState?.status}:${needsData}`,
						`QueryCache event=${event.type} app=${appid} subKey=${subKey} status=${queryState?.status} hasData=${qData != null} needsData=${needsData} hasRam=${Boolean(state.managers.achievementManager.getCachedAchievements(appid))}`
					);
				}

				if (!needsData || pendingQuerySyncApps.has(appid))
				{
					return;
				}

				pendingQuerySyncApps.add(appid);
				queueMicrotask(() =>
				{
					pendingQuerySyncApps.delete(appid);
					const cached = state.managers.achievementManager.getCachedAchievements(appid);
					if (cached)
					{
						syncAchievementsToSteam(appid, cached, querySteamId);
					} else
					{
						state.managers.achievementManager.fetchAchievements(appid);
					}
				});
			});
			subscribedQueryClients.set(client, unsub);
		} catch (e)
		{
			logger.error("Failed subscribing to Steam QueryCache", e);
		}
	}

	function registerQueryClient(client: QueryClientLike, source: string, triggerAppId?: number): boolean
	{
		if (
			!client ||
			typeof client !== "object" ||
			typeof client.setQueryData !== "function" ||
			typeof client.getQueryCache !== "function"
		)
		{
			return false;
		}
		const isNew = !knownQueryClients.has(client);
		if (isNew)
		{
			knownQueryClients.add(client);
			queryClients.push(client);
			if (source !== "module")
			{
				flog("info", `Discovered live QueryClient (${source}); total=${queryClients.length}`);
			}
		} else if (source !== "module")
		{
			let qCount: number | string = "?";
			try
			{
				const all = client.getQueryCache()?.getAll?.();
				if (Array.isArray(all)) qCount = all.length;
			} catch (_) {}
			dlogOnce(
				`qc-match:${source}`,
				`AppDetails QueryClient (${source}) matches already-known client (queries=${qCount})`
			);
		}

		subscribeToQueryClient(client);

		if (isNew && source !== "module")
		{
			for (const loadedAppId of state.managers.achievementManager.getLoadedAppIds())
			{
				syncAchievementsToSteam(loadedAppId);
			}
			if (triggerAppId && appStore?.GetAppOverviewByAppID?.(triggerAppId)?.app_type === 1073741824)
			{
				const cached = state.managers.achievementManager.getCachedAchievements(triggerAppId);
				if (cached)
				{
					syncAchievementsToSteam(triggerAppId, cached);
				} else if (state.managers.achievementManager.isReady(triggerAppId))
				{
					state.managers.achievementManager.fetchAchievements(triggerAppId);
				}
			}
		}
		return isNew;
	}

	function getQueryClients(): QueryClientLike[]
	{
		if (queryClients.length === 0)
		{
			for (const client of findQueryClients())
			{
				registerQueryClient(client, "module");
			}
		}
		return queryClients;
	}

	function getCurrentSteamId(appid?: number): string
	{
		const candidates = [
			() => Achievements?.m_CMInterface?.steamid?.ConvertTo64BitString?.(),
			() => (appDetailsStore as any)?.CMInterface?.()?.steamid?.ConvertTo64BitString?.(),
			() => (window as any)?.App?.m_CurrentUser?.strSteamID,
			() => (appid ? appDetailsStore?.GetAppDetails?.(appid)?.strOwnerSteamID : undefined),
		];
		for (const get of candidates)
		{
			try
			{
				const value = get();
				if (typeof value === "string" && value.length > 0 && value !== "0")
				{
					lastKnownSteamId = value;
					return value;
				}
			} catch (_) {}
		}
		return lastKnownSteamId;
	}

	function syncAchievementsToSteam(appid: number, fetched?: FetchedAchievements, overrideSteamId?: string)
	{
		const data = fetched ?? state.managers.achievementManager.getCachedAchievements(appid);
		if (!data?.retro || !data.user?.data || !data.global?.data)
		{
			return;
		}

		if (overrideSteamId && overrideSteamId !== "0")
		{
			lastKnownSteamId = overrideSteamId;
		}

		// 1. Sync to Steam's React Query cache (drives Game Mode "Your Stuff", PlayBar, and new Achievements page)
		const steamId = overrideSteamId && overrideSteamId !== "0" ? overrideSteamId : getCurrentSteamId(appid);
		const clients = getQueryClients();
		if (clients.length > 0)
		{
			const bundle = retroGameToSteamQueryData(
				appid,
				steamId || "0",
				data.retro.game
			);
			const updatedAt = Date.now() + QUERY_CACHE_FRESH_OFFSET_MS;

			syncingQueryApps.add(appid);
			try
			{
				for (const client of clients)
				{
					try
					{
						client.setQueryData(["achievements", appid, "schema_v2"], bundle.schema, { updatedAt });
						client.setQueryData(["achievements", appid, "schema"], bundle.schema, { updatedAt });
						client.setQueryData(["achievements", appid, "globalpercentages"], bundle.globalPercentages, { updatedAt });
						if (steamId)
						{
							client.setQueryData(["achievements", appid, "user_achievements", steamId], bundle.userAchievements, { updatedAt });
							client.setQueryData(["achievements", appid, "local_user_achievements", steamId], null, { updatedAt });
						}
					} catch (e: any)
					{
						logger.error("Failed updating Steam QueryClient achievements cache", e);
						dlog(`setQueryData error for app=${appid}: ${e?.message ?? String(e)}`);
					}
				}
				dlogOnce(
					`sync:${appid}:${clients.length}:${steamId ? 1 : 0}:${bundle.schema.groups[0]?.achievements.length ?? 0}`,
					`syncAchievementsToSteam app=${appid} clients=${clients.length} steamId=${steamId ? "set" : "empty"} achCount=${bundle.schema.groups[0]?.achievements.length ?? 0} appDetails=${Boolean(appDetailsStore?.GetAppData?.(appid)?.details?.achievements)}`
				);
			} finally
			{
				syncingQueryApps.delete(appid);
			}
		}

		// 2. Sync to legacy MobX Achievements store
		if (Achievements?.m_mapMyAchievements && Achievements?.m_mapGlobalAchievements)
		{
			try
			{
				Achievements.m_mapMyAchievements.set(appid, data.user);
				Achievements.m_mapGlobalAchievements.set(appid, data.global);
			} catch (e)
			{
				logger.error("Failed updating legacy Achievements store", e);
			}
		}

		// 3. Sync to legacy appDetailsStore
		setAchievements(appid, data);
	}

	state.managers.achievementManager.onAchievementsUpdated = (appId: number, fetched: FetchedAchievements) =>
	{
		syncAchievementsToSteam(appId, fetched);
	};

	logger.debug(Achievements);

	mountManager.addPageMount("/emuchievements-plus/settings", () =>
		<EmuchievementsStateContextProvider emuchievementsState={state}>
			<SettingsComponent />
		</EmuchievementsStateContextProvider>
	);

	mountManager.addPageMount("/emuchievements-plus/achievements", () =>
		<EmuchievementsStateContextProvider emuchievementsState={state}>
			<GameListComponent />
		</EmuchievementsStateContextProvider>
	);

	let debugStateListener: (() => void) | undefined;

	mountManager.addMount({
		mount: function (): void
		{
			for (const client of findQueryClients())
			{
				registerQueryClient(client, "module");
			}
			const clients = getQueryClients();
			const hasUrlStore = typeof (window as any)?.urlStore?.BuildCachedAchievementIconURL === "function";
			const hasRemotePlayStore = typeof (window as any)?.RemotePlayStore_SteamUI?.BIsStreamingRemotePlayTogetherGame === "function";
			flog(
				"info",
				`Mounted Steam hooks: queryClients=${clients.length}, AppDetailsSections=${!!AppDetailsSections}, Achievements=${!!Achievements}, urlStore=${hasUrlStore}, remotePlayStore=${hasRemotePlayStore}, steamId=${!!getCurrentSteamId()}`
			);

			const onStateUpdate = () =>
			{
				const enabled = isDebugLoggingEnabled();
				if (enabled && !lastDebugLogging)
				{
					loggedDiagKeys.clear();
					lastDebugLogging = true;
					logDiagnosticSnapshot("enabled");
				} else if (!enabled && lastDebugLogging)
				{
					lastDebugLogging = false;
					loggedDiagKeys.clear();
				}
			};
			state.eventBus.addEventListener("update", onStateUpdate);
			debugStateListener = () => state.eventBus.removeEventListener("update", onStateUpdate);
			onStateUpdate();
		},
		unMount: function (): void
		{
			debugStateListener?.();
			debugStateListener = undefined;
			lastDebugLogging = false;
			loggedDiagKeys.clear();
			for (const unsub of subscribedQueryClients.values())
			{
				try { unsub(); } catch (_) {}
			}
			subscribedQueryClients.clear();
			knownQueryClients.clear();
			queryClients = [];
		}
	});

	mountManager.addPatchMount({
		patch(): Patch
		{
			if (!Achievements?.__proto__)
			{
				return { unpatch() {} } as Patch;
			}
			return replacePatch(
				Achievements.__proto__,
				"LoadMyAchievements",
				args =>
				{
					const appid = args[0];
					if (appStore?.GetAppOverviewByAppID?.(appid)?.app_type === 1073741824)
					{
						const data = state.managers.achievementManager.fetchAchievements(appid);
						if (!data.user.loading && data.user.data)
						{
							Achievements.m_mapGlobalAchievements.set(appid, data.global);
							Achievements.m_mapMyAchievements.set(appid, data.user);
						}
						return;
					}
					return callOriginal;
				}
			);
		}
	});

	mountManager.addPatchMount({
		patch(): Patch
		{
			const sampleApp = appStore?.allApps?.[0];
			const proto = sampleApp ? Object.getPrototypeOf(sampleApp) : undefined;
			return ensureAppOverviewPatched(proto, "module") ?? ({ unpatch() {} } as Patch);
		}
	});

	function buildSteamAppAchievements(achievements: FetchedAchievements)
	{
		if (!achievements.user?.data)
		{
			return undefined;
		}
		const nAchieved = Object.keys(achievements.user.data.achieved).length;
		const nTotal = nAchieved + Object.keys(achievements.user.data.unachieved).length;
		if (nTotal === 0)
		{
			return undefined;
		}
		const vecHighlight: SteamAppAchievement[] = Object.values(achievements.user.data.achieved);
		const vecUnachieved: SteamAppAchievement[] = Object.values(achievements.user.data.unachieved);
		return {
			nAchieved,
			nTotal,
			vecAchievedHidden: [],
			vecHighlight,
			vecUnachieved
		};
	}

	function setAchievements(appid: number, fetched?: FetchedAchievements)
	{
		let appData = appDetailsStore?.GetAppData?.(appid);
		if (appData?.details?.achievements && !appData.bLoadingAchievments && (fetched || appData.details.achievements.nTotal === 0))
		{
			appData.bLoadingAchievments = true;
			try
			{
				const achievements = fetched ?? state.managers.achievementManager.fetchAchievements(appid);
				const steamAchievements = buildSteamAppAchievements(achievements);
				if (steamAchievements)
				{
					const existing = appData.details.achievements;
					if (
						existing.nTotal === steamAchievements.nTotal &&
						existing.nAchieved === steamAchievements.nAchieved &&
						(existing.vecHighlight?.length ?? 0) === steamAchievements.vecHighlight.length &&
						(existing.vecUnachieved?.length ?? 0) === steamAchievements.vecUnachieved.length &&
						existing.vecHighlight?.[0]?.strName === steamAchievements.vecHighlight[0]?.strName &&
						existing.vecUnachieved?.[0]?.strName === steamAchievements.vecUnachieved[0]?.strName
					)
					{
						return;
					}
					appData.details.achievements = steamAchievements;
					logger.debug("achievementsCachedData", steamAchievements);
					dlogOnce(
						`setAch:${appid}:${steamAchievements.nAchieved}/${steamAchievements.nTotal}`,
						`setAchievements populated app=${appid} (${steamAchievements.nAchieved}/${steamAchievements.nTotal})`
					);
					try { appDetailsCache?.SetCachedDataForApp?.(appid, "achievements", 2, steamAchievements); } catch (_) {}
				}
			} finally
			{
				appData.bLoadingAchievments = false;
			}
		}
	}

	function untrackRunningAppDetails(appid: number)
	{
		const existing = runningAppDetailsHandles.get(appid);
		if (existing)
		{
			runningAppDetailsHandles.delete(appid);
			try { existing.unregister(); } catch (_) {}
		}
	}

	function trackRunningAppDetails(appid: number)
	{
		if (!appid || typeof appDetailsStore?.RegisterForAppData !== "function")
		{
			return;
		}
		untrackRunningAppDetails(appid);
		try
		{
			// Holding a RegisterForAppData subscription while a non-Steam game runs keeps
			// appData.details warm and invokes our listener synchronously inside Steam's own
			// AppDetailsChanged @action.bound transaction before MobX notifies overlay UI hooks
			// (it()/kt() in sp.js), without patching read-only AppDetailsChanged or GetAppDetails.
			const handle = appDetailsStore.RegisterForAppData(appid, (details) =>
			{
				if (details?.achievements && details.achievements.nTotal === 0)
				{
					const cached = state.managers.achievementManager.getCachedAchievements(appid);
					if (cached)
					{
						setAchievements(appid, cached);
					}
				}
			});
			runningAppDetailsHandles.set(appid, handle);
		} catch (e)
		{
			logger.error("Failed registering running app details hook", e);
		}
	}

	mountManager.addPatchMount({
		patch(): Patch
		{
			return beforePatch(
				appDetailsStore,
				"GetAchievements",
				args =>
				{
					setAchievements(args[0]);
				}
			);
		}
	});

	mountManager.addPatchMount({
		patch(): Patch
		{
			const urlStore = (window as any)?.urlStore;
			if (typeof urlStore?.BuildCachedAchievementIconURL !== "function")
			{
				return { unpatch() {} } as Patch;
			}
			return replacePatch(
				urlStore,
				"BuildCachedAchievementIconURL",
				args =>
				{
					const icon = args?.[1];
					if (typeof icon === "string" && /^https?:\/\//i.test(icon))
					{
						return icon;
					}
					return callOriginal;
				}
			);
		}
	});

	mountManager.addPatchMount({
		patch(): Patch
		{
			const remotePlayStore = (window as any)?.RemotePlayStore_SteamUI;
			if (typeof remotePlayStore?.BIsStreamingRemotePlayTogetherGame !== "function")
			{
				return { unpatch() {} } as Patch;
			}
			return beforePatch(
				remotePlayStore,
				"BIsStreamingRemotePlayTogetherGame",
				args =>
				{
					const runningAppId = typeof args?.[0] === "number" && args[0] > 0
						? args[0]
						: ((Router.MainRunningApp as SteamAppOverview | undefined)?.appid ?? 0);
					if (runningAppId && state.managers.achievementManager.isReady(runningAppId))
					{
						setAchievements(runningAppId);
					}
				}
			);
		}
	});

	mountManager.addPatchMount({
		patch(): Patch
		{
			if (typeof (Router as any)?.BIsStreamingRemotePlayTogetherGame !== "function")
			{
				return { unpatch() {} } as Patch;
			}
			return beforePatch(
				Router,
				"BIsStreamingRemotePlayTogetherGame",
				_ =>
				{
					const runningAppId = (Router.MainRunningApp as SteamAppOverview | undefined)?.appid ?? 0;
					if (runningAppId && state.managers.achievementManager.isReady(runningAppId))
					{
						setAchievements(runningAppId);
					}
				}
			);
		}
	});

	mountManager.addPatchMount({
		patch(): Patch
		{
			return ensureAppDetailsSectionsPatched(AppDetailsSections?.prototype, "module") ?? ({ unpatch() {} } as Patch);
		}
	});

	const gameRecordsLoader = new GameRecordsLoader(createGameDataSource(state.settings, "records"));

	mountManager.addMount({
		mount: function (): void
		{
			const runningApp = Router?.MainRunningApp as SteamAppOverview | undefined;
			if (runningApp?.appid && runningApp.app_type === 1073741824)
			{
				trackRunningAppDetails(runningApp.appid);
			}

			lifetimeHook = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((update: {
				unAppID: number;
				nInstanceID: number;
				bRunning: boolean;
			}) =>
			{
				logger.debug("lifetime", update);
				if ((appStore.GetAppOverviewByAppID(update.unAppID) as SteamAppOverview | undefined)?.app_type == 1073741824)
				{
					if (update.bRunning)
					{
						trackRunningAppDetails(update.unAppID);
						const cached = state.managers.achievementManager.getCachedAchievements(update.unAppID);
						if (cached)
						{
							syncAchievementsToSteam(update.unAppID, cached);
						} else
						{
							state.managers.achievementManager.fetchAchievements(update.unAppID);
						}
					} else
					{
						untrackRunningAppDetails(update.unAppID);
						const gameId = state.managers.achievementManager.getCachedAchievements(update.unAppID)?.retro?.game?.id;
						if (gameId)
						{
							// The refresh below replaces the cached game, which makes an open Activity tab load records again
							gameRecordsLoader.expire(gameId);
						}
						void state.managers.achievementManager.refreshSingleApp(update.unAppID);
					}
				}
			});
		},
		unMount: function (): void
		{
			lifetimeHook?.unregister();
			for (const appid of Array.from(runningAppDetailsHandles.keys()))
			{
				untrackRunningAppDetails(appid);
			}
		}
	});

	const gameDetailsLoader = new GameDetailsLoader(createGameDataSource(state.settings, "details"));
	const communityLoaders = {
		comments: new GameCommentsLoader(createGameDataSource(state.settings, "comments")),
		players: new GamePlayersLoader(createGameDataSource(state.settings, "players")),
	};
	const wrapDetailsView = createGamePageTabsWrapper({
		// Steam's id of the Activity tab
		WhatsNew: (overview, steamContent) => <>
			<ActivityPanel
				key={overview.appid}
				appId={overview.appid}
				state={state}
				loader={gameRecordsLoader}
				onError={(error: any) => flog("error", `Activity panel failed for app=${overview.appid}: ${error?.message ?? String(error)}`)}
			/>
			{steamContent}
		</>,
		YourStuff: (overview, steamContent) => <YourStuffPanel
			key={overview.appid}
			appId={overview.appid}
			state={state}
			loader={gameDetailsLoader}
			steamContent={steamContent}
			onError={(error: any) => flog("error", `Your Stuff panel failed for app=${overview.appid}: ${error?.message ?? String(error)}`)}
		/>,
		// Steam leaves this tab empty for non-Steam games
		Community: (overview, steamContent) => <>
			<CommunityPanel
				key={overview.appid}
				appId={overview.appid}
				state={state}
				loaders={communityLoaders}
				onError={(error: any) => flog("error", `Community panel failed for app=${overview.appid}: ${error?.message ?? String(error)}`)}
			/>
			{steamContent}
		</>,
		GameInfo: (overview, steamContent) => <>
			<GameInfoPanel
				key={overview.appid}
				appId={overview.appid}
				state={state}
				loader={gameDetailsLoader}
				onError={(error: any) => flog("error", `Game Info panel failed for app=${overview.appid}: ${error?.message ?? String(error)}`)}
			/>
			{steamContent}
		</>
	}, (error: any) => flog("error", `Game page tabs could not be extended: ${error?.message ?? String(error)}`));

	mountManager.addMount(patchAppPage({
		patchSectionsSet,
		wrapDetailsView,
		onAppDetailsSectionsDiscovered: (proto) => ensureAppDetailsSectionsPatched(proto, "route"),
		onAppOverviewDiscovered: (proto) => ensureAppOverviewPatched(proto, "route"),
		onQueryClientsProbed: (discovered, appid) =>
		{
			for (const modClient of findQueryClients())
			{
				registerQueryClient(modClient, "lazy-module", appid);
			}
			if (discovered.length === 0)
			{
				dlogOnce("qc-react-none", "AppDetails React tree probe found 0 QueryClients");
			}
			for (const entry of discovered)
			{
				registerQueryClient(entry.client as QueryClientLike, entry.source, appid);
			}
		},
		onAppDetailsViewWrapped: () => flog("info", "Wrapped GamepadUI AppDetails view via /library/app/:appid route patch")
	}));

	mountManager.addMount({
		mount(): void {},
		unMount(): void
		{
			while (lazyAppDetailsSectionsPatches.length > 0)
			{
				const p = lazyAppDetailsSectionsPatches.pop();
				try { p?.unpatch(); } catch (_) {}
			}
			patchedAppDetailsSectionsProtos.clear();
			while (lazyAppOverviewPatches.length > 0)
			{
				const p = lazyAppOverviewPatches.pop();
				try { p?.unpatch(); } catch (_) {}
			}
			patchedAppOverviewProtos.clear();
		}
	});

	mountManager.addMount({
		mount: async function (): Promise<void>
		{
			await state.init();
		},
		unMount: async function (): Promise<void>
		{
			await state.deinit();
		}
	});

	const unregister = mountManager.register();

	//console.log(d);
	return {
		name: t("title"),
		titleView: <div className={staticClasses.Title}>{t("title")}</div>,
		content:
			<EmuchievementsStateContextProvider emuchievementsState={state}>
				<EmuchievementsComponent />
			</EmuchievementsStateContextProvider>,
		icon: <FaClipboardCheck />,
		onDismount()
		{
			routerHook.removeRoute("/emuchievements-plus/settings");
			routerHook.removeRoute("/emuchievements-plus/achievements");
			unregister();
		},
	};
});