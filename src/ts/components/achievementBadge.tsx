/** Appearance of the RetroAchievements modes and awards, shared by the panels. */
import { VFC } from "react";
import { FaFlag, FaMedal } from "react-icons/fa";
import { AchievementSummary } from "../achievement";
import { AwardKind } from "../award";
import { useTranslations } from "../useTranslations";
import { RemoteImage } from "./gamePagePanel";

/** RetroAchievements marks hardcore with gold too. */
export const MODE_COLORS = { hardcore: "#f5b83d", casual: "#4f9fe8" };

const MISSING_COLOR = "#8b929a";

export const AWARDS: Record<AwardKind, { label: Parameters<ReturnType<typeof useTranslations>>[0]; color: string; }> = {
	mastered: { label: "awardMastered", color: MODE_COLORS.hardcore },
	completed: { label: "awardCompleted", color: MODE_COLORS.casual },
	"beaten-hardcore": { label: "awardBeatenHardcore", color: MODE_COLORS.hardcore },
	beaten: { label: "awardBeaten", color: MODE_COLORS.casual },
};

export const AwardIcon: VFC<{ award?: AwardKind; size: number; }> = ({ award, size }) =>
{
	const Icon = award === "mastered" || award === "completed" ? FaMedal : FaFlag;
	return <Icon size={size} color={award ? AWARDS[award].color : MISSING_COLOR} style={{ flexShrink: 0 }} />;
};

/** The frame shows the mode. A locked achievement has no frame. */
export const AchievementBadge: VFC<{ achievement: AchievementSummary; size: number; }> = ({ achievement: { badge, mode }, size }) => (
	<div style={{
		width: `${size}px`,
		height: `${size}px`,
		flexShrink: 0,
		boxSizing: "border-box",
		overflow: "hidden",
		borderRadius: "4px",
		border: mode && `${size > 40 ? 3 : 2}px solid ${MODE_COLORS[mode]}`,
	}}>
		{badge && <RemoteImage src={badge} style={{ display: "block", width: "100%", height: "100%" }} />}
	</div>
);
