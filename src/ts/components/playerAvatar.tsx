import { CSSProperties, useState, VFC } from "react";
import { RemoteImage } from "./gamePagePanel";

const AVATARS = "https://media.retroachievements.org/UserPic/";

const styles: Record<string, CSSProperties> = {
	avatar: {
		flexShrink: 0, width: "32px", height: "32px", borderRadius: "4px", overflow: "hidden",
		display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255, 255, 255, 0.1)", color: "#dcdedf", fontSize: "16px",
	},
	image: { display: "block", width: "100%", height: "100%" },
};

/** The avatar is stored under the original username, so it can be unavailable for a renamed account. */
export const PlayerAvatar: VFC<{ name: string; style?: CSSProperties; }> = ({ name, style }) =>
{
	const [failed, setFailed] = useState(false);
	return (
		<div style={{ ...styles.avatar, ...style }}>
			{failed ? Array.from(name)[0].toUpperCase() : <RemoteImage src={`${AVATARS}${encodeURIComponent(name)}.png`} style={styles.image} onFailed={() => setFailed(true)} />}
		</div>
	);
};
