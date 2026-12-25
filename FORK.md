# Differences from upstream

Upstream: [EmuDeck/Emuchievements](https://github.com/EmuDeck/Emuchievements).
Based on commit `2c5e3a4` (2.4.1) of [EmuDeck/Emuchievements#83](https://github.com/EmuDeck/Emuchievements/pull/83), which adds support for the Steam client released on 16 December 2026 and was not merged when the fork was made.
Modified by MrKiirya since December 2026.

| Difference | Where | Upstream status |
|---|---|---|
| Game Info tab filled with RetroAchievements data, with a setting to turn it off | `src/ts/format.ts`, `src/ts/gameInfo.ts`, `src/ts/gameDetails.ts`, `src/ts/GameDataLoader.ts`, `src/ts/GameDetailsLoader.ts`, `src/ts/deckyGameDataSource.ts`, `src/ts/GamePageTabs.tsx`, `src/ts/components/gamePagePanel.tsx`, `src/ts/components/gameInfoPanel.tsx`, `src/ts/shortcutNote.ts`, cache methods in `main.py` and `src/py/main.py` | not proposed yet |
| Activity tab with achievements and leaderboard records by date, with a setting to turn it off | `src/ts/activity.ts`, `src/ts/gameRecords.ts`, `src/ts/GameRecordsLoader.ts`, `src/ts/achievementList.ts`, `src/ts/holdFocus.ts`, `src/ts/components/activityPanel.tsx`, based on the Game Info tab | not proposed yet |
| Achievements block in Your Stuff with hardcore and casual listed separately, with a setting to turn it off. The request for a game also returns the award | `src/ts/achievement.ts`, `src/ts/award.ts`, `src/ts/progress.ts`, `src/ts/components/yourStuffPanel.tsx`, `src/ts/components/achievementBadge.tsx`, `src/ts/components/achievementLink.ts`, `src/ts/AchievementsManager.ts`, based on the other tabs | not proposed yet |
| Distribution of players by achievements in Your Stuff | `src/ts/distribution.ts`, `src/ts/gameDetails.ts`, `src/ts/GameDetailsLoader.ts`, `src/ts/components/distributionChart.tsx`, `src/ts/components/yourStuffPanel.tsx`, based on the other tabs | not proposed yet |
| Community tab with the comments on a game and a refresh button, with a setting to turn it off | `src/ts/comments.ts`, `src/ts/GameCommentsLoader.ts`, `src/ts/GameDataLoader.ts`, `src/ts/components/communityPanel.tsx`, cache methods in `main.py` and `src/py/main.py`, based on the other tabs | not proposed yet |
| Latest masters and best scores in Community | `src/ts/players.ts`, `src/ts/GamePlayersLoader.ts`, `src/ts/components/playersBlock.tsx`, `src/ts/components/playerAvatar.tsx`, `src/ts/components/communityPanel.tsx`, cache methods in `main.py` and `src/py/main.py`, based on the comments | not proposed yet |
| Hook that adds the panels to the tabs of the game page, their settings and wiring | `src/ts/RoutePatches.tsx`, `src/ts/index.tsx`, `src/ts/settings.ts`, `src/ts/components/settingsComponent.tsx` | not proposed yet |
| Release date is no longer lost when a RetroAchievements response is read | `src/ts/Mappers.ts` | not proposed yet |
| Translations of the new strings | `src/ts/localisation/` | not proposed yet |
| Latin American Spanish is no longer shown in English | `src/ts/useTranslations.ts` | not proposed yet |
| Plugin pages stay available after an update without a restart of Steam | `src/ts/unmount.ts`, `src/ts/System.ts` | not proposed yet |
| Unit tests (`pnpm test`) | `tests/`, `tsconfig.test.json` | not proposed yet |
| Separate name, plugin folder, page routes and user agent | `plugin.json`, `package.json`, `main.py`, `src/py/main.py`, `src/ts/AchievementsManager.ts`, `src/ts/index.tsx`, `src/ts/components/emuchievementsComponent.tsx`, localisation titles, CI packaging | fork only |
| Releases take their version from `package.json` | `.github/workflows/release.yml` | fork only |
| Weekly check of the Steam client for the parts of its interface that the plugin uses | `.github/workflows/steam-canary.yml`, `scripts/steam-canary/`, `tests/steamCanary.test.mjs` | fork only |
| The old settings file is not migrated, because it belongs to the original | `main.py`, `src/py/main.py` | fork only |

## Branches

- `main`: Emuchievements Plus.
- `feat/*`, `fix/*`: work in progress.
- `upstream-pr/*`: a single change without the fork's name, meant for upstream.

## Versions

The fork has its own version numbers, starting with 1.0.0. The upstream version it is based on is given above.
