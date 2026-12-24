# Emuchievements Plus

A fork of [Emuchievements](https://github.com/EmuDeck/Emuchievements), the Decky Loader plugin that shows RetroAchievements progress on the Steam Deck. Steam leaves most tabs on the pages of emulated games empty. The fork fills them with data from RetroAchievements.

## Roadmap

| Tab of the game page | Emuchievements | Emuchievements Plus | Status |
|---|---|---|---|
| Game Info | Steam's note about non-Steam games | about the game: box art, developer, publisher, genre, release date, playtime stats, supported hashes | planned |
| Your Stuff | achievements | your progress: playtime, points, rank and award above the achievements | planned |
| Activity | empty | your history: achievements by the date you earned them | planned |
| Community | empty | other players: high scores, latest masteries, leaderboards, comments | planned |

- All data comes from RetroAchievements, and data it does not provide is omitted.
- Achievements keep working as in the original.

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
