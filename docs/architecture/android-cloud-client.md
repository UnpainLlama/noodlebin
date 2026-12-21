# Android Noodlebin v1 client boundary

This document is the implementation contract for the native Android client and the stable handoff for Agents 06–09. The wire source of truth remains the [API contract v1](../api/contract-v1.md). The client uses the existing signed host-only nb_pw cookie; it does not add an Android-specific authentication protocol.

## Public repository interface

Package: com.example.amoledgallery.cloud

The shared entry point is CloudRepositoryProvider.get(context): CloudRepository. It returns one process-scoped repository so settings, notes and downstream cloud screens observe the same StateFlow<CloudRepositoryState>.

The interface publishes these operations:

- configureOrigin(origin: String)
- restoreSession(): Boolean
- signIn(password: CharArray)
- signOut()
- refresh(): CloudIndexSnapshot
- loadNote(id: String): String
- saveNote(id: String, html: String): CloudIndexSnapshot
- saveArchive(nodes: List<CloudNode>, noteWrites: List<CloudNoteWrite>, blobs: List<CloudBlobCommit>, deletes: List<String>): CloudIndexSnapshot
- stageFile(file: File, onProgress: ((transferred: Long, total: Long) -> Unit)?): CloudStagedBlob
- stageContentUri(uri: Uri, onProgress: ((transferred: Long, total: Long) -> Unit)?): CloudStagedBlob
- openFile(id: String, extension: String, originalName: String?, download: Boolean, range: String?): CloudFileResponse
- clearConflict()

All suspend operations perform blocking HttpURLConnection work on Dispatchers.IO. The public session model contains only isAuthenticated, the locally tracked expiry timestamp and whether validation is still required. No API returns the cookie.

### Agent 06 — upload worker

Use these methods:

- stageFile(file, onProgress) for a local repeatable file.
- stageContentUri(uri, onProgress) when the source is a content URI. The repository copies it into a temporary app-private cache file, enforces the original-size limit during the copy, stages it, and deletes the temporary copy in finally.
- saveArchive(nodes, blobs = listOf(CloudBlobCommit(path, stagingId))) to publish staged file references with the complete new index.

stageFile returns CloudStagedBlob(stagingId, sizeBytes). The staging ID is the opaque 40-character value returned in the API sha response field; it is not a content digest. Persist it with the queued transfer until the corresponding save commits or the server reports that staging has expired. The repository does not create a file node during staging. The worker must add the node and its CloudBlobCommit(path = "files/{id}.{ext}", stagingId = staged.stagingId) to the same saveArchive call.

Original files are limited to 25 MiB. The client streams base64 into a fixed-length JSON body and sets HttpURLConnection.setFixedLengthStreamingMode; it does not use chunked transfer, multipart encoding, compression or transcoding. The progress callback is invoked with bytes copied from the original file and its total length. Calls run on Dispatchers.IO; the callback therefore runs on that worker thread. Keep queue scheduling, retry policy, transfer persistence and WorkManager ownership in Agent 06.

### Agent 07 — archive UI and mutations

Observe repository.state for snapshot.nodes, snapshot.revision, loading/saving flags, offline-cache status, session state, errors and conflict state. Use refresh() to fetch the full snapshot. The array order returned by the API is already the sibling order; do not sort or reconstruct it from IDs. CloudNode.position is a derived local ordinal and is never serialized to the wire.

Submit every archive mutation with saveArchive(updatedNodes, noteWrites, blobs, deletes). The repository always sends the full {"v":1,"nodes":[...]} index as a JSON string in the index property and uses the revision read from the most recent X-Rev. There is no operations/patch API. On HTTP 409, the repository does not retry. It fetches the current server index (and, for note saves, the latest note body where available), stores a CloudArchiveConflict containing the attempted local model, note writes, staged blob references, deletes, note draft and server snapshot, and exposes it through state. The UI must show/reconcile both versions before making a fresh save.

### Agent 08 — file reader/viewer

Use openFile(id, extension, originalName, download, range). It returns CloudFileResponse with statusCode, contentLength, contentType, optional contentRange, and a live inputStream.

The caller owns the response and must close it, preferably with use { response -> ... }, after consuming or abandoning the stream. Closing the handle closes the stream and disconnects the underlying HttpURLConnection. Stream to a file/cache in bounded buffers; never read the entire response into memory. The optional range must be a single bytes=start-end, bytes=start- or bytes=-suffixLength range. The server may answer 206 after Agent 02's range work. A 401 clears the local credential and surfaces CloudApiException(SESSION_EXPIRED); a 416 surfaces CloudApiException(RANGE_NOT_SATISFIABLE) including the safe Content-Range value where present. Network, timeout, 403 and other non-2xx results are typed failures. Cancellation owners must close an already-returned CloudFileResponse in their coroutine finally/cancellation path.

The route is /api/files/{id}.{extension}?name={encoded-original-name}; set download = true to add dl=1. The cookie is attached only to the configured origin. There is no download cache in this agent's implementation.

### Agent 09 — session UI and cleanup

Observe state.session. restoreSession() reads the encrypted local cookie and validates it with GET /api/auth/me before reporting an authenticated session. A 401 clears the encrypted credential and changes state to signed out. Network failures preserve the encrypted credential so validation can be retried later. signOut() attempts POST /api/auth/logout when a local cookie exists, then clears the encrypted local credential regardless of remote outcome. Do not request or expose the cookie; CloudRepository intentionally has no cookie getter.

## Route, payload and header matrix

| Route | Method | Request/response | Required headers and behavior |
|---|---|---|---|
| /api/auth/login | POST | JSON {"password":"..."}; success {"ok":true} | Accept: application/json, Content-Type: application/json, exact Origin, fixed Content-Length; capture only host-only nb_pw Set-Cookie with Secure, HttpOnly, SameSite=Strict, Path=/, Max-Age=1209600 and no Domain. |
| /api/auth/me | GET | JSON {"ok":true} | Accept: application/json, Cookie: nb_pw=...; no Origin header. |
| /api/auth/logout | POST | JSON {}; server clears cookie | Accept: application/json, Content-Type: application/json, exact Origin, cookie if present, fixed Content-Length. Local credential is cleared even on failure. |
| /api/index | GET | Full {"v":1,"nodes":[...]} snapshot | Accept: application/json, cookie; capture X-Rev verbatim. Do not derive it by reserializing JSON. |
| /api/notes/{id} | GET | UTF-8 HTML body text | Accept: text/plain, cookie; note IDs are validated. |
| /api/blob | POST | {"content":"{base64}","encoding":"base64"}; response {"sha":"{staging-id}"} | JSON content type, cookie, exact Origin, fixed Content-Length; original max 25 MiB, encoded body max 34 MiB. |
| /api/save | POST | {"rev":"...","index":"{full-index-json}","put":[...],"blobs":[...],"del":[...]} | JSON content type, cookie, exact Origin, fixed Content-Length. The index value is a JSON string. 409 is a manual reconciliation state. |
| /api/files/{id}.{extension} | GET | File bytes | Cookie, optional encoded name, dl=1, and one optional Range header. Response remains streaming. No Origin header. |

The client sends no Origin header on GET requests. Every POST uses exactly the normalized configured HTTPS origin, including a non-default port where present. Redirects are not followed, preventing credential forwarding. The client does not use bearer tokens, /api/auth/device, /api/auth/session, /api/nodes, /api/ops, PUT note routes or multipart uploads.

## Session and credential storage

- Accept only an HTTPS origin with a host and optional port; credentials, query, fragment and non-root paths are rejected. A root slash and explicit default port are normalized away.
- A successful login parses Set-Cookie and accepts only the contract's host-only nb_pw cookie. Cookie attributes are checked before persistence.
- The opaque value and expiry timestamp are serialized in memory, encrypted with AES/GCM/NoPadding using a 256-bit AndroidKeyStore key and written as an IV+ciphertext blob under noBackupFilesDir. AAD binds the ciphertext format/version. The stored origin is inside the encrypted payload; a mismatch clears the file. No plaintext cookie is written to preferences, databases or cache.
- Passwords are accepted as CharArray, used only for login and zeroed in finally; the UI clears its field after submission.
- The 14-day Max-Age becomes a local expiry timestamp. On restore, /api/auth/me validates the cookie. Every protected-call 401 clears it. There is no refresh or bearer exchange route.
- Changing the configured origin clears the prior origin's local credential. Cookie headers are added only after origin-bound store lookup. TLS certificate validation is the platform default; cleartext and redirects are disabled.

## Snapshot and offline cache

The repository parses the compact v1 fields id,p,k,t,s,c,u,i,d,m,z,f,x, validates IDs and hierarchy, and derives per-parent sibling ordinals while iterating the original nodes array. It does not sort the array. position is not serialized. The exact X-Rev string is retained alongside the decoded nodes.

The private app-files cache contains the configured origin, revision, fetch timestamp and exact index JSON text. It is written by atomic replacement. A cache entry for another origin or an invalid/corrupt document is not used. Note HTML, cookies and file bytes are never stored in this metadata cache. The cache supports offline metadata browsing; note bodies still require the authenticated API.

For saves, the client constructs the complete v1 index and sends it as a string, plus explicit put, blobs and del arrays. It validates note/file paths and opaque staging IDs locally. The returned revision replaces the previous revision. A 409 fetches the latest server snapshot/body for comparison and exposes both server and local forms; the stale request is never retried automatically.

## Ownership boundaries

Agent 05 owns only the following paths in this change: the cloud client package, CloudSession.kt, CloudRepository.kt, CloudSettings.kt, CloudNotesScreen.kt, this architecture document, the Agent 05 handoff and dedicated English/German cloud resource files.

Agents 06–09 should consume the published repository surface and keep their own worker, archive screen, file viewer/cache and session UI code in their assigned paths. Do not change frozen CloudApiContract.kt or shared CloudNode.kt in a feature branch without coordinator approval. Transfer.kt and UploadQueue.kt remain Agent 06-owned.
