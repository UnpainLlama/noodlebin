# Agent 07 — Android Cloud Browser

## Standalone launch prompt

You are Agent 7 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Wait for Agent 0 to define CloudScreen/CloudRepository contracts. You may use a fake repository until Agent 5's live client is ready.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Build the native Noodlebin cloud browser inside Prism Gallery.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/browse/**
- browser screen files/stubs transferred by Agent 0
- docs/handoff/agent-07.md

Do not edit Contracts.kt, Cloud.kt, MainActivity/navigation, server routes or other feature packages.

## Required work
1. Inspect Prism design system, headers, favourites, grid/list components. Do not rewrite gallery screens.
2. Implement CloudScreen with loading, empty, offline, signed-out, error and content states.
3. Implement folder/note browsing, grid/list, breadcrumbs and correct Back callbacks.
4. Add search, sorting and favourites/bookmarks.
5. Add trash, restore and permanent purge with explicit confirmation.
6. Implement rename, move, new-folder and node operations using documented CloudRepository.apply operation shapes.
7. Preserve IDs and sibling order. Use optimistic updates only when rollback/reconciliation is correct.
8. Display upload status from UploadQueue without owning the upload engine.
9. Use fake repository fixtures for UI development/testing until real client is integrated.
10. Support all four Prism styles through existing design helpers.
11. Use dedicated English/German strings following LanguageState; do not edit Strings.kt.
12. Provide fixtures and available screenshots/test evidence to Agent 10.

## Acceptance
Folder/note browsing in grid/list, breadcrumbs, sorting, search and favourites work. Rename/move/create/trash/restore/purge use the operation API. Purge requires confirmation. Upload status and all loading/offline/signed-out states exist. All four styles work without gallery regression.

Submit PR into next with screen inventory, supported operations, fake fixtures, accessibility notes and Agent 9 wiring details.