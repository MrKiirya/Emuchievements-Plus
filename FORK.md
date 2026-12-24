# Differences from upstream

Upstream: [EmuDeck/Emuchievements](https://github.com/EmuDeck/Emuchievements).
Based on commit `2c5e3a4` (2.4.1) of [EmuDeck/Emuchievements#83](https://github.com/EmuDeck/Emuchievements/pull/83), which adds support for the Steam client released on 16 December 2026 and was not merged when the fork was made.
Modified by MrKiirya since December 2026.

| Difference | Where | Upstream status |
|---|---|---|
| Separate name, plugin folder, page routes and user agent | `plugin.json`, `package.json`, `main.py`, `src/py/main.py`, `src/ts/AchievementsManager.ts`, `src/ts/index.tsx`, `src/ts/components/emuchievementsComponent.tsx`, localisation titles, CI packaging | fork only |
| The old settings file is not migrated, because it belongs to the original | `main.py`, `src/py/main.py` | fork only |

## Branches

- `main`: Emuchievements Plus.
- `feat/*`, `fix/*`: work in progress.
- `upstream-pr/*`: a single change without the fork's name, meant for upstream.

## Versions

`<upstream version>-plus.<number>`, for example `2.4.1-plus.1`.
