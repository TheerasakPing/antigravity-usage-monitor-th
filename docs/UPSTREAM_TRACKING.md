# Upstream Tracking Policy

## Purpose

Track `yuhuan-dev/antigravity-usage-monitor` without allowing upstream changes to overwrite the Thai fork's security work, Thai-first behavior, or fork-specific documentation.

## Remote and baseline

- Fork: `TheerasakPing/antigravity-usage-monitor-th`
- Upstream: `yuhuan-dev/antigravity-usage-monitor`
- Stable tracking branch: `upstream/main`
- Release tracking branch: latest semantic-version branch matching `upstream/release/v*` (monitor-only until reviewed)
- Integration target: `work/thai-foundation`
- Initial local HEAD: `b4237c718d47fbd04ec483eda0db321736b46580`
- Initial upstream/main: `7527a52776257a0eb419535c57862b0cbed9c3c7` (v1.5.9)
- Initial merge base: `41b69a14d12dd53c2790d638d0f1ca80ed41ca2b`
- Initial divergence: fork-only 20 commits; upstream-only 19 commits.

These hashes are an audit baseline, not permanent configuration. The monitor always resolves current refs.

## Release-channel discovery (2026-12-06)

- Latest upstream release branch found: `upstream/release/v1.6.0`
- Branch HEAD: `5e4966c466c704e0815bf6ce9e97ca22376fd67b` (`v1.6.0`, 2026-12-06)
- Relative to the initial fork HEAD: fork-only 21 commits; release-only 34 commits; 404 changed paths; 21 overlapping paths.
- The release branch contains substantial changes including backend modularization, session scan streaming/virtualization, structure customization, Remote-WSL support, symlink-safe path resolution, and safety-monitor fixes.
- This branch is monitored separately from `main`; it is not automatically treated as stable or merged.

## Ownership model

| Ownership | Examples | Integration rule |
|---|---|---|
| Upstream-owned | Features and fixes with no local edits | Accept through reviewed integration |
| Thai-owned | `sidecars/panel/src/i18n/th-TH.js`, `README.th.md`, Thai-specific docs/tests | Preserve and update intentionally |
| Security-owned | `sidecars/panel/backend/update-archive-security.mjs`, `update-filesystem-transaction.mjs`, `update-zip-validator.mjs`, security tests and release-integrity evidence | Require explicit security review; never auto-resolve conflicts |
| Shared / sensitive | `app.js`, `index.html`, `build-bundle.mjs`, `settings-schema.mjs`, `plugin-updater.mjs`, `standalone-server.mjs`, `account-keyring-store.mjs`, `account-vault-crypto.mjs`, `settings-normalization.mjs`, `src/i18n/index.js`, CI and overlapping tests | Review both sides and run targeted plus full tests |

The list is deliberately conservative. A file can change ownership as the fork evolves; update this registry with each accepted integration.

## Automation behavior

1. Fetch `upstream/main`, all `upstream/release/*` branches, and the configured fork target branch.
2. Analyze `upstream/main` and the highest semantic-version `upstream/release/v*` branch as separate channels.
3. Calculate merge-base, divergence, upstream commits, changed paths and overlap paths independently for each channel.
4. Generate a Host Thai translation work queue from the newest upstream catalog and publish it as a separate artifact; this is task extraction, not automatic translation.
5. Publish separate Markdown and JSON upstream reports as GitHub Actions artifacts and job summaries.
6. Do not merge, rebase, cherry-pick, push, translate, create branches, or open PRs in the monitor phase.
7. Any overlapping path is marked for review. Security-sensitive changes always require human approval.

## Schedule and activation

`upstream-monitor.yml` is configured to check every six hours at minute 17 UTC and supports manual dispatch. GitHub requires the workflow file to exist on the repository default branch before either scheduled or manual dispatch can be activated. It is currently on `work/thai-foundation` and `integration/upstream-v1.6.0`; because `main` is protected from automatic changes, GitHub-hosted scheduling remains pending approval to add the workflow to the default branch. The same inspection script can be run locally in the meantime.

## Required gates before enabling automatic integration

- Ownership registry reviewed and current.
- Conflict detection tested against divergent local/upstream commits.
- Security-sensitive overlap review documented.
- Existing CI and localization tests pass.
- Integration branch is separate from `main`.
- No bot auto-merge to `main`; no force push.

## Host Thai translation automation

After a successful Upstream Monitor run, `host-thai-translation.yml` fetches the latest upstream release catalog, builds the missing Thai queue, restores the previous progress artifact, and drafts the next bounded batch when provider settings are configured. Drafts and progress are retained as 90-day artifacts. The workflow never approves, commits, merges, or publishes a Host Thai pack. Provider configuration requires `TRANSLATION_API_KEY` secret plus `TRANSLATION_API_BASE_URL` and `TRANSLATION_MODEL` repository variables.
