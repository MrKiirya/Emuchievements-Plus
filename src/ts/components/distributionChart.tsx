import { CSSProperties, memo, VFC } from "react";
import { Focusable } from "@decky/ui";
import { Bar, DistributionChart } from "../distribution";
import { format, useTranslations } from "../useTranslations";
import { MODE_COLORS } from "./achievementBadge";
import { focusable } from "./gamePagePanel";

/** More labels than this would overlap. */
const MAX_LABELS = 22;

const MODES = ["hardcore", "casual"] as const;

const styles: Record<string, CSSProperties> = {
	card: { borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)", padding: "16px" },
	head: { display: "flex", justifyContent: "space-between", gap: "12px" },
	title: { fontSize: "16px", lineHeight: "22px", color: "#fff" },
	text: { fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	legend: { display: "flex", gap: "16px", fontSize: "12px", lineHeight: "22px", color: "#dcdedf" },
	key: { display: "inline-block", width: "10px", height: "10px", marginRight: "6px", borderRadius: "2px" },
	bars: { display: "flex", height: "120px", marginTop: "12px", borderBottom: "1px solid rgba(255, 255, 255, 0.2)" },
	slot: { position: "relative", flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: "0 1px" },
	labels: { display: "flex", marginTop: "4px" },
	label: { flex: 1, width: 0, display: "flex", justifyContent: "center", fontSize: "11px", lineHeight: "14px", color: "#8b929a", whiteSpace: "nowrap" },
	axis: { textAlign: "center", marginTop: "2px" },
};

/** Spans the full height, so that it is visible above low bars. The dark edge separates it from a bar of the same color. */
const UserLine: VFC<{ color: string; shift: number; }> = ({ color, shift }) => (
	<div style={{
		position: "absolute", top: 0, bottom: 0, left: `calc(50% + ${shift - 1}px)`, width: "2px",
		background: color, boxShadow: "0 0 0 1px rgba(0, 0, 0, 0.7)",
	}} />
);

const Slot: VFC<{ bar: Bar; lines: Array<typeof MODES[number]>; }> = ({ bar, lines }) => (
	<div style={styles.slot}>
		<div style={{ height: `${100 * bar.casual}%`, background: MODE_COLORS.casual }} />
		<div style={{ height: `${100 * bar.hardcore}%`, background: MODE_COLORS.hardcore }} />
		{lines.map((mode, i) => <UserLine key={mode} color={MODE_COLORS[mode]} shift={lines.length > 1 ? i * 6 - 3 : 0} />)}
	</div>
);

/** Distribution of players by achievements earned. A line marks the user in each mode they played. */
export const Distribution: VFC<{ chart: DistributionChart; }> = memo(({ chart: { bars, user, mode, ahead, all } }) =>
{
	const t = useTranslations();
	const last = bars.length - 1;
	const step = Math.ceil(bars.length / MAX_LABELS);
	const everyone = format(t("distributionAll"), all);
	const labels = { hardcore: t("gameInfoHardcore"), casual: t("gameInfoCasual") };
	return (
		<Focusable {...focusable} style={styles.card}>
			<div style={styles.head}>
				<div>
					{ahead && <div style={styles.title}>{format(t(mode === "hardcore" ? "distributionAheadHardcore" : "distributionAheadCasual"), ahead)}</div>}
					<div style={ahead ? styles.text : styles.title}>{everyone}</div>
				</div>
				<div style={styles.legend}>
					{MODES.map((name) => <div key={name}><span style={{ ...styles.key, background: MODE_COLORS[name] }} />{labels[name]}</div>)}
				</div>
			</div>
			<div style={styles.bars}>
				{bars.map((bar, i) => <Slot key={bar.from} bar={bar} lines={MODES.filter((name) => user[name] === i)} />)}
			</div>
			<div style={styles.labels}>
				{bars.map(({ from }, i) => <div key={from} style={styles.label}>{(i === last || (i % step === 0 && last - i >= step)) && from}</div>)}
			</div>
			<div style={{ ...styles.text, ...styles.axis }}>{t("distributionAxis")}</div>
		</Focusable>
	);
});
