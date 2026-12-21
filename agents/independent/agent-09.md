# Agent 09 — Android Application Integration and Navigation

## Standalone launch prompt

You are Agent 9 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Wait until Agents 5, 6, 7 and 8 publish stable interfaces and compile their feature modules. You may inspect current navigation earlier.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Connect all Noodlebin Android cloud modules to the actual Prism Gallery app without breaking existing gallery workflows.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/MainActivity.kt
- MenuScreen.kt
- OneUiScreens.kt
- IosSettingsPages.kt
- HyperOsScreens.kt
- GoogleScreens.kt
- cloud/Cloud.kt (stub ownership transfers from Agent 0)
- ui/components/Selection.kt
- ui/screens/MediaDetailScreen.kt
- GalleryViewModel.kt
- dedicated English/German resource files
- docs/handoff/agent-09.md

Do not edit Gradle, manifest, Contracts.kt, migrations, backend or feature internals owned by Agents 5–8.

## Required work
1. Inspect navigation and all four style-specific menus. Search large files first; do not open the very large AlbumsScreen.kt—inspect targeted call sites only.
2. Add Noodlebin entry to each style's main menu as a pushed screen, not another bottom tab.
3. Wire CloudScreen, CloudSettings, CloudNotesScreen, CloudViewer and UploadSettings to feature implementations.
4. Ensure Back navigation from every cloud screen returns correctly.
5. Add “Upload to Noodlebin” to the media selection bar and individual media detail/viewer. Both must call UploadQueue.enqueue with selected source URIs and appropriate parent/folder ID.
6. When signed out, explain that sign-in is needed and route to CloudSettings rather than silently failing.
7. Initialise album backup scheduling at application/service lifecycle level, not inside a screen that can be recreated.
8. Coordinate sign-out cleanup/transfer cancellation with Agents 5 and 6.
9. Preserve existing gallery functions and all four design behaviours.
10. Put new user-facing text in dedicated English/German resources following LanguageState; do not edit Strings.kt.
11. Run Android build and navigation/regression checks. No new dependencies or Gradle/manifest changes.

## Acceptance
Noodlebin entry exists in all four styles; screens are reachable; Back works; selection and detail upload work; signed-out path is clear; backup scheduler is application-owned; gallery remains usable signed out/offline.

Submit PR into next with the menu coverage matrix, wiring map, upload tests and build evidence.