# Agent 02 — R2 Uploads, Thumbnails and Media Delivery

## Standalone launch prompt

You are Agent 2 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Do not begin endpoint implementation until Agent 0 has set up preview bindings and frozen the API contract. You may inspect the existing R2 helpers and prepare tests before that gate.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Implement authenticated R2 multipart uploads, thumbnail storage, file downloads and HTTP byte-range streaming.

## Owned paths
- functions/api/upload/**
- functions/api/thumbs/**
- functions/api/files/**
- functions/_lib/files.js
- docs/handoff/agent-02.md

Do not edit authentication middleware, other API routes, migrations, wrangler.toml, web, Android or Agent 10 test paths.

## Required behaviour
1. Preserve existing R2 keys for notes and files. New thumbnails use thumbs/{id}.jpg.
2. POST /api/upload accepts {name,size,mime}; returns {id,ext,uploadId,partSize}. partSize is 10 MiB.
3. PUT /api/upload/{id}.{ext}?uploadId=...&part=n accepts one part and returns {etag}. Validate auth, upload ownership, part number, length and total size.
4. POST /api/upload/{id}.{ext}?uploadId=... accepts {parts:[...]} and completes the multipart object at files/{id}.{ext}. Verify all expected parts and ETags.
5. DELETE on the upload resource aborts multipart safely and repeatably.
6. Validate filename, extension, declared MIME, actual content where practical, ID, size and upload identifier. Generate object keys on the server. Never overwrite an existing object.
7. PUT/GET /api/thumbs/{id}: accept/serve JPEG only, maximum 200 KB, stored at thumbs/{id}.jpg. Verify node access.
8. GET /api/files/{id}.{ext} must authenticate, support valid Range requests with 206, Content-Range, Content-Length and Accept-Ranges, and handle invalid ranges safely (416 where appropriate). MP4 and WebM play inline; other types use safe Content-Disposition.
9. Do not enable public R2 access. Ensure every read is authenticated.
10. Define cleanup handling for abandoned staging objects and incomplete multipart uploads; coordinate lifecycle requirements with Agents 0 and 10.
11. Verify large upload and seek behaviour in local simulation or isolated preview. Target test includes a file over 100 MB, subject to verified current Cloudflare limits. Do not assume limits.

## Security and acceptance
Prevent key traversal, object overwrite and cross-user upload access. Do not leak bucket names/keys or secret data in errors/logs. No production resources. Provide endpoint test fixtures to Agent 10; do not edit its tests.

A multipart upload must initiate, transfer parts, complete and abort. Interrupted transfers must not create a corrupt/duplicate object. Thumbnail validation and authenticated file access must work. Range responses and MP4/WebM seeking must be demonstrated.

Submit PR into next with verified platform limits, test results, range examples, cleanup notes and purge helper handoff to Agent 1.