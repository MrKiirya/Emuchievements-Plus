import { CSSProperties, VFC } from "react";
import { Focusable } from "@decky/ui";
import { formatAgo, formatNumber } from "../format";
import { GamePlayer, GamePlayers } from "../players";
import { format, useTranslations } from "../useTranslations";
import { focusable } from "./gamePagePanel";
import { PlayerAvatar } from "./playerAvatar";

/** Number of players that fit side by side on a Steam Deck, where the page is about 850 pixels wide. */
const SHOWN = 4;

const styles: Record<string, CSSProperties> = {
	block: { display: "flex", flexDirection: "column", gap: "4px" },
	// Reserves the height of a loaded row, so that the comments below do not shift
	row: { display: "grid", gridTemplateColumns: `repeat(${SHOWN}, minmax(0, 1fr))`, gap: "8px 12px", alignContent: "start", minHeight: "64px", padding: "10px 16px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	label: { gridColumn: "1 / -1", fontSize: "14px", lineHeight: "20px", fontWeight: 700, color: "#fff" },
	player: { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 },
	about: { minWidth: 0, fontSize: "14px", lineHeight: "18px" },
	name: { color: "#dcdedf", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
	detail: { fontSize: "12px", color: "#8b929a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
};

/** Not selectable while loading, because the row is removed if there are no players. */
const Row: VFC<{ label: string; players?: GamePlayer[]; describe(player: GamePlayer): string; }> = ({ label, players, describe }) => (
	<Focusable {...(players ? focusable : {})} style={styles.row}>
		<div style={styles.label}>{label}</div>
		{players?.slice(0, SHOWN).map((player) => (
			<div key={player.name} style={styles.player}>
				<PlayerAvatar name={player.name} />
				<div style={styles.about}>
					<div style={styles.name}>{player.name}</div>
					<div style={styles.detail}>{describe(player)}</div>
				</div>
			</div>
		))}
	</Focusable>
);

/** Who mastered the game or scored best in it. Names are user-generated and rendered as plain text. */
export const PlayersBlock: VFC<{ data?: GamePlayers; loading: boolean; locale?: string; }> = ({ data, loading, locale }) =>
{
	const t = useTranslations();
	const ago = ({ at }: GamePlayer) => formatAgo(Date.now() - at, locale);
	const points = (player: GamePlayer) => format(t("activityPoints"), formatNumber(player.points ?? 0, locale));
	const waiting = !data && loading;
	const rows = [
		{ label: t("communityMastered"), players: data?.masters, describe: ago },
		{ label: t("communityBest"), players: data?.best, describe: points },
	].filter(({ players }, i) => waiting ? i < 1 : players?.length);
	return rows.length > 0 ? (
		<div style={styles.block}>
			{rows.map((row) => <Row key={row.label} {...row} />)}
		</div>
	) : null;
};
