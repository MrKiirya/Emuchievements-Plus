/** Opens an achievement in Steam's list from a panel and returns to the same place in the panel with Back. */
import { RefObject, useCallback, useEffect, useState } from "react";
import { Navigation, Router } from "@decky/ui";
import { AchievementSummary } from "../achievement";
import { selectAchievement } from "../achievementList";
import { holdFocus, untilUserActs } from "../holdFocus";

/** The place in a panel from which the achievement list was opened. */
let leftAt: { page: string; panel: string; element: string; } | undefined;

/** Identifies the current page in Steam's history: Back returns to the same key, any other visit has a new one. */
function currentPage(): string | undefined
{
	return (Router.WindowStore?.GamepadUIMainWindowInstance as any)?.m_history?.location?.key;
}

/** @param from the selected element. Its `data-achievement` has to be unique in the panel. */
export type OpenAchievement = (achievement: AchievementSummary | undefined, from: EventTarget | null) => void;

/** Without an achievement the list opens at its top. */
export function useOpenAchievement(appId: number, panel: string): OpenAchievement
{
	return useCallback<OpenAchievement>((achievement, from) =>
	{
		const page = currentPage();
		const source = from as HTMLElement | null;
		const element = source?.dataset.achievement;
		leftAt = page && element ? { page, panel, element } : undefined;
		Navigation.Navigate(`/library/app/${appId}/achievements/my/individual`);
		// The plugin runs in another window than the page
		const doc = source?.ownerDocument;
		if (doc && achievement)
		{
			void selectAchievement(doc, achievement);
		}
	}, [appId, panel]);
}

/** Selects the element the panel was left at. Returns its `data-achievement` for the first render. */
export function useReturn(panel: string, root: RefObject<HTMLElement>): string | undefined
{
	const [element] = useState(() => leftAt && leftAt.panel === panel && leftAt.page === currentPage() ? leftAt.element : undefined);
	useEffect(() =>
	{
		const doc = root.current?.ownerDocument;
		if (doc && element !== undefined)
		{
			leftAt = undefined;
			const find = () => Array.from(root.current?.querySelectorAll<HTMLElement>("[data-achievement]") ?? [])
				.find(({ dataset }) => dataset.achievement === element);
			void untilUserActs(doc, (interrupted) => holdFocus(doc, find, interrupted));
		}
	}, []);
	return element;
}
