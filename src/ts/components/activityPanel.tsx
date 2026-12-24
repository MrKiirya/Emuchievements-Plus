import { CSSProperties, VFC } from "react";
import { Focusable, Navigation } from "@decky/ui";
import { Activity, ActivityAchievement, ActivityDay, ActivitySource, buildActivity } from "../activity";
import { EmuchievementsState } from "../hooks/achievementsContext";
import { format, useTranslations } from "../useTranslations";
import { PanelBoundary, RemoteImage, steamLocale, useCachedGame } from "./gamePagePanel";

const styles: Record<string, CSSProperties> = {
	panel: { display: "flex", flexDirection: "column", gap: "24px", padding: "16px 24px 24px" },
	header: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "8px" },
	heading: { fontSize: "16px", lineHeight: "20px", fontWeight: 700, color: "#fff" },
	count: { fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	next: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "12px" },
	card: { display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "4px", padding: "12px 10px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	cardTop: { display: "flex", gap: "12px" },
	items: { display: "flex", flexDirection: "column", gap: "4px" },
	row: { display: "flex", alignItems: "center", gap: "16px", padding: "10px 16px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.25)" },
	badge: { width: "48px", height: "48px", borderRadius: "4px", flexShrink: 0 },
	body: { flex: 1, minWidth: 0 },
	title: { fontSize: "14px", lineHeight: "20px", color: "#fff", overflowWrap: "anywhere" },
	text: { fontSize: "12px", lineHeight: "16px", color: "#8b929a", overflowWrap: "anywhere" },
	side: { flexShrink: 0, textAlign: "right", fontSize: "12px", lineHeight: "16px", color: "#8b929a" },
	time: { fontSize: "14px", lineHeight: "20px", color: "#dcdedf" },
};

function useFacts(): (achievement: ActivityAchievement) => string
{
	const t = useTranslations();
	return ({ points, percent }) => [
		points && format(t("activityPoints"), points),
		percent && format(t("activityPlayers"), percent),
	].filter(Boolean).join(" · ");
}

const NextAchievements: VFC<{ achievements: ActivityAchievement[]; onOpen(): void; }> = ({ achievements, onOpen }) =>
{
	const t = useTranslations();
	const facts = useFacts();
	return (
		<div>
			<div style={styles.header}>
				<div style={styles.heading}>{t("activityNext")}</div>
			</div>
			<Focusable flow-children="row" style={styles.next}>
				{achievements.map((achievement) => (
					<Focusable key={achievement.key} style={styles.card} onActivate={onOpen} onOKActionDescription={t("activityOpenAchievements")}>
						<div style={styles.cardTop}>
							{achievement.badge && <RemoteImage src={achievement.badge} style={styles.badge} />}
							<div style={styles.body}>
								<div style={styles.title}>{achievement.title}</div>
								<div style={styles.text}>{achievement.description}</div>
							</div>
						</div>
						<div style={styles.text}>{facts(achievement)}</div>
					</Focusable>
				))}
			</Focusable>
		</div>
	);
};

const Day: VFC<{ day: ActivityDay; onOpen(): void; }> = ({ day, onOpen }) =>
{
	const t = useTranslations();
	const facts = useFacts();
	return (
		<div>
			<div style={styles.header}>
				<div style={styles.heading}>{day.title}</div>
				<div style={styles.count}>{format(t("activityAchievementCount"), day.achievements)}</div>
			</div>
			<div style={styles.items}>
				{day.items.map((item) => item.kind === "achievement" && (
					<Focusable key={item.key} style={styles.row} onActivate={onOpen} onOKActionDescription={t("activityOpenAchievements")}>
						{item.badge && <RemoteImage src={item.badge} style={styles.badge} />}
						<div style={styles.body}>
							<div style={styles.title}>{item.title}</div>
							<div style={styles.text}>{item.description}</div>
						</div>
						<div style={styles.side}>
							<div style={styles.time}>{item.time}</div>
							<div>{facts(item)}</div>
							{item.hardcore && <div>{t("gameInfoHardcore")}</div>}
						</div>
					</Focusable>
				))}
			</div>
		</div>
	);
};

const ActivityView: VFC<{ activity: Activity; onOpen(): void; }> = ({ activity, onOpen }) => (
	<Focusable style={styles.panel}>
		{activity.next.length > 0 && <NextAchievements achievements={activity.next} onOpen={onOpen} />}
		{activity.days.map((day) => <Day key={day.key} day={day} onOpen={onOpen} />)}
	</Focusable>
);

const ActivityContent: VFC<{ appId: number; state: EmuchievementsState; }> = ({ appId, state }) =>
{
	const enabled = state.settings.general.activity !== false;
	const game = useCachedGame<ActivitySource>(appId, state, enabled);
	const activity = enabled ? buildActivity(game, [], steamLocale()) : undefined;
	const openAchievements = () => Navigation.Navigate(`/library/app/${appId}/achievements/my/individual`);
	return activity ? <ActivityView activity={activity} onOpen={openAchievements} /> : null;
};

export const ActivityPanel: VFC<{ appId: number; state: EmuchievementsState; onError(error: unknown): void; }> = ({ onError, ...props }) => (
	<PanelBoundary onError={onError}>
		<ActivityContent {...props} />
	</PanelBoundary>
);
