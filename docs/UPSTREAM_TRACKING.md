# Upstream Tracking Policy

## Purpose

Track `yuhuan-dev/antigravity-usage-monitor` without allowing upstream changes to overwrite the Thai fork's security work, Thai-first behavior, or fork-specific documentation.

## Remote and baseline

- Fork: `TheerasakPing/antigravity-usage-monitor-th`
- Upstream: `yuhuan-dev/antigravity-usage-monitor`
- Tracked upstream branch: `upstream/main`
- Integration target: `work/thai-foundation`
- Initial local HEAD: `b4237c718d47fbd04ec483eda0db321736b46580`
- Initial upstream/main: `7527a52776257a0eb419535c57862b0cbed9c3c7` (v1.5.9)
- Initial merge base: `41b69a14d12dd53c2790d638d0f1ca80ed41ca2b`
- Initial divergence: fork-only 20 commits; upstream-only 19 commits.

These hashes are an audit baseline, not permanent configuration. The monitor always resolves current refs.

## Ownership model

| Ownership | Examples | Integration rule |
|---|---|---|
| Upstream-owned | Features and fixes with no local edits | Accept through reviewed integration |
| Thai-owned | `sidecars/panel/src/i18n/th-TH.js`, `README.th.md`, Thai-specific docs/tests | Preserve and update intentionally |
| Security-owned | `sidecars/panel/backend/update-archive-security.mjs`, `update-filesystem-transaction.mjs`, `update-zip-validator.mjs`, security tests and release-integrity evidence | Require explicit security review; never auto-resolve conflicts |
| Shared / sensitive | `app.js`, `index.html`, `build-bundle.mjs`, `settings-schema.mjs`, `plugin-updater.mjs`, `standalone-server.mjs`, `account-keyring-store.mjs`, `account-vault-crypto.mjs`, `settings-normalization.mjs`, `src/i18n/index.js`, CI and overlapping tests | Review both sides and run targeted plus full tests |

The list is deliberately conservative. A file can change ownership as the fork evolves; update this registry with each accepted integration.

## Automation behavior

1. Fetch `upstream/main` and the configured fork target branch.
2. Calculate merge-base, divergence, upstream commits, changed paths and overlap paths.
3. Publish Markdown and JSON reports as a GitHub Actions artifact and job summary.
4. Do not merge, rebase, cherry-pick, push, translate, create branches, or open PRs in the monitor phase.
5. Any overlapping path is marked for review. Security-sensitive changes always require human approval.

## Schedule and activation

`upstream-monitor.yml` checks every six hours at minute 17 UTC and supports manual dispatch. GitHub scheduled workflows run from the repository's default branch. Until this workflow is present on the fork's default branch, use `workflow_dispatch` on the branch containing this file; the recurring schedule becomes active only after the workflow is accepted into the default branch.

## Required gates before enabling automatic integration

- Ownership registry reviewed and current.
- Conflict detection tested against divergent local/upstream commits.
- Security-sensitive overlap review documented.
- Existing CI and localization tests pass.
- Integration branch is separate from `main`.
- No bot auto-merge to `main`; no force push.
