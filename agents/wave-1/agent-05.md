# Agent 05 — Android Noodlebin v1 Client and Session

## Standalone launch prompt

You are Agent 05 in the Noodlebin × Prism Gallery integration. This prompt is self-contained. Follow it and the merged API contract; do not rely on another agent's chat history.

## Repository and branch

- Repository: **UnpainLlama/noodlebin**
- Integration target: **next**
- Last confirmed next HEAD when this prompt was prepared: **3c211a348d15ae2c51fe4bde9a1136f4249ef0ef**
- Create your own branch from the latest fetched next: **agent-05-android-client**
- Open a PR targeting next. Do not merge it.
- Verify repository access in your own Codex session. Never request, display, log or commit credentials, cookies, tokens, signing material or .dev.vars.

## Source of truth — mandatory

Read before editing:
- docs/api/contract-v1.md
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudApiContract.kt
- CloudNode.kt, CloudSession.kt, CloudRepository.kt
- CloudSettings.kt, CloudNotesScreen.kt
- Transfer.kt, UploadQueue.kt (read only; Agents 06 will own upload worker implementation)
- docs/architecture/node-model.md
- docs/architecture/foundation.md

The merged API contract is authoritative. The cloud client must use the current v1 HTTP routes and exact payloads.

## Contract alignment — mandatory

Authentication uses the signed 14-day host-only nb_pw cookie:
- POST /api/auth/login with {"password":"..."}; capture Set-Cookie.
- GET /api/auth/me validates the current cookie.
- POST /api/auth/logout sends the exact Origin and clears the cookie.
- Persist the cookie only using Android Keystore-backed AES-GCM encryption. Never persist the password. Never log the cookie or send it to another origin.
- There is no bearer token, device-token endpoint, refresh token or /api/auth/session exchange route in v1.
- Send the exact Origin: https://{configured-host} header on every non-GET/non-HEAD API request. Do not disable server Origin/CSRF checks.

Metadata and note/file operations:
- GET /api/index returns the complete {"v":1,"nodes":[...]} snapshot and X-Rev. Preserve that header exactly; do not compute a revision from re-serialized JSON.
- Node JSON fields are compact: id,p,k,t,s,c,u,i,d,m,z,f,x. Preserve node IDs, metadata and array sibling order. D1's pos is not a wire field.
- GET /api/notes/{id} returns the HTML body as UTF-8 text.
- Save notes and archive metadata through POST /api/save, not a PUT note route. The request contains rev, index (the full index encoded as a JSON string), put, blobs and del. A stale revision returns 409; preserve local edits and ask the user to reconcile—never silently overwrite.
- Files are downloaded through authenticated GET /api/files/{id}.{extension}?name=...; use dl=1 for attachment download. Agent 02 is adding byte-range support to this same route.
- Stage one file through POST /api/blob with {"content":"<base64>","encoding":"base64"}; response {"sha":"<staging-id>"}. Original file limit is 25 MiB, encoded JSON body limit is 34 MiB, and Content-Length is required. Android must use fixed-length requests, not chunked transfer.
- Publish the staged file and node together through POST /api/save using blobs:[{"path":"files/{id}.{ext}","sha":"<staging-id>"}] and a full index that contains the new node.
- Do not call D1 or R2 directly. Never use public R2 URLs.

Do NOT implement or rely on the superseded:
- /api/auth/device, bearer auth, 90-day tokens or /api/auth/session.
- /api/nodes, /api/ops, operation-batch APIs.
- PUT /api/notes/{id}.
- /api/upload multipart routes or 10 MiB upload parts.

## Mission

Implement the Android cloud networking foundation against Noodlebin API v1: secure cookie sign-in, authenticated HTTP transport, ordered metadata snapshots, revision-safe archive/note saves, offline metadata cache, cloud settings and a usable notes experience. Provide stable interfaces for Agents 06–08 to build on.

## Owned paths — edit only these

- android/app/src/main/java/com/example/amoledgallery/cloud/client/** (create as needed)
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudSession.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudRepository.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudSettings.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudNotesScreen.kt
- docs/architecture/android-cloud-client.md
- docs/handoff/agent-05.md
- Dedicated English/German resource files created for your UI, without editing the central Strings.kt.

Do not edit:
- CloudApiContract.kt (frozen shared route/header constants; request a change through the coordinator).
- CloudNode.kt unless a documented type defect makes implementation impossible; request approval before changing its shared model.
- CloudFiles.kt (Agent 08), Transfer.kt and UploadQueue.kt (Agent 06), CloudScreen.kt (Agent 07), CloudViewer.kt (Agent 08).
- Gradle files, manifest, MainActivity/navigation, backend routes, Wrangler config or Agent 10 tests.
- Do not add dependencies. Use platform HttpURLConnection, org.json, Android Keystore and existing Android/Compose components.

## Required implementation

### 1. Base URL and transport
- Accept only a canonical HTTPS origin, no credentials, query, fragment or non-root path. Reject cleartext and malformed URLs.
- Use bounded connect/read timeouts; always close streams/connections; read error streams safely; map HTTP statuses into typed safe errors.
- Send Accept: application/json for JSON routes and correct content types for each request.
- On every POST send the exact Origin equal to the configured scheme/host/port. Do not add Origin to GET requests.
- Never log passwords, Set-Cookie, Cookie headers, note content or file bytes.

### 2. Session and secure credential storage
- Implement login/me/logout exactly as v1 specifies.
- Capture only the host-only nb_pw value from the successful login response, respecting the HTTPS origin and 14-day Max-Age.
- Persist the opaque cookie encrypted with an Android Keystore AES-GCM key in app-private storage. Never put it in ordinary preferences, a plaintext database, backup, analytics or logs.
- Revalidate with /api/auth/me on restore; on 401 clear the credential and require sign-in. There is no refresh route.
- Sign-out calls logout where possible and clears local credential state regardless of response.
- Do not copy the credential into WebView JavaScript, a JavaScript bridge or another origin. Prefer native note UI/network calls. If a WebView is essential, document its cookie/security model and obtain coordinator review before shipping it.

### 3. Metadata repository and revision safety
- Implement CloudRepository as the shared client-side boundary used by downstream Android agents.
- Fetch /api/index, parse all compact v1 fields into CloudNode, preserve IDs and sibling order, and store the exact X-Rev value with the snapshot.
- Expose observable state (for example StateFlow) for nodes, session/connectivity and load/save status.
- Cache metadata only in app-private storage for offline browsing. Use atomic file replacement and handle corrupt/stale cache safely. Do not cache session cookies in this metadata file.
- For every save, serialize the full {"v":1,"nodes":[...]} index to a JSON string in the index property and send the revision last read from X-Rev.
- Implement note saves by sending put:[{"path":"notes/{id}.html","content":"..."}] in the same /api/save request. File staging references and deletes must use the exact contract shapes.
- On 409, retain the local draft and server version, expose a conflict state and never retry the stale payload automatically.
- Validate IDs and paths before constructing routes. Do not invent apply(ops) or /api/ops.

### 4. File staging interface for Agent 06
- Provide a documented API that Agent 06's WorkManager upload worker can call to stage a file using /api/blob and then publish it with /api/save.
- The staging call must use a fixed-length request body and Content-Length. Where necessary, copy a content URI to a temporary app-private file to determine size and allow a repeatable stream; clean up temporary copies.
- Enforce the 25 MiB original-file limit before upload; do not silently compress or transcode originals.
- Keep the returned opaque sha with the queued transfer until it is committed or expires. Do not create a file node before the staged blob is published successfully.
- Document the precise method signatures, errors, request progress callbacks and ownership boundaries in docs/architecture/android-cloud-client.md. Do not implement WorkManager queue scheduling; Agent 06 owns that.

### 5. File download boundary for Agent 08
- Provide an authenticated HTTP helper or a documented CloudFileRequest interface that Agent 08 can use for GET downloads, including optional Range headers after Agent 02's implementation is available.
- Never buffer large file responses entirely in memory. Do not implement the download cache or viewer; Agent 08 owns those.
- Document cancellation, stream ownership and how 401/416/errors are surfaced.

### 6. Settings and notes
- Implement CloudSettings for the HTTPS origin, sign-in/sign-out, session state and connectivity/error display.
- Implement a useful native notes list/view/edit flow using the repository and v1 save semantics. Keep note HTML in R2 through the API; do not store note bodies in D1 or expose cookies to JavaScript.
- Keep any WebView navigation tightly constrained if one is required. Do not create a /api/auth/session exchange.
- Store new UI strings in dedicated English/German resource files following the existing LanguageState pattern; do not modify Strings.kt.

## Interface handoff to downstream agents

In docs/architecture/android-cloud-client.md, publish stable, compilable interfaces for:
- Agent 06: session-aware blob staging and archive-save commit.
- Agent 07: observable node snapshot, refresh and revision-safe archive mutations using full-index saves.
- Agent 08: authenticated file GET/stream helper with optional Range support.
- Agent 09: session state and sign-out cleanup behavior.

Coordinate interface names and method signatures with these agents before they code against them. Keep shared interfaces small and do not let feature agents edit your owned paths.

## Acceptance and validation

- HTTPS login, session restore, /api/auth/me, logout and 401 expiry behavior work.
- Cookie is never persisted in plaintext or exposed to JavaScript/logs.
- Nodes load in the correct sibling order; offline metadata cache works without cloud access.
- Note read/edit/save uses /api/notes/{id} plus /api/save and honors X-Rev/409.
- File staging respects fixed Content-Length, 25 MiB original limit and base64 body limits.
- Existing gallery remains usable while signed out/offline.
- Run Android debug and release Gradle builds and relevant unit tests. Record exact outcomes; do not claim tests not run.
- Do not use production credentials/resources. No live production data access, migration or deployment.

## Completion and handoff

Open a PR into next, leave it open for review, and provide docs/handoff/agent-05.md with:
1. Objective status and exact file list.
2. HTTP route/payload/header matrix against the merged contract.
3. Session credential storage and expiry design.
4. Repository snapshot/revision/cache design.
5. Stable interfaces for Agents 06–09 and their ownership boundaries.
6. Exact build/test commands and pass/fail/not-run results.
7. Known defects and unresolved dependencies.
8. Confirmation production was not accessed or changed.
9. PR URL and commit SHA.