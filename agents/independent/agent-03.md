# Agent 03 — Web Application API Migration and Note Embeds

## Standalone launch prompt

You are Agent 3 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Wait until Agent 0 has frozen the API contracts. You may prepare modularisation and mock-based tests first. Live integration depends on Agents 1 and 2.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Migrate the existing Noodlebin browser application from whole-index saves and legacy uploads to the shared D1/ops/notes/multipart APIs while preserving existing web functionality.

## Owned paths
- public/index.html
- public/login.html
- public/js/**
- public/app/** (create modular structure as needed)
- docs/handoff/agent-03.md

Do not edit public/app.css or public/styles/** (Agent 4 owns them), functions/, Android or Agent 10 tests.

## Required work
1. Inspect current HTML, JavaScript modules, save flow, login and existing tests. Do not assume the old app structure matches a proposed target layout.
2. Keep public/js/app.js as the application entry point if current source uses it. Modularise incrementally into core, tree, editor, search and trash modules without a big-bang rewrite.
3. Read metadata from GET /api/nodes. Preserve existing menus, tree, folders, notes, favourites, trash, rename, move, creation, search, sort and keyboard workflows.
4. Replace whole-index saves with POST /api/ops, batches max 20, safe retries and reconciliation.
5. Read/write note HTML through GET/PUT /api/notes/{id}; preserve x-rev. On HTTP 409 retain both local and server versions and clearly present conflict resolution. Never silently discard text.
6. Replace base64 upload and 25 MB flow with multipart API. Upload original bytes; do not shrink photos. Create addFile only after multipart completion.
7. Show progress, retry and failure status. Handle aborts and interrupted transfers without leaving visible broken nodes.
8. Preserve secure browser cookie sign-in; do not ship passwords or secret values to JavaScript.
9. Implement /?embed=notes&id={id}: display one note without tree, menu or other app chrome.
10. Implement /?embed=notes: display a note list without full app chrome.
11. Coordinate data-style/data-mode theme hooks with Agent 4. You own loading the theme-picker module from HTML; Agent 4 owns its JS file and CSS.
12. Remove old client usage of /api/index, /api/save and /api/blob only after new behaviour is tested.
13. Preserve pending-save warnings, Ctrl+S/save-now behaviour, file picker, keyboard support and responsive layouts.

## Constraints and acceptance
Vanilla HTML/CSS/JS only; no framework/CDN. No web offline mode or PDF.js. All R2 access through authenticated APIs. Existing browser features remain functional; nodes/ops replace index saves; note conflict preserves both versions; uploads preserve original bytes; embeds work without chrome.

Submit PR into next with exact tests, module map, old route status, upload failure behaviour and Agent 4 integration notes.