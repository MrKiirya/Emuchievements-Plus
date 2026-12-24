import { cloneElement, ComponentType, isValidElement, ReactElement, ReactNode } from "react";
import { SteamAppOverview } from "./SteamTypes";

/**
 * Adds content to the tabs of the Game Mode game page (Activity, Your Stuff, Community, Game Info).
 *
 * The page renders a tabs host, the only element that gets `fnOnCancelFromTabHeader`, and the host
 * renders Steam's tab control with a `tabs` array. Both are plain function components without
 * exports, so they are wrapped on the way down. Elements are cloned and never changed in place, and
 * every wrapper is cached, because a new component type or tab array on each render would make React
 * remount the page and lose the gamepad focus.
 */

const NON_STEAM_APP_TYPE = 1073741824;

/** Covers the depth of Steam's page and limits the search if its structure changes. */
const MAX_DEPTH = 12;

interface GamePageTab
{
	id: string;
	content: ReactNode;
}

/** Returns the whole content of a tab. It has to include Steam's own. */
export type GamePageTabContent = (overview: SteamAppOverview, steamContent: ReactNode) => ReactNode;

/** Keyed by Steam's tab id, for example `GameInfo`. */
export type GamePageTabContents = Record<string, GamePageTabContent>;

type FunctionComponent = (props: any) => ReactNode;

function isPlainFunctionComponent(type: unknown): type is FunctionComponent
{
	return typeof type === "function" && !(type as any).prototype?.isReactComponent;
}

/** Clones the path to the first element that matches and replaces that element. */
function replaceFirst(
	node: ReactNode,
	matches: (element: ReactElement<any>) => boolean,
	replace: (element: ReactElement<any>) => ReactElement<any>,
	depth = 0
): ReactNode
{
	if (depth > MAX_DEPTH)
	{
		return node;
	}
	if (Array.isArray(node))
	{
		for (let i = 0; i < node.length; i++)
		{
			const next = replaceFirst(node[i], matches, replace, depth + 1);
			if (next !== node[i])
			{
				const copy = node.slice();
				copy[i] = next;
				return copy;
			}
		}
		return node;
	}
	if (!isValidElement(node))
	{
		return node;
	}
	const element = node as ReactElement<any>;
	if (matches(element))
	{
		return replace(element);
	}
	const children = element.props?.children;
	const nextChildren = replaceFirst(children, matches, replace, depth + 1);
	return nextChildren === children ? node : cloneElement(element, { children: nextChildren });
}

function isTabsHost(element: ReactElement<any>): boolean
{
	return typeof element.props?.fnOnCancelFromTabHeader === "function" && isPlainFunctionComponent(element.type);
}

function isTabControl(element: ReactElement<any>): boolean
{
	const tabs = element.props?.tabs;
	return Array.isArray(tabs) && tabs.length > 0 && tabs.every((tab) => typeof tab?.id === "string" && "content" in tab);
}

/**
 * Removes one of Steam's sections, for example `achievements`, from the content of a tab.
 * Steam decides by a set of names what to render. Without that set the content stays as it is.
 */
export function withoutSection(content: ReactNode, section: string): ReactNode
{
	return replaceFirst(content, (element) => element.props?.setSections instanceof Set, (element) =>
	{
		const sections = new Set(element.props.setSections);
		sections.delete(section);
		return cloneElement(element, { setSections: sections });
	});
}

export function createGamePageTabsWrapper(
	contents: GamePageTabContents,
	onError: (error: unknown) => void
): <T>(view: T) => T
{
	let reported = false;

	/** Runs outside the panels' error boundaries, so on failure Steam's own output is returned unchanged. */
	function orOriginal<T>(original: T, change: () => T): T
	{
		try
		{
			return change();
		} catch (error)
		{
			// Runs on every render, so only the first error is reported
			if (!reported)
			{
				reported = true;
				onError(error);
			}
			return original;
		}
	}

	const wrappedViews = new WeakMap<FunctionComponent, FunctionComponent>();
	const wrappedHosts = new WeakMap<FunctionComponent, FunctionComponent>();
	const extendedTabs = new WeakMap<GamePageTab[], GamePageTab[]>();

	function extendTabs(tabs: GamePageTab[], overview: SteamAppOverview): GamePageTab[]
	{
		// Steam memoizes the array per game, so it is a safe cache key
		let extended = extendedTabs.get(tabs);
		if (!extended)
		{
			extended = tabs.map((tab) =>
			{
				const render = Object.prototype.hasOwnProperty.call(contents, tab.id) ? contents[tab.id] : undefined;
				return render
					? orOriginal(tab, () => ({ ...tab, content: render(overview, tab.content) }))
					: tab;
			});
			extendedTabs.set(tabs, extended);
		}
		return extended;
	}

	function wrapHost(host: FunctionComponent): FunctionComponent
	{
		let wrapped = wrappedHosts.get(host);
		if (!wrapped)
		{
			wrapped = function EmuchievementsGamePageTabs(props: any)
			{
				// Steam's hooks run as part of this component, so its output can be adjusted
				const output = host(props);
				const overview: SteamAppOverview | undefined = props?.overview;
				if (overview?.app_type !== NON_STEAM_APP_TYPE)
				{
					return output;
				}
				return orOriginal(output, () => replaceFirst(output, isTabControl, (element) =>
					cloneElement(element, { tabs: extendTabs(element.props.tabs, overview) })
				));
			};
			wrappedHosts.set(host, wrapped);
		}
		return wrapped;
	}

	return function wrapView<T>(view: T): T
	{
		if (!isPlainFunctionComponent(view))
		{
			return view;
		}
		let wrapped = wrappedViews.get(view);
		if (!wrapped)
		{
			const original: FunctionComponent = view;
			wrapped = function EmuchievementsGamePage(props: any)
			{
				const output = original(props);
				return orOriginal(output, () => replaceFirst(output, isTabsHost, ({ type, key, props: hostProps }) =>
				{
					const Host = wrapHost(type as unknown as FunctionComponent) as ComponentType<any>;
					return <Host key={key} {...hostProps} />;
				}));
			};
			wrappedViews.set(original, wrapped);
		}
		return wrapped as unknown as T;
	};
}
