/**
 * Hides Steam's "Some detailed information on ... is unavailable because it is a non-Steam game"
 * while the Game Info panel shows that information.
 *
 * Steam's class names change with its updates, so the note is found by its own localized text.
 */

/** Returns undefined when the text is missing or too short to be recognised safely. */
export function createNoteMatcher(template: unknown): ((text: string | null) => boolean) | undefined
{
	if (typeof template !== "string")
	{
		return undefined;
	}
	const [start, end, ...rest] = template.split("%1$s");
	if (end === undefined || rest.length > 0 || start.length + end.length < 20)
	{
		return undefined;
	}
	return (text) => text !== null && text.length >= start.length + end.length && text.startsWith(start) && text.endsWith(end);
}

/** Hides the note inside `root`, also when Steam renders it later. The returned function shows it again. */
export function hideShortcutNote(root: Element, template: unknown): () => void
{
	const isNote = createNoteMatcher(template);
	const Observer = root.ownerDocument.defaultView?.MutationObserver;
	if (!isNote || !Observer)
	{
		return () => { };
	}
	const hidden = new Set<HTMLElement>();
	const hide = () =>
	{
		for (const element of Array.from(root.querySelectorAll<HTMLElement>("div")))
		{
			if (element.childElementCount === 0 && !hidden.has(element) && isNote(element.textContent))
			{
				element.style.display = "none";
				hidden.add(element);
			}
		}
	};
	hide();
	const observer = new Observer(hide);
	observer.observe(root, { childList: true, subtree: true });
	return () =>
	{
		observer.disconnect();
		hidden.forEach((element) => element.style.removeProperty("display"));
	};
}
