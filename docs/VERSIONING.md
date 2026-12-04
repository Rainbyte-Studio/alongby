# Versioning

Alongby uses [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`). **Every change merged to `main` gets a new version.**

## Where the version lives

| Place | What |
|---|---|
| `package.json` → `version` | **Single source of truth.** `package-lock.json` must match. |
| `CHANGELOG.md` | One `## [x.y.z] - YYYY-MM-DD` section per version. |
| `src/config/version.ts` | `APP_VERSION`, imported by the web app and bundled into the Cloud Functions. |
| App footer | `vX.Y.Z`. Hover shows the commit and build date (injected by Vite; the commit is empty when the build environment has no git, e.g. AI Studio). |
| `auditEvents` (written by Cloud Functions) | `appVersion` field: the functions version that made the change. |
| Project docs (claude.ai) | Every doc header shows the current version. |

## Which number to bump

Before 1.0.0 (private beta):

| Change | Bump | Examples |
|---|---|---|
| New feature or user-visible behaviour | **MINOR** (0.x.0) | new page, new workflow, new AI feature |
| Fix, copy change, docs, refactor, config | **PATCH** (0.x.y) | bug fix, wording, documentation |
| Breaking change to data, rules or contracts | **MINOR** plus a note under `### Breaking` | field renamed, workflow removed |

**1.0.0** marks public launch (payments and production e-signatures live). After that: MAJOR for breaking changes, MINOR for features, PATCH for fixes.

## How to release a change

1. In the pull request, bump the version: `npm version patch --no-git-tag-version` (or `minor`). This updates `package.json` and `package-lock.json` together.
2. Add a section at the top of `CHANGELOG.md`: `## [x.y.z] - YYYY-MM-DD`, with `Added` / `Changed` / `Fixed` / `Security` / `Docs` / `Breaking` as needed. Say what needs deploying.
3. CI ("Version and changelog") fails unless the version is higher than on `main` and the changelog section exists. Check locally with `npm run version:check`.
4. After merge, deploy what changed (functions, rules, AI Studio publish). The footer and the audit events then show the new version.
5. Update the version in the project docs (PROJECT_STATUS change log and doc headers).

Two pull requests open at the same time may claim the same version. The second one to merge must bump again; CI flags this once its branch is updated with `main`.

## History

Versions 0.1.0–0.9.3 were assigned on 2026-12-04 to the pull requests already merged (#7–#21), so the changelog covers the whole remediation plan. 0.10.0 introduced this system.
