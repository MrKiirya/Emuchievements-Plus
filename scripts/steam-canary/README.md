# Steam client check

The plugin adds its panels to Steam's own interface, which has no public API. A client update can rename a part that the plugin uses, and the panels then disappear without an error. This check looks for those parts in the current Steam Deck clients, stable and beta.

## How it works

The workflow `Steam client check` runs every Monday and can be started manually in the Actions tab.

1. It reads the public client manifests and downloads the archive with the interface.
2. It compares the archive with the size and checksum in the manifest and unpacks it into a temporary folder. The files are deleted after the check and are never stored in the repository, an artifact or a cache.
3. It searches the scripts for the parts listed in [`markers.mjs`](markers.mjs).

| Result | Run | Issue |
|---|---|---|
| All required parts found | passes | an open one is closed |
| A required part is missing | fails | one issue is opened or updated |
| A client could not be downloaded or read | fails | not changed |

Parts marked as optional are only listed in the summary of the run.

## What it does not detect

It finds renamed and removed parts. It does not detect changes in layout or gamepad focus, nor a changed order of calls or changed behaviour behind the same names. A part that is found can still work differently. The search depends on the form of the minified code, so a new bundler can cause a false warning.

## After a warning

1. Find the missing part in the plugin and check the feature on a client of that version.
2. If the feature works, correct the pattern in `markers.mjs`. If not, update the plugin and the marker together.
3. Start the workflow manually on `main`. The issue is closed when all parts are found.

Markers have to be updated when the plugin starts or stops using a part of Steam.

## Schedule

GitHub disables scheduled workflows in public repositories after 60 days without activity. The workflow can be enabled again in the Actions tab.

## Local use

```
node scripts/steam-canary/check.mjs
```

It requires Node.js 18 or newer and `unzip`, and downloads about 90 MB.
