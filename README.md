# Emuchievements Plus

A [Decky Loader](https://decky.xyz) plugin that shows [RetroAchievements](https://retroachievements.org) data on the game pages of emulated games on the Steam Deck. It is a fork of [Emuchievements](https://github.com/EmuDeck/Emuchievements).

## Features

The plugin keeps the features of Emuchievements and extends four tabs of the game page:

| Tab | Emuchievements | Emuchievements Plus |
|---|---|---|
| Your Stuff | Steam's achievements block | Award, points, playtime, achievements by mode (hardcore and casual), rarest achievements, comparison with other players |
| Activity | Empty | Achievements and leaderboard records by day, suggested achievements |
| Community | Empty | Latest masters, best scores and comments |
| Game Info | Steam's note for non-Steam games | Game details, playtime stats, screenshots and supported hashes |

Each of these additions can be turned off in the settings.

### Your Stuff

![Your Stuff tab with the progress in a game, its achievements by mode and the achievement distribution](assets/screenshots/your-stuff.png)

### Activity

![Activity tab with suggested achievements and earned achievements by day](assets/screenshots/activity.png)

### Community

![Community tab with the latest masters and comments](assets/screenshots/community.png)

### Game Info

![Game Info tab with game details, playtime stats and screenshots](assets/screenshots/game-info.png)

## Installation

1. If the original Emuchievements is installed, disable it in Decky under **Settings → Plugins**. The two plugins cannot be enabled together.
2. In Decky, turn on **Settings → General → Developer mode**.
3. Open **Settings → Developer**, enter this address in **Install Plugin from URL** and select **Install**:

   ```
   https://github.com/MrKiirya/Emuchievements-Plus/releases/latest/download/EmuchievementsPlus.zip
   ```

4. Open the plugin, go to **Settings → RetroAchievements** and enter your username and web API key from your [RetroAchievements settings](https://retroachievements.org/settings).

To update, repeat step 3. Your settings are kept.

## Build

Requires Node.js 18 and pnpm 9.

```bash
git clone --recursive https://github.com/MrKiirya/Emuchievements-Plus.git
cd Emuchievements-Plus
pnpm install
pnpm test
pnpm build
```

The ROM hasher in `backend/` is built separately with Docker, see [main.yml](.github/workflows/main.yml).

## Credits and license

Emuchievements was created by Witherking25 "Kernel Panic" and is part of the EmuDeck project, with contributions from mrosenbergtech, AurorusFur, MusicMinchas and others. [FORK.md](FORK.md) lists the changes made in this fork.

Licensed under the [GNU General Public License v3.0](LICENSE). Notices for bundled components are in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).
