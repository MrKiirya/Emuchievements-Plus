import { RoutePatch, routerHook } from "@decky/api";
import { Mountable } from "./System";
import React, { cloneElement, createElement, isValidElement, ReactElement, ReactNode } from "react";
import { SteamAppOverview } from "./SteamTypes";

export interface AppPagePatchHooks
{
	patchSectionsSet(cacheKey: object | undefined, source: Set<string>, overview: SteamAppOverview | undefined): Set<string>;
	onAppDetailsSectionsDiscovered?: (proto: any) => void;
	onAppOverviewDiscovered?: (proto: any) => void;
	onQueryClientsProbed?: (discovered: Array<{ client: any; source: string; }>, appid?: number) => void;
	onAppDetailsViewWrapped?: () => void;
	/** Must return the same component for the same view, or React remounts the page */
	wrapDetailsView?: <T>(view: T) => T;
}

function isQueryClientLike(val: unknown): boolean
{
	return Boolean(
		val &&
		typeof val === "object" &&
		typeof (val as any).setQueryData === "function" &&
		typeof (val as any).getQueryCache === "function" &&
		typeof (val as any).invalidateQueries === "function"
	);
}

function findQueryClientsFromReactTree(): Array<{ client: any; source: string; }>
{
	const found: Array<{ client: any; source: string; }> = [];
	const seen = new Set<unknown>();
	const add = (val: unknown, source: string) =>
	{
		if (isQueryClientLike(val) && !seen.has(val))
		{
			seen.add(val);
			found.push({ client: val, source });
		}
	};

	try
	{
		const internals = (React as any)?.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
		let fiber = internals?.ReactCurrentOwner?.current;
		let hops = 0;
		while (fiber && hops < 200)
		{
			add(fiber?.memoizedProps?.value, "react-owner-provider");
			let dep = fiber?.dependencies?.firstContext;
			let depHops = 0;
			while (dep && depHops < 32)
			{
				add(dep?.context?._currentValue, "react-owner-context");
				dep = dep.next;
				depHops++;
			}
			fiber = fiber.return;
			hops++;
		}
	} catch (_) {}

	if (found.length > 0)
	{
		return found;
	}

	try
	{
		const roots: Array<Element | null> = [
			document.getElementById("root"),
			document.body?.firstElementChild ?? null,
		];
		for (const el of roots)
		{
			if (!el) continue;
			const fiberKey = Object.keys(el).find(
				(k) => k.startsWith("__reactContainer$") || k.startsWith("__reactFiber$")
			);
			if (!fiberKey) continue;
			const startNode = (el as any)[fiberKey];
			const rootFiber = startNode?.current ?? startNode;
			if (!rootFiber) continue;

			const queue: any[] = [rootFiber];
			let visited = 0;
			while (queue.length > 0 && visited < 200)
			{
				const node = queue.shift();
				visited++;
				add(node?.memoizedProps?.value, "react-root-bfs");
				if (node?.child) queue.push(node.child);
				if (node?.sibling) queue.push(node.sibling);
			}
			if (found.length > 0) break;
		}
	} catch (_) {}

	return found;
}

function routePatch(path: string, patch: RoutePatch): Mountable
{
	return {
		mount()
		{
			routerHook.addPatch(path, patch);
		},
		unMount()
		{
			routerHook.removePatch(path, patch);
		}
	};
}

function isReactComponentType(value: unknown): value is object
{
	return typeof value === "function" || (typeof value === "object" && value !== null && "$$typeof" in value);
}

