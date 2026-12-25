/** Shared parts of the panels added to the game page tabs. */
import { Component, CSSProperties, ReactNode, useEffect, useRef, useState, VFC } from "react";
import { GameDataLoader } from "../GameDataLoader";
import { EmuchievementsState } from "../hooks/achievementsContext";

/** Lets a block be reached with the gamepad, so that the page scrolls to it. Missing in Decky's types. */
export const focusable = { focusable: true } as Record<string, unknown>;

/**
 * For the root of a panel. A tab slides in from the side, and an element selected meanwhile is still outside the screen.
 * Steam would move the whole page sideways to reach it, unless it ignores the animation (its `NoTransform`).
 */
export const steadyScroll = { scrollIntoViewType: 1 } as Record<string, unknown>;

/** A failed load sends no update, so it is retried a limited number of times. */
const RETRY_DELAYS_MS = [5_000, 20_000, 60_000];

/** Images come from the network. One that fails to load is omitted. */
export const RemoteImage: VFC<{ src: string; style: CSSProperties; onFailed?: () => void; }> = ({ src, style, onFailed }) =>
{
	const [failed, setFailed] = useState(false);
	return failed ? null : <img src={src} alt="" style={style} onError={() =>
	{
		setFailed(true);
		onFailed?.();
	}} />;
};

export function steamLocale(): string | undefined
{
	return window.LocalizationManager?.m_rgLocalesToUse?.[0];
}

/**
 * The RetroAchievements game matched to a shortcut, kept up to date while the panel is open.
 * T lists the fields the panel reads: cached games come from older plugin versions too.
 */
export function useCachedGame<T>(appId: number, state: EmuchievementsState, enabled: boolean): T | undefined
{
	const [, setRevision] = useState(0);
	const [attempt, setAttempt] = useState(0);
	const lastGame = useRef<unknown>();
	const manager = state.managers.achievementManager;

	useEffect(() =>
	{
		const onUpdate = () => setRevision((revision) => revision + 1);
		state.eventBus.addEventListener("update", onUpdate);
		// Handles an update sent between the first render and this subscription
		onUpdate();
		return () => state.eventBus.removeEventListener("update", onUpdate);
	}, [state]);

	const game = manager.getCachedAchievements(appId)?.retro?.game;
	const known = manager.isReady(appId);
	useEffect(() =>
	{
		// Only games already matched to RetroAchievements: other shortcuts must not be hashed from here
		if (!enabled || !known || game)
		{
			setAttempt(0);
			return;
		}
		manager.fetchAchievements(appId);
		if (attempt < RETRY_DELAYS_MS.length)
		{
			const timer = setTimeout(() => setAttempt(attempt + 1), RETRY_DELAYS_MS[attempt]);
			return () => clearTimeout(timer);
		}
		return;
	}, [enabled, known, !game, appId, attempt]);

	if (game)
	{
		lastGame.current = game;
	}
	// A refresh briefly removes the game from memory, so the previous data stays visible
	return (game ?? (known ? lastGame.current : undefined)) as T | undefined;
}

/**
 * Extra data of a game, undefined until it is loaded.
 * @param revision a change of it asks the loader again, which decides whether a request is needed
 */
export function useGameData<T extends { fetchedAt: number; }>(loader: GameDataLoader<T>, gameId: number | undefined, revision?: unknown): T | undefined
{
	const [loaded, setLoaded] = useState<{ gameId: number; data: T; }>();
	useEffect(() =>
	{
		if (gameId === undefined)
		{
			return;
		}
		let active = true;
		void loader.load(gameId, (data) => active && setLoaded({ gameId, data }));
		return () =>
		{
			active = false;
		};
	}, [loader, gameId, revision]);
	// The game can be matched again while the tab is open
	return loaded?.gameId === gameId ? loaded?.data : undefined;
}

export interface RefreshableData<T>
{
	data?: T;
	loading: boolean;
	/** The data is missing or old because the last request failed. */
	failed: boolean;
	/** False during a request and shortly after it. */
	canRefresh: boolean;
	refresh(): void;
}

/** Like `useGameData`, for a panel that lets the user load its data again. */
export function useRefreshableGameData<T extends { fetchedAt: number; }>(loader: GameDataLoader<T>, gameId: number | undefined): RefreshableData<T>
{
	const [loaded, setLoaded] = useState<{ gameId: number; data: T; }>();
	const [result, setResult] = useState<{ gameId: number; upToDate: boolean; }>();
	const [refreshes, setRefreshes] = useState(0);
	const [, setPausesOver] = useState(0);

	useEffect(() =>
	{
		if (gameId === undefined)
		{
			return;
		}
		let active = true;
		let timer: ReturnType<typeof setTimeout> | undefined;
		setResult(undefined);
		void loader.load(gameId, (data) => active && setLoaded({ gameId, data })).then((upToDate) =>
		{
			if (active)
			{
				setResult({ gameId, upToDate });
				const waitForPause = () =>
				{
					const pause = loader.refreshPause(gameId);
					if (pause > 0)
					{
						// Checked again afterwards, because the clock can be set back meanwhile
						timer = setTimeout(waitForPause, pause + 100);
						return;
					}
					setPausesOver((count) => count + 1);
				};
				waitForPause();
			}
		});
		return () =>
		{
			active = false;
			clearTimeout(timer);
		};
	}, [loader, gameId, refreshes]);

	const finished = result !== undefined && result.gameId === gameId;
	const canRefresh = finished && gameId !== undefined && loader.refreshPause(gameId) === 0;
	return {
		data: loaded?.gameId === gameId ? loaded?.data : undefined,
		loading: !finished,
		failed: finished && !result?.upToDate,
		canRefresh,
		refresh()
		{
			if (canRefresh && gameId !== undefined)
			{
				loader.expire(gameId);
				setRefreshes(refreshes + 1);
			}
		},
	};
}

/** Contains any failure of a panel, so that Steam's own page keeps working. */
export class PanelBoundary extends Component<{ onError(error: unknown): void; fallback?: ReactNode; }, { failed: boolean; }>
{
	state = { failed: false };

	static getDerivedStateFromError()
	{
		return { failed: true };
	}

	componentDidCatch(error: unknown)
	{
		this.props.onError(error);
	}

	render(): ReactNode
	{
		return this.state.failed ? this.props.fallback ?? null : this.props.children;
	}
}
