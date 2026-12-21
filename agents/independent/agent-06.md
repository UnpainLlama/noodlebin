# Agent 06 — Android Upload Queue and Album Backup

## Standalone launch prompt

You are Agent 6 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Wait for Agent 0 to define UploadQueue/Transfer and Agent 2 to freeze the multipart API. You may design the queue or tests beforehand, but do not invent a wire protocol.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Implement durable Android uploads with WorkManager, multipart resume/retry, transfer notifications and opt-in per-album backup.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/upload/**
- UploadSettings implementation files explicitly transferred by Agent 0
- docs/handoff/agent-06.md

Do not edit shared contracts, Gradle, manifest, MainActivity, Selection.kt, MediaDetailScreen.kt or backend endpoints.

## Required work
1. Inspect MediaStore URI handling, existing media models and background work patterns.
2. Implement UploadQueue enqueue/retry/cancel with WorkManager, unique stable work names and persistent transfer IDs.
3. Preserve access to source URIs during background work; handle revoked permissions, removed files and storage errors.
4. Implement the frozen multipart protocol: POST /api/upload {name,size,mime}; transfer 10 MiB parts; persist uploadId, verified part numbers and ETags; resume at last verified part; POST completion; safe abort on cancellation.
5. Upload original bytes without compression/transcoding. Create/upload thumbnail only as required by the shared contract.
6. Create the addFile node only after upload completion. Retried completions must not create duplicate cloud nodes.
7. Provide progress, paused, retrying, failed and complete states; show safe notifications with retry/cancel actions.
8. Album backup is off by default and requires explicit opt-in per selected album. Wi-Fi-only is default. Remember uploaded items and avoid unnecessary duplicates. Never scan/queue unselected albums.
9. Disabling backup stops future scans/queueing; it does not delete cloud files. Deleting phone originals does not delete cloud files. Cloud purge does not delete phone originals.
10. Handle process death/network interruption without aggressive polling. Use appropriate WorkManager constraints.
11. Put user text in dedicated English/German strings following LanguageState; do not edit Strings.kt.
12. Supply failure matrix and tests to Agent 10.

## Acceptance
One/many URIs enqueue; transfer survives restart/network loss; multipart resumes without duplicate objects/nodes; progress visible; selected-album opt-in/Wi-Fi default enforced; deletion remains independent; failures recover cleanly.

Submit PR into next with state model, persisted part state, dedup key, notification design and interruption test evidence.