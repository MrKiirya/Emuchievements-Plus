# Emuchievements Plus

A fork of [Emuchievements](https://github.com/EmuDeck/Emuchievements), the Decky Loader plugin that shows RetroAchievements progress on the Steam Deck. Steam leaves most tabs on the pages of emulated games empty. The fork fills them with data from RetroAchievements.

## Roadmap

| Tab of the game page | Emuchievements | Emuchievements Plus | Status |
|---|---|---|---|
| Game Info | Steam's note about non-Steam games | about the game: box art, platform, developer, publisher, genre, release date, achievements, points and players, playtime stats, screenshots, supported hashes | done |
| Your Stuff | achievements | your progress: award, points, achievements by mode, and how you compare with other players | done |
| Activity | empty | your history: three suggested achievements, then achievements and leaderboard records by date | done |
| Community | empty | other players: latest masters, best scores and comments | leaderboards planned |

- All data comes from RetroAchievements, and data it does not provide is omitted.
- Achievements keep working as in the original.

### Game Info

- It uses the game data the plugin already downloads for achievements. Playtime stats, hashes and the distribution in Your Stuff take four more requests, made only when one of the two tabs is opened and cached for a week.
- Games that are not matched to RetroAchievements, or have no achievements there, keep Steam's own tab.
- It can be turned off in **Settings → General → Show in Game Info Tab**.
- Tested on a Steam Deck with SteamOS 3.9 and Decky 4.0.

### Activity

- Achievements come from the data that is already cached. Records take one more request, made when the tab is opened at most every ten minutes and again after playing.
- A day with more than four achievements starts with its three rarest. The others open in place.
- Selecting an achievement opens Steam's list at that achievement, and Back returns to it in the feed.
- Gold frames mean hardcore, blue ones casual. The highest award is listed on the day it was received.
- A record is listed on the day it last improved, with its current rank. RetroAchievements does not keep older results.
- It can be turned off in **Settings → General → Show in Activity Tab**.
- Tested on a Steam Deck with SteamOS 3.9 and Decky 4.0, moving through the feed with key presses.

### Your Stuff

- It replaces Steam's achievements block. Media and notes stay as they are.
- A gold frame means hardcore, a blue one casual. Achievements earned in casual only are listed to be repeated in hardcore, because "Mastered" needs all of them.
- The distribution shows the number of players by achievements earned, in gold for hardcore and in blue for casual. A line marks your position. RetroAchievements counts the modes separately, so a player who used both is in both. It is left out when the game has few players.
- The rest comes from data that is already cached. "Beaten" is reported by RetroAchievements, and a game cached by an older version shows it after its next update.
- It can be turned off in **Settings → General → Show in Your Stuff Tab**, which brings Steam's block back.

### Community

- **Latest Masters** shows who mastered the game last. If there are fewer than three, the best scores are shown as well. Both count hardcore only.
- Players take one or two requests, at most once an hour, and are stored like the comments.
- Comments come from the RetroAchievements page of the game, the newest first. They are read-only, because the API cannot post comments.
- They are requested when the tab is opened, at most once an hour. **Refresh** loads comments and players at once and is then unavailable for 30 seconds. If that fails, the stored comments stay.
- The newest hundred are stored. Older ones are loaded in the tab, a hundred per request.
- A long comment opens in place, in parts that can be selected one after another. Comments are shown as plain text, so links do not open.
- It can be turned off in **Settings → General → Show in Community Tab**.
- Tested on a Steam Deck with SteamOS 3.9 and Decky 4.0, moving through the comments with the gamepad.

[FORK.md](FORK.md) lists the differences from the original and what the fork is based on.

## Using it next to the original

Both plugins change the same game page, so keep only one of them enabled in Decky's settings. The fork has its own settings and cache: log in to RetroAchievements again after installing it.

## Building

```bash
git clone --recursive https://github.com/MrKiirya/Emuchievements-Plus.git
pnpm i       # Installs dependencies
pnpm build   # Builds the plugin (production)
pnpm dev     # Builds the plugin (development mode)
pnpm watch   # Builds and watches for changes
pnpm test    # Runs the unit tests
```

CI uses Node 18 and pnpm 9. The ROM hasher in `backend/` is built separately with Docker, see `.github/workflows/main.yml`.

## Translation

Translations of the original are managed on [Crowdin](https://crowdin.com/project/emuchievements). Strings added by this fork are written in English.

## Credits and license

Emuchievements was created by Witherking25 "Kernel Panic" and is part of the EmuDeck project, with contributions from mrosenbergtech, AurorusFur, MusicMinchas and others.

This project is licensed under the [GNU General Public License v3.0](LICENSE), like the original. Notices for bundled components are in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).
