# Changelog

All notable changes to Alongby. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/). The rules are in [docs/VERSIONING.md](docs/VERSIONING.md).

Every change merged to `main` gets a new version and a section here (CI enforces this). The current version is shown in the app footer.

Entries up to 0.9.3 were reconstructed on 2026-12-04 from the merged pull requests. Each entry says what was deployed and when.

## [0.10.1] - 2026-12-05

### Added
- Favicon (`favicon.ico`, theme-aware `favicon.svg`), Apple touch icon, PWA icons (192, 512, maskable) and `site.webmanifest`, using the new monochrome Lobster "a" icon. Linked from `index.html`.

## [0.10.0] - 2026-12-04

### Added
- Versioning system. The version in `package.json` is the single source of truth. It is shown in the app footer (hover for commit and build date) and stamped on every server-written audit event (`appVersion`).
- `CHANGELOG.md`, `docs/VERSIONING.md` and a CI job ("Version and changelog") that requires a higher version and a changelog entry on every pull request.

## [0.9.3] - 2026-12-04

### Fixed
- `generateContract` no longer invents `@client.alongby.com` / `@pro.alongby.com` addresses when a party has no account email. It fails with `failed-precondition` instead (PR #21). Functions deployed 2026-12-04.

## [0.9.2] - 2026-12-04

### Changed
- `alongby.com` is the primary domain in share metadata (`og:image`, `og:url`, canonical). Current-state note added to `docs/ARCHITECTURE.md` (PR #20).

## [0.9.1] - 2026-12-03

### Docs
- Private beta status recorded in `docs/PRIVATE_BETA.md` (PR #19).

## [0.9.0] - 2026-12-03

### Added
- Private beta. New accounts join a waitlist (`pending`) until an admin approves them in Admin → Beta Access. The sign-up mode is set in `platformSettings/signup`. The access gate is enforced in the Firestore rules and `requireCaller` (PR #18). Deploy reported by owner; functions redeployed 2026-12-04.

## [0.8.1] - 2026-12-03

### Fixed
- Deploy on Firestore Enterprise: index overrides dropped; match cleanup during account closure made best-effort (PR #17).

## [0.8.0] - 2026-12-03

### Added
- Self-service account closure and deletion (`closeAccountFn`, profile pages) (PR #16).

### Changed
- Contact emails: hello@rainbyte.studio (general) and help@rainbyte.studio (support).

## [0.7.0] - 2026-12-03

### Added
- Terms of Service, Privacy Policy and Cookie Policy (`/terms`, `/privacy`, `/cookies`); footer imprint with the operator registered at GEMI; sign-up notice (PR #15).

### Changed
- Contract template v1.3.0 names the operator in the preamble. Existing contracts keep their stored text.

## [0.6.1] - 2026-12-03

### Changed
- Public copy: matching factors with weights, brief check, AI FAQ, home FAQ teaser (PR #14).

## [0.6.0] - 2026-12-03

### Changed
- Jira-style product demos replace the abstract motion graphics (PR #13).

## [0.5.0] - 2026-12-03

### Added
- AI assistance stage 1. Brief check for clients and explained candidate suggestions for admins; every invitation is still approved by an admin (PR #12). Live on Vertex AI `gemini-3.5-flash` (EU) since 2026-12-03.

## [0.4.0] - 2026-12-03

### Changed
- Public site rewrite: new copy, FAQ, fee lines derived from the commercial policy, og-image (PR #11).

## [0.3.0] - 2026-12-02

### Added
- Commercial policy: Stripe Connect (planned), payment before each phase, auto-acceptance after 5 business days, 10% platform fee paid by the professional. Proposal, contract (v1.2.0), UI and copy aligned (PR #10). Deployed 2026-12-03.

### Fixed
- Phase split drift when a revision changes the total; 0 revisions no longer shown as 2.

## [0.2.1] - 2026-12-02

### Docs
- Architecture documentation updated for phases 1–3 (PR #9).

## [0.2.0] - 2026-12-02

### Security
- Selection, proposals, contracts, signatures and quote submission moved to Cloud Functions with transactions; client writes to those documents denied (PR #8).

## [0.1.0] - 2026-12-02

### Security
- Firestore rules hardened; demo admin email exception removed; dev tools compiled out of production; scripts locked to emulators; rules tests and CI (PR #7).