export function patchAppPage(hooks: AppPagePatchHooks): Mountable
{
	const wrappedRenderFuncs = new WeakMap<Function, Function>();
	const wrappedDetailsViews = new WeakMap<object, Function>();
	const wrappedChildrenFns = new WeakMap<Function, Function>();
	let reactTreeProbed = false;

	function getWrappedDetailsView(originalView: any): any
	{
		if (!isReactComponentType(originalView))
		{
			return originalView;
		}
		let wrapped = wrappedDetailsViews.get(originalView);
		if (!wrapped)
		{
			wrapped = function EmuchievementsAppDetailsView(viewProps: any)
			{
				if (viewProps?.parentComponent && typeof viewProps.parentComponent.GetSections === "function")
				{
					const proto = Object.getPrototypeOf(viewProps.parentComponent);
					if (proto && typeof proto.GetSections === "function")
					{
						hooks.onAppDetailsSectionsDiscovered?.(proto);
					}
				}

				let nextProps = viewProps;
				const overview: SteamAppOverview | undefined = viewProps?.overview;
				if (overview && typeof overview === "object")
				{
					const overviewProto = Object.getPrototypeOf(overview);
					if (overviewProto && typeof overviewProto.BHasStoreCategory === "function")
					{
						hooks.onAppOverviewDiscovered?.(overviewProto);
					}
				}

				if (!reactTreeProbed && hooks.onQueryClientsProbed)
				{
					reactTreeProbed = true;
					hooks.onQueryClientsProbed(findQueryClientsFromReactTree(), overview?.appid);
				}

				const setSections = viewProps?.setSections;
				if (overview?.app_type === 1073741824 && setSections instanceof Set)
				{
					const patched = hooks.patchSectionsSet(
						viewProps.parentComponent ?? overview,
						setSections,
						overview
					);
					if (patched !== setSections)
					{
						nextProps = { ...viewProps, setSections: patched };
					}
				}

				return createElement((hooks.wrapDetailsView?.(originalView) ?? originalView) as any, nextProps);
			};
			wrappedDetailsViews.set(originalView, wrapped);
			hooks.onAppDetailsViewWrapped?.();
		}
		return wrapped;
	}

	function getWrappedRenderFunc(origRenderFunc: Function): Function
	{
		let wrapped = wrappedRenderFuncs.get(origRenderFunc);
		if (!wrapped)
		{
			wrapped = function (...args: any[])
			{
				const res = origRenderFunc(...args);
				if (isValidElement(res) && res.props && typeof res.props === "object" && "value" in (res.props as Record<string, unknown>))
				{
					const originalView = (res.props as Record<string, any>).value;
					const wrappedView = getWrappedDetailsView(originalView);
					if (wrappedView !== originalView)
					{
						return cloneElement(res as ReactElement<any>, { value: wrappedView });
					}
				}
				return res;
			};
			wrappedRenderFuncs.set(origRenderFunc, wrapped);
		}
		return wrapped;
	}

	function cloneWithWrappedRenderFunc(node: ReactNode): ReactNode
	{
		if (!isValidElement(node))
		{
			return node;
		}
		const elProps = node.props as Record<string, any> | null | undefined;
		if (typeof elProps?.renderFunc === "function")
		{
			return cloneElement(node as ReactElement<any>, {
				renderFunc: getWrappedRenderFunc(elProps.renderFunc)
			});
		}
		if (elProps && "children" in elProps && elProps.children != null)
		{
			if (Array.isArray(elProps.children))
			{
				let changed = false;
				const nextChildren = elProps.children.map((child: ReactNode) =>
				{
					const nextChild = cloneWithWrappedRenderFunc(child);
					if (nextChild !== child) changed = true;
					return nextChild;
				});
				if (changed)
				{
					return cloneElement(node as ReactElement<any>, undefined, ...nextChildren);
				}
			} else if (isValidElement(elProps.children))
			{
				const nextChild = cloneWithWrappedRenderFunc(elProps.children);
				if (nextChild !== elProps.children)
				{
					return cloneElement(node as ReactElement<any>, undefined, nextChild);
				}
			}
		}
		return node;
	}

	function getWrappedChildrenFn(origChildrenFn: Function): Function
	{
		let wrapped = wrappedChildrenFns.get(origChildrenFn);
		if (!wrapped)
		{
			wrapped = function (...args: any[])
			{
				return cloneWithWrappedRenderFunc(origChildrenFn(...args));
			};
			wrappedChildrenFns.set(origChildrenFn, wrapped);
		}
		return wrapped;
	}

	const inner = routePatch("/library/app/:appid", (props: any) =>
	{
		if (!props || !props.children)
		{
			return props;
		}
		if (typeof props.children === "function")
		{
			return { ...props, children: getWrappedChildrenFn(props.children) };
		}
		const nextChildren = cloneWithWrappedRenderFunc(props.children);
		if (nextChildren !== props.children)
		{
			return { ...props, children: nextChildren };
		}
		return props;
	});

	return {
		mount()
		{
			reactTreeProbed = false;
			inner.mount();
		},
		unMount()
		{
			reactTreeProbed = false;
			inner.unMount();
		}
	};
}
