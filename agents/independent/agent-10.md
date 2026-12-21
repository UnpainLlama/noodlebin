# Agent 10 — QA, Security, Privacy and Regression

## Standalone launch prompt

You are Agent 10 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

### Project context
The product is a native Android application based on the existing Prism Gallery Kotlin/Jetpack Compose project, connected to the existing Noodlebin private cloud service. Noodlebin currently has a browser application and Cloudflare Pages Functions. The target integration workspace is the GitHub repository UnpainLlama/noodlebin; Android source is in UnpainLlama/PrismGallery. The intended integrated Android source location is android/ inside UnpainLlama/noodlebin.

The target architecture is:
- Android: native Prism Gallery; cloud screens, sign-in, upload, backup, downloads and offline files.
- Backend: Cloudflare Pages Functions; D1 stores metadata and sibling order; private R2 stores note HTML, file bytes and thumbnails.
- Web: existing vanilla HTML/CSS/JavaScript Noodlebin application, migrated to the same APIs.
- Note bodies stay in R2 at notes/{id}.html. Files stay in R2 at files/{id}.{ext}. New thumbnails use thumbs/{id}.jpg.
- Existing node IDs, metadata semantics, hierarchy and order must survive migration.
- Prism Gallery GPL-3.0 licence and original copyright notices must be preserved.

### Tools, repository access and permissions
Use OpenAI Codex for coding and repository operations where available. The project owner has authorised agents to work with both GitHub repositories. That authorisation does not technically inject credentials into every separate Codex process, subagent or session. Verify that your own execution environment can access the required repository and branch. Never request, display, print or commit credentials, tokens, private keys, signing keys, keystores or .dev.vars. If access is missing, report the exact non-secret blocker; do not pretend access exists or bypass GitHub controls.

### Global engineering rules
- Work only in the file paths assigned below. Never edit another agent's files to make integration easier.
- Inspect source before editing. Search large files and read only relevant ranges. Do not open the very large AlbumsScreen.kt; use grep/ripgrep on call sites.
- Preserve existing gallery and web functionality; this is an integration/migration, not a rewrite.
- Do not invent API fields, database semantics, package IDs or resource IDs. Record unknowns and ask the coordinator.
- Keep R2 private. Never test against production D1/R2 or use real private files.
- Never add secrets, build outputs, local databases, generated APKs or private data to Git.
- Android networking uses HttpURLConnection and org.json. WorkManager 2.9.x is the only pre-approved new Android dependency. No extra libraries without written approval.
- Web code remains plain HTML/CSS/JavaScript modules; no framework or CDN.
- Preserve GPL-3.0 and copyright notices.
- Record exact tests/build commands and actual results. Never claim unrun checks passed.
- Use a dedicated branch/worktree. Never commit directly to main or deploy production.
- A change is complete only with a reviewable diff, test evidence, known limitations and a handoff report.

### Branch and integration rules
Agent 0 alone establishes the next integration branch from Noodlebin main. You may design tests and inspect code early. Run final integrated QA after Agent 9 has integrated the app. You do not own production implementation files.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Independently verify the Noodlebin × Prism Gallery integration, build automated coverage, review security/privacy/licensing and produce a truthful QA report.

## Owned paths
- tests/**
- package.json (test scripts only)
- README.md (privacy/product/setup text)
- docs/security/**
- docs/testing/**
- docs/privacy/**
- docs/handoff/agent-10.md

Do not edit application implementation, functions/, public JS/styles, Android feature source, wrangler.toml or .github/workflows. Request changes from owners via a handoff.

## Required tests
- Current web baseline npm test, recorded before changes.
- Authentication, token expiry, bearer, browser session exchange, cookie flags, Origin/CSRF, brute-force throttling and 401.
- D1 order, atomic/idempotent ops, duplicate IDs, move cycles, trash/restore/purge and index importer preservation.
- Note HTML size, ETag/revision and stale 409.
- Multipart initiation/parts/completion/abort, invalid metadata, overwrite prevention, thumbnail validation, authenticated file reads, Range 206/416, Content-Range, inline MP4/WebM.
- Web regression for existing menus/actions, no whole-index save, both embeds, conflict preservation, upload retry and four styles × two modes.
- Android coverage for Keystore token lifecycle, WebView origin, WorkManager restart/resume/idempotency, opt-in album backup/Wi-Fi constraint, offline files, cache clearing and gallery regression.

## Security/privacy/licensing
Inspect manifest network/cleartext, token storage/backup, WebView file/content access, mixed content/navigation, URL validation, auth coverage on all endpoints, Origin/CSRF, throttling, private R2, input validation, response headers, secret/log leakage and staging cleanup. Private data exposure or credential compromise is release-blocking.

Prism currently claims offline-only/no Internet permission. Update privacy/setup documentation to explain cloud network use, data flow, what stays local, opt-in backup, signed-out local operation, sign-out and deletion. Do not claim telemetry is absent unless verified. Preserve GPL-3.0 and copyright and document combined distribution/source obligations.

Document R2 staging/multipart lifecycle cleanup, but do not alter production configuration. Produce a manual phone checklist using passed/failed/not-run statuses. Use synthetic fixtures only.

## Acceptance
Automated coverage for backend, web and available Android tests; severity-ranked security findings; accurate privacy text; GPL review; honest manual checklist; final QA report with exact commands/results, CI links and open defects. Do not weaken tests to get green.

Submit test/documentation PR into next and complete the handoff.