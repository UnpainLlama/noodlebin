# Agent 01 — D1, Authentication and Notes API

## Standalone launch prompt

You are Agent 1 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Do not begin implementation until Agent 0 has created next, inspected the legacy node fields and frozen the schema/API contract. You may inspect current source and prepare test fixtures before that gate.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Replace whole-index metadata persistence with D1. Implement native device authentication, bearer-token support, browser session exchange, ordered node retrieval, atomic/idempotent operations, note revision handling and legacy data import.

## Owned paths
- functions/_middleware.js
- functions/_lib/** except files.js
- functions/api/** except upload/, thumbs/ and files/
- scripts/import-index.js (agree the canonical filename with Agent 0)
- docs/handoff/agent-01.md

Do not edit migrations/0001_init.sql, wrangler.toml, Agent 2 media endpoints, public/, Android or Agent 10-owned tests.

## Required API behaviour
- POST /api/auth/device accepts {password}; success returns {token,expires}; token lifetime 90 days. Use cryptographically secure random tokens, safe verifier storage and throttling for repeated wrong passwords. Never log passwords/tokens.
- Accept Authorization: Bearer on protected APIs. A valid bearer request must not require Origin. Do not globally remove Origin/CSRF checks for browser cookie writes.
- POST /api/auth/session exchanges a valid bearer token for the normal secure cookie, preserving Secure, HttpOnly, SameSite and suitable path/domain.
- GET /api/nodes returns {v:1,nodes:[...]} from D1 in stable sibling order.
- POST /api/ops accepts {ops:[...]} with no more than 20 operations and applies the batch atomically and safely on retries.
- Support addNote{id,parent,title}, addFolder{id,parent,title}, addFile{id,parent,name,mime,size,ext,created}, rename{id,title}, move{id,parent,before}, bookmark{id,on}, trash{id}, restore{id}, purge{id}. Clients generate IDs. Validate inputs, parent references, types and cycles. before may be null.
- GET /api/notes/{id} returns note HTML from private R2 at notes/{id}.html and x-rev.
- PUT /api/notes/{id} accepts {html,rev}, max 2 MB, returns {rev}; stale revision returns 409. Check node access before R2 operations.
- Purge removes the node and associated note/file/thumbnail data. Coordinate safe R2 delete helpers with Agent 2; design retryable cross-service cleanup.

## Importer
Write scripts/import-index.js to import an exported legacy index.json into D1. Preserve node IDs, exact field values, parents and sibling order. Leave every R2 object untouched. Provide dry-run, validation and duplicate/import protection. Never silently overwrite a non-empty production database. Do not execute against production.

## Constraints and acceptance
Agent 0 owns schema; Agent 2 owns file/thumb/upload routes. Preserve browser authentication. Return consistent JSON {error} with safe messages. Unauthorized calls return 401. Repeated operations do not duplicate/corrupt. Notes use revision comparison and 409 conflict semantics. Import report demonstrates source/target counts and order validation. Remove old /api/index, /api/save, /api/blob or store paths only after Agent 3 confirms no client depends on them.

Submit PR into next with actual tests, route matrix, importer dry-run evidence and handoff.