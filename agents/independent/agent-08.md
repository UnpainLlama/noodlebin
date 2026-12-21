# Agent 08 — Android Downloads, Offline Cache and Viewer

## Standalone launch prompt

You are Agent 8 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Wait for Agent 0 to freeze CloudFiles/CloudViewer and Agent 2 to implement the file/range API. Agent 5 provides authenticated networking.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Implement protected thumbnails, resumable downloads, local cache, explicit keep-offline storage, Save to device and cloud media viewing.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/files/**
- CloudViewer implementation files explicitly transferred by Agent 0
- docs/handoff/agent-08.md

Do not edit shared contracts, Cloud.kt, Gradle, manifest, MainActivity, browser, upload or server files.

## Required work
1. Inspect Prism Gallery's existing photo/video viewer and cache. Reuse it where practical.
2. Implement authenticated GET /api/thumbs/{id} with safe thumbnail caching.
3. Implement localCopy(node) with managed transient/offline storage.
4. Implement resumable GET /api/files/{id}.{ext} using HTTP Range. Verify Content-Range and bytes before appending.
5. Implement keepOffline(node,on) with persistent user-selected copies stored separately from evictable cache.
6. Implement saveToDevice via supported Android storage/content URI APIs and a clear user-facing flow.
7. Use Prism viewer for photos/videos from verified local copies. Open unsupported document types through another app using correct MIME and content URI grants.
8. Show storage usage. clearCache() removes transient cache only, never explicitly kept-offline files.
9. Provide downloading/progress/unavailable/corrupt/offline states.
10. Verify a kept-offline file opens in airplane mode.
11. Local cache deletion/removal never deletes the cloud object.
12. Supply test fixtures and manual cases to Agent 10.

## Acceptance
Authenticated thumbnails work; downloads resume safely; kept files work offline; Save to device works; Prism viewer is reused; other types use content URIs; cache clear preserves offline files; cloud originals remain untouched.

Submit PR into next with download state machine, Range verification, storage/eviction policy, content URI handling and airplane-mode evidence.