# dsh-git-card

See the Git status of your current workspace right inside a DeepSeek Harness (DSH) conversation, built for the current DSH Web client and Cordis plugin APIs.

[中文](./README.md) · [MIT License](./LICENSE)

![dsh-git-card preview: branch mark and status card](./assets/preview.svg)

## Features

- **Composer badge** — shows the current branch and number of uncommitted changes at the left of the message composer, with visual hints for conflicts and in-progress Git operations. Hidden when the session workspace is not a Git repository.
- **Session-list status** — mirrors useful Git status on the matching row in the sidebar so you can scan several working copies at a glance.
- **Status detail popover** — hover the badge or sidebar status to open it, move into it, click to pin, and press `Esc` to close. It shows:
  - repository name, current branch, upstream branch, and synced / ahead / behind / gone state;
  - an in-progress merge, rebase, cherry-pick, revert, `am`, or bisect;
  - counts and file lists for staged, unstaged, untracked, and conflicted entries;
  - the latest 8 commits and latest 5 stashes;
  - last-updated time, a manual refresh button, and automatic refresh while open.
- **Edge cases** — detached HEAD, an unborn branch, and linked worktrees are supported. Each file bucket lists up to 80 entries and marks the list when output is truncated.
- **Chinese and English UI**, plus reduced-motion support. Badges, sidebar rows, and the open popover refresh on an interval or when the page regains focus; polling pauses while the page is hidden.

![DSH conversation UI: the Git status badge in the composer and its open status detail popover](assets/screenshots/session-overview.png)

> Screenshot from a running DSH conversation: the badge in the bottom composer toolbar shows the current branch and change count, with the status detail popover open above it; the sample repository is `town`.

## Installation

This release targets **DSH `^0.4.0-rc.1`**, declared in `engines.dsh`. It has no third-party runtime dependencies and needs a working `git` executable on `PATH`.

### From npm

Install `dsh-git-card` in DSH's plugin manager, or run:

```powershell
dsh plugin add dsh-git-card
```

If the package was just published and a directory has not picked it up yet, pin the version:

```powershell
dsh plugin add dsh-git-card@1.0.3
```

If the desktop UI does not update immediately after enabling the plugin, press `F5`. Open a session whose workspace is inside a Git repository; the badge should appear in the composer and on the session row.

### From source

This repository is a self-contained DSH bundle: the `dsh.bundle` entry in `package.json` points to `cordis.patch.yml`. Clone it, then optionally run the tests:

```powershell
git clone https://github.com/luzhenxing/dsh-git-card.git
cd dsh-git-card
npm test
```

Install this directory as a local bundle in DSH's plugin manager, enable it, and reload the page.

## What it reads and privacy

- The plugin calls **local, read-only `git` queries** against the current session's working directory (`rev-parse`, `status`, `log`, `stash list`, plus `.git` marker files for in-progress operations). It never runs `fetch`, `pull`, `push`, stage, commit, or any workspace write; it makes no external network requests and includes no telemetry.
- Ahead/behind counts come from tracking refs already stored in your local repository. The plugin **does not contact remotes**. Run `git fetch` yourself if you want fresh remote state.
- Git runs with optional locks and terminal prompts disabled (`GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`) and unsets environment variables such as `GIT_DIR` that could redirect the repository.
- The `/git-status/api` route is limited to DSH's local owner. Guest or anonymous callers receive `403`. Only `GET` is accepted and the session id is validated.
- Only Git metadata is returned to the current DSH client. File contents and conversation contents are neither read nor uploaded.

## Verification scope

- Service and route tests use temporary real Git repositories to cover branches, Unicode and spaced paths, renames, staged / unstaged / untracked buckets, merge conflicts, stashes, detached HEAD, ahead/behind/upstream-gone state, and linked worktrees.
- Client tests cover registration and cleanup of all four slots, keeping the popover open when the pointer enters it, cancelling a pending close on quick re-entry, and first-frame popover anchoring.
- The UI was exercised in the real DSH `0.3.0-rc.5` desktop app on Windows with the dark theme: composer badge, sidebar status, popover, hover and pin, `Esc`, and manual refresh. The public npm release `1.0.1` was also installed in an isolated directory and verified: the server entry imported, status parsing passed, and the client passed its syntax check. `1.0.2` is a documentation and screenshot refresh of the same plugin code. `1.0.3` updates the DSH `0.4.0-rc.1` compatibility declaration and the re-verification notes.
- Re-checked after the upgrade on DSH `0.4.0-rc.1` desktop on Windows with the dark theme: the reloaded plugin registered all four client slots as active; the composer showed the branch and change-count badge, the sidebar session row showed branch status, and the detail popover showed upstream, staged / unstaged / untracked / conflicted counts, changed files, and recent commits. All 14 `npm test` cases passed. Hover and pin, `Esc`, and manual refresh were not re-tested individually on this release.
- Not separately verified: light-theme visual polish, other operating systems, or other DSH releases. Future DSH changes to client slots or web routes may require an update.

## Development

```powershell
# Run the offline test suite
npm test

# Inspect what will be included in the npm package (does not publish)
npm pack --dry-run

# Build a local tarball for install verification
npm pack
```

Layout:

- `index.js` — server entry: `/git-status/api`, session directory resolution, caching.
- `git-core.js` — read-only Git collection, porcelain v2 parsing, and safety limits.
- `client.js` — composer badge, sidebar status, and detail popover.
- `cordis.patch.yml`, `package.json` — DSH bundle and plugin metadata.
- `locale/` — Chinese/English UI strings and plugin detail copy.
- `assets/`, `docs/`, `screenshots.json` — store icon, preview, detail artwork, and screenshot manifest.
- `test/git-status.test.mjs` — service, route, and client regression tests.

## License

[MIT](./LICENSE) © 2026 LuZhenXing
