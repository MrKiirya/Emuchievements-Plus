/** Steam selects its own first element while a page opens, up to about half a second later. */
const HOLD_MS = 1000;

const STEP_MS = 50;

/** Any user input counts, so that the page does not move while it is in use. */
const USER_EVENTS = ["vgp_onbuttondown", "vgp_ondirection", "keydown", "pointerdown", "wheel", "touchstart"];

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs an action that has to stop on any user input. */
export async function untilUserActs<T>(doc: Document, action: (interrupted: () => boolean) => Promise<T>): Promise<T>
{
	let interrupted = false;
	const interrupt = () =>
	{
		interrupted = true;
	};
	// The key press that opened the page can still arrive
	await wait(STEP_MS);
	USER_EVENTS.forEach((name) => doc.addEventListener(name, interrupt, true));
	try
	{
		return await action(() => interrupted);
	} finally
	{
		USER_EVENTS.forEach((name) => doc.removeEventListener(name, interrupt, true));
	}
}

/**
 * Selects an element and keeps it selected until the page has settled. It is looked up again in case it was replaced.
 * Steam may still be scrolling to what it had selected before, so the element is brought back into view once that ends.
 */
export async function holdFocus(doc: Document, find: () => HTMLElement | undefined, interrupted: () => boolean): Promise<void>
{
	let last: DOMRect | undefined;
	for (let held = 0; held < HOLD_MS && !interrupted(); held += STEP_MS)
	{
		const element = find();
		if (element && doc.activeElement !== element)
		{
			element.focus();
		}
		const rect = element?.getBoundingClientRect();
		const still = rect && last && rect.top === last.top && rect.left === last.left;
		if (element && rect && still && (rect.top < 0 || rect.bottom > (doc.defaultView?.innerHeight ?? Infinity)))
		{
			element.scrollIntoView({ block: "center" });
		}
		last = rect;
		await wait(STEP_MS);
	}
}
