import React, { CSSProperties, memo, RefObject, useEffect, useMemo, useRef, useState, VFC } from "react";
import { DialogButton, Focusable } from "@decky/ui";
import { foldText, GameComment, GameComments, refreshComments } from "../comments";
import { formatAgo, formatNumber, supportedLocale } from "../format";
import { GameCommentsLoader } from "../GameCommentsLoader";
import { EmuchievementsState } from "../hooks/achievementsContext";
import { format, useTranslations } from "../useTranslations";
import { focusable, PanelBoundary, RemoteImage, steadyScroll, steamLocale, useCachedGame, useRefreshableGameData } from "./gamePagePanel";

/** Number of comments added at a time. */
const STEP = 20;

const AVATARS = "https://media.retroachievements.org/UserPic/";

const styles: Record<string, CSSProperties> = {
	panel: { display: "flex", flexDirection: "column", gap: "12px", padding: "16px 24px 24px" },
	heading: { fontSize: "16px", lineHeight: "20px", fontWeight: 700, color: "#fff" },
	header: { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "16px" },
	refresh: { width: "auto", minWidth: "160px" },
	items: { display: "flex", flexDirection: "column", gap: "4px" },
	card: { borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	piece: { borderRadius: "4px", padding: "4px 16px 4px 64px", fontSize: "14px", lineHeight: "20px", color: "#dcdedf", whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
	first: { position: "relative", minHeight: "32px", padding: "12px 16px 12px 64px" },
	author: { display: "flex", justifyContent: "space-between", gap: "16px", marginBottom: "4px" },
	name: { minWidth: 0, color: "#fff", fontWeight: 700 },
	date: { flexShrink: 0, fontSize: "12px", color: "#8b929a" },
	avatar: {
		position: "absolute", top: "14px", left: "16px", width: "32px", height: "32px", borderRadius: "4px", overflow: "hidden",
		display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255, 255, 255, 0.1)", color: "#dcdedf", fontSize: "16px",
	},
	image: { display: "block", width: "100%", height: "100%" },
	more: { marginTop: "4px", fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	note: { fontSize: "14px", lineHeight: "20px", color: "#8b929a" },
};

/** The picture is stored under the first name of an account, so a renamed player can have none. */
const Avatar: VFC<{ name: string; }> = ({ name }) =>
{
	const [failed, setFailed] = useState(false);
	return (
		<div style={styles.avatar}>
			{failed ? Array.from(name)[0].toUpperCase() : <RemoteImage src={`${AVATARS}${encodeURIComponent(name)}.png`} style={styles.image} onFailed={() => setFailed(true)} />}
		</div>
	);
};

/** A long comment opens in place, in parts that can be selected one after another. */
const Comment: VFC<{ comment: GameComment; date: string; cardRef?: RefObject<HTMLDivElement>; }> = ({ comment, date, cardRef }) =>
{
	const t = useTranslations();
	const [open, setOpen] = useState(false);
	const ownRef = useRef<HTMLDivElement>(null);
	const first = cardRef ?? ownRef;
	const [start, ...rest] = useMemo(() => foldText(comment.text), [comment.text]);
	const label = t(open ? "activityShowLess" : "communityReadMore");
	const toggle = () =>
	{
		// Closing removes the selected part
		first.current?.focus();
		setOpen(!open);
	};
	const action = rest.length > 0 ? { onActivate: toggle, onOKActionDescription: label } : focusable;
	return (
		<Focusable style={styles.card}>
			<Focusable ref={first} {...action} style={{ ...styles.piece, ...styles.first }}>
				<Avatar name={comment.author} />
				<div style={styles.author}>
					<div style={styles.name}>{comment.author}</div>
					<div style={styles.date}>{date}</div>
				</div>
				{start}{!open && rest.length > 0 && "…"}
				{!open && rest.length > 0 && <div style={styles.more}>{label}</div>}
			</Focusable>
			{open && rest.map((piece, i) => <Focusable key={i} {...action} style={styles.piece}>{piece}</Focusable>)}
		</Focusable>
	);
};

/** Memoized: a library scan sends many updates. */
const Comments = memo<{ gameId: number; stored: GameComments; loader: GameCommentsLoader; locale?: string; }>(({ gameId, stored, loader, locale }) =>
{
	const t = useTranslations();
	const [view, setView] = useState({ stored, loaded: stored, limit: STEP });
	const [focusAt, setFocusAt] = useState<{ index: number; }>();
	const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
	const cardToFocus = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLDivElement>(null);
	const latest = useRef(view);
	const alive = useRef(true);
	useEffect(() => () =>
	{
		alive.current = false;
	}, []);

	if (view.stored !== stored)
	{
		const loaded = refreshComments(view.loaded, stored);
		const added = loaded.comments.findIndex(({ key }) => key === view.loaded.comments[0]?.key);
		// New comments are added at the top. The last one shown is kept, because it can be the selected one
		setView({ stored, loaded, limit: view.limit + Math.max(0, added) });
		if (status === "failed")
		{
			setStatus("idle");
		}
	}
	const { loaded, limit } = view;
	latest.current = view;
	const shown = loaded.comments.slice(0, limit);
	const hasMore = limit < loaded.comments.length || loaded.read < loaded.total;

	useEffect(() =>
	{
		cardToFocus.current?.focus();
	}, [focusAt]);

	const showMore = async () =>
	{
		if (status === "loading")
		{
			return;
		}
		let next = loaded;
		if (limit + STEP > loaded.comments.length && loaded.read < loaded.total)
		{
			setStatus("loading");
			let base: GameComments;
			do
			{
				base = latest.current.loaded;
				const more = await loader.loadMore(gameId, base);
				if (!alive.current)
				{
					return;
				}
				if (!more)
				{
					setStatus("failed");
					return;
				}
				next = more;
				// Repeat if a refresh replaced the data this page belongs to
			} while (latest.current.loaded !== base);
			setStatus("idle");
		}
		// The button moves below the new comments or is removed, so the first of them is selected,
		// unless the user selected something else during the request.
		if (button.current?.contains(button.current.ownerDocument.activeElement))
		{
			setFocusAt({ index: Math.min(latest.current.limit, next.comments.length - 1) });
		}
		setView((current) => ({ ...current, loaded: next, limit: Math.min(current.limit, next.comments.length) + STEP }));
	};

	const dateFormat = useMemo(() => new Intl.DateTimeFormat(supportedLocale(locale), { year: "numeric", month: "short", day: "numeric" }), [locale]);
	return (
		<>
			<div style={styles.heading}>{t("communityComments")}{loaded.total > 0 && ` · ${formatNumber(loaded.total, locale)}`}</div>
			{loaded.total === 0 && <div style={styles.note}>{t("communityNoComments")}</div>}
			<Focusable style={styles.items}>
				{shown.map((comment, i) => (
					<Comment key={comment.key} comment={comment} date={dateFormat.format(new Date(comment.submitted))} cardRef={i === focusAt?.index ? cardToFocus : undefined} />
				))}
			</Focusable>
			{hasMore && <Focusable ref={button}>
				<DialogButton onClick={showMore}>{t(status === "loading" ? "loading" : "communityShowMore")}</DialogButton>
				{status === "failed" && <div style={styles.note}>{t("communityLoadFailed")}</div>}
			</Focusable>}
		</>
	);
});

/** Shows the age of the data and a button to refresh it. */
const RefreshBar: VFC<{ fetchedAt?: number; loading: boolean; failed: boolean; canRefresh: boolean; refresh(): void; locale?: string; }> = ({ fetchedAt, loading, failed, canRefresh, refresh, locale }) =>
{
	const t = useTranslations();
	const [, setMinutes] = useState(0);
	useEffect(() =>
	{
		const timer = setInterval(() => setMinutes((minutes) => minutes + 1), 60_000);
		return () => clearInterval(timer);
	}, []);
	return (
		<div style={styles.header}>
			<div style={styles.note}>
				{[
					failed && t("communityRefreshFailed"),
					fetchedAt !== undefined && format(t("communityUpdated"), formatAgo(Date.now() - fetchedAt, locale)),
				].filter(Boolean).join(" · ")}
			</div>
			{/* Not `disabled`, because a disabled button loses the selection */}
			<DialogButton style={{ ...styles.refresh, opacity: canRefresh ? 1 : 0.5 }} onClick={refresh}>
				{t(loading ? "loading" : "refresh")}
			</DialogButton>
		</div>
	);
};

const CommunityContent: VFC<{ appId: number; state: EmuchievementsState; loader: GameCommentsLoader; }> = ({ appId, state, loader }) =>
{
	const enabled = state.settings.general.community !== false;
	const gameId = useCachedGame<{ id: number; }>(appId, state, enabled)?.id;
	const { data, ...refreshing } = useRefreshableGameData(loader, enabled ? gameId : undefined);
	const locale = steamLocale();
	return enabled && gameId !== undefined ? (
		<Focusable {...steadyScroll} style={styles.panel}>
			<RefreshBar {...refreshing} fetchedAt={data?.fetchedAt} locale={locale} />
			{data && <Comments key={gameId} gameId={gameId} stored={data} loader={loader} locale={locale} />}
		</Focusable>
	) : null;
};

export const CommunityPanel: VFC<{ appId: number; state: EmuchievementsState; loader: GameCommentsLoader; onError(error: unknown): void; }> = ({ onError, ...props }) => (
	<PanelBoundary onError={onError}>
		<CommunityContent {...props} />
	</PanelBoundary>
);
