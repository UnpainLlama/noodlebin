# Agent 05 — Android Cloud Client, Authentication and Notes

## Standalone launch prompt

You are Agent 5 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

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
Agent 0 alone establishes the next integration branch from Noodlebin main. Wait for Agent 0 to import Prism Gallery and freeze Contracts.kt. Do not change shared interfaces or Gradle/manifest configuration.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Implement the Android networking foundation: secure sign-in, CloudSession, CloudRepository, offline metadata cache, cloud settings and authenticated notes WebView.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/client/**
- CloudSettings and CloudNotesScreen implementation files explicitly transferred by Agent 0
- docs/handoff/agent-05.md

Do not edit Contracts.kt, Gradle, AndroidManifest.xml, cloud/Cloud.kt, MainActivity or other agents' modules.

## Required work
1. Inspect the actual Kotlin namespace, resources, LanguageState and existing UI/network restrictions.
2. Implement CloudSession: validate HTTPS base URL; POST /api/auth/device with password; parse {token,expires} exactly as frozen by Agent 0/Agent 1; protect token using Android Keystore-backed encryption; never persist plaintext password; restore session after restart; handle expiry; clear on sign-out.
3. Implement authenticated HttpURLConnection with bounded connect/read timeouts, correct error streams and safe typed failures. Never log Authorization headers or credentials.
4. Implement CloudRepository: GET /api/nodes; map fields without losing data; expose StateFlow<List<CloudNode>>; cache metadata locally for offline browsing; implement refresh/apply; preserve ID and sibling order.
5. Implement CloudSettings for canonical HTTPS site URL, sign-in/out and connectivity state.
6. Implement CloudNotesScreen using POST /api/auth/session and WebView. Restrict privileged note navigation/content to the configured Noodlebin origin. Disable unnecessary file/content access and mixed content. Enable JavaScript only as required by the note editor. Use explicit content URI file picking. Provide Back and clear offline/error states.
7. Sign-out clears token, session cookies and cloud cache; coordinate active-transfer cancellation with Agents 6 and 9.
8. Store new user-facing strings in a dedicated English/German resource file following LanguageState; do not edit Strings.kt.
9. Provide unit tests/fixtures to Agent 10.

## Acceptance
HTTPS sign-in works against preview; token is protected and survives restart but clears on sign-out/expiry; nodes load in order; metadata cache works offline; notes session exchange is origin-restricted; edits in Android appear in browser; sign-out clears sensitive state; existing gallery works while signed out/offline.

Submit PR into next with token lifecycle, WebView security settings, tests, cache design and transfer cancellation handoff.