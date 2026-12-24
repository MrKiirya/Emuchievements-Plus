/** Finds one achievement on Steam's achievement page, which cannot be opened at a given achievement. */
import { holdFocus, untilUserActs, wait } from "./holdFocus";

export interface AchievementTarget
{
	title: string;
	/** URL of the badge, with or without the `_lock` suffix of a locked achievement. */
	badge?: string;
}

const TIMEOUT_MS = 6000;
const STEP_MS = 50;

function badgeId(url: string | undefined | null): string | undefined
{
	return /\/Badge\/(\w+?)(?:_lock)?\.png/.exec(url ?? "")?.[1];
}

/** Rows of the page that show a RetroAchievements badge. The page keeps only the visible ones and a few more. */
function listImages(doc: Document): HTMLImageElement[]
{
	return Array.from(doc.querySelectorAll<HTMLImageElement>('[data-index] img[src*="/Badge/"]'));
}

function findRow(images: HTMLImageElement[], target: AchievementTarget): HTMLElement | undefined
{
	const id = badgeId(target.badge);
	for (const image of images)
	{
		// Achievements can share a badge or a title, but rarely both
		const row = image.closest<HTMLElement>("[tabindex]");
		if (row?.textContent?.includes(target.title) && (id === undefined || badgeId(image.src) === id))
		{
			return row;
		}
	}
	return undefined;
}

function scrollerOf(element: Element): Element | undefined
{
	for (let parent = element.parentElement; parent; parent = parent.parentElement)
	{
		const overflow = parent.ownerDocument.defaultView?.getComputedStyle(parent).overflowY;
		if (parent.scrollHeight > parent.clientHeight && (overflow === "auto" || overflow === "scroll"))
		{
			return parent;
		}
	}
	return undefined;
}

/**
 * Waits for the page, scrolls until the achievement is there and selects it.
 * Resolves to false if it was not found or user input stopped the search. The page remains usable.
 */
export function selectAchievement(doc: Document, target: AchievementTarget): Promise<boolean>
{
	return untilUserActs(doc, async (interrupted) =>
	{
		for (let waited = 0; waited < TIMEOUT_MS && !interrupted(); waited += STEP_MS)
		{
			const images = listImages(doc);
			if (findRow(images, target))
			{
				await holdFocus(doc, () => findRow(listImages(doc), target), interrupted);
				return true;
			}
			const scroller = images.length > 0 ? scrollerOf(images[0]) : undefined;
			if (scroller)
			{
				const before = scroller.scrollTop;
				scroller.scrollTop = before + scroller.clientHeight;
				if (scroller.scrollTop === before)
				{
					scroller.scrollTop = 0;
					return false;
				}
			}
			await wait(STEP_MS);
		}
		return false;
	});
}
