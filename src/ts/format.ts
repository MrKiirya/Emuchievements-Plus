/** Reading and formatting of RetroAchievements values. No imports, so it can be tested with plain Node. */

export function text(value: unknown): string | undefined
{
	return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** An unpaired surrogate cannot be used in a URL: `encodeURIComponent` throws. */
export function wellFormed(value: string | undefined): string | undefined
{
	return value?.replace(/[\ud800-\udfff]/gu, "\ufffd");
}

export function positive(value: unknown): number | undefined
{
	const number = typeof value === "string" ? Number(value) : value;
	return typeof number === "number" && Number.isFinite(number) && number > 0 ? number : undefined;
}

/** Steam reports locales Intl may not know; an unknown one must not break the page. */
export function supportedLocale(locale: string | undefined): string
{
	try
	{
		return (locale && Intl.NumberFormat.supportedLocalesOf(locale)[0]) || "en";
	} catch (_)
	{
		return "en";
	}
}

export function formatNumber(value: number, locale?: string): string
{
	return new Intl.NumberFormat(supportedLocale(locale)).format(value);
}

export function formatPlaytime(seconds: unknown, locale?: string): string | undefined
{
	const value = positive(seconds);
	if (value === undefined)
	{
		return undefined;
	}
	const totalMinutes = Math.max(1, Math.floor(value / 60));
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	const unit = (amount: number, name: "hour" | "minute") =>
		new Intl.NumberFormat(supportedLocale(locale), { style: "unit", unit: name, unitDisplay: "short" }).format(amount);

	return [
		hours > 0 ? unit(hours, "hour") : undefined,
		minutes > 0 ? unit(minutes, "minute") : undefined,
	].filter(Boolean).join(" ");
}

export function formatPercent(fraction: number, locale?: string): string
{
	// Rounding must not turn almost all into 100%
	const shown = fraction < 1 ? Math.min(fraction, 0.999) : 1;
	return new Intl.NumberFormat(supportedLocale(locale), { style: "percent", maximumFractionDigits: 1 }).format(shown);
}

/** How long ago something was, for example "5 minutes ago". Less than a minute is "now". */
export function formatAgo(ms: number, locale?: string): string
{
	const minutes = Math.max(0, Math.floor(ms / 60_000));
	const days = Math.floor(minutes / (24 * 60));
	const [amount, unit] = minutes === 0 ? [0, "second"] as const
		: minutes < 60 ? [minutes, "minute"] as const
			: minutes < 24 * 60 ? [Math.floor(minutes / 60), "hour"] as const
				: days < 30 ? [days, "day"] as const
					: days < 365 ? [Math.floor(days / 30), "month"] as const
						: [Math.floor(days / 365), "year"] as const;
	return new Intl.RelativeTimeFormat(supportedLocale(locale), { numeric: amount === 0 ? "auto" : "always" }).format(-amount, unit);
}
