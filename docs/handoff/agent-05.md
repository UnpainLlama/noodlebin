# Agent 05 handoff — Android Noodlebin v1 client

## Objective status

Implemented the native Android client foundation against the existing Noodlebin v1 contract. The implementation uses the signed host-only nb_pw cookie, the exact API routes/payloads, an Android Keystore AES-GCM credential file, an ordered full-index cache and revision-safe saves. Public repository interfaces for Agents 06–09 are documented in [android-cloud-client.md](../architecture/android-cloud-client.md).

The pull request is intended for next and must remain open and unmerged.

## Changed files

- android/app/src/main/java/com/example/amoledgallery/cloud/client/CloudOrigin.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/client/SecureCookieStore.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/client/CloudIndexCodec.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/client/CloudHttpClient.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/client/DefaultCloudRepository.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudSession.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudRepository.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudSettings.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudNotesScreen.kt
- android/app/src/main/java/com/example/amoledgallery/cloud/CloudStrings.kt
- android/app/src/main/res/values/strings_cloud.xml
- android/app/src/main/res/values-de/strings_cloud.xml
- docs/architecture/android-cloud-client.md
- docs/handoff/agent-05.md

Frozen CloudApiContract.kt and CloudNode.kt were read but not edited. CloudFiles.kt, CloudScreen.kt, CloudViewer.kt, Transfer.kt, UploadQueue.kt, Gradle files, manifest, navigation, backend and Agent 10 test paths were not edited.

## HTTP route/payload/header matrix

| Route | Method | Payload/response | Client behavior |
|---|---|---|---|
| /api/auth/login | POST | {"password":"..."} → {"ok":true} + Set-Cookie | Exact Origin, JSON headers and fixed Content-Length; only the contract's host-only 14-day nb_pw cookie is accepted. |
| /api/auth/me | GET | {"ok":true} or 401 | Same-origin Cookie header; no Origin. Used to validate restored sessions. |
| /api/auth/logout | POST | {} → {"ok":true} | Exact Origin and cookie; local encrypted credential cleared in all cases. |
| /api/index | GET | Full {"v":1,"nodes":[...]} plus X-Rev | Exact X-Rev retained; node order and compact metadata preserved. |
| /api/notes/{id} | GET | UTF-8 note HTML | Authenticated, ID-validated native text operation. |
| /api/blob | POST | Base64 JSON → {"sha":"{staging-id}"} | Fixed Content-Length streaming, 25 MiB original limit, 34 MiB encoded body limit. |
| /api/save | POST | rev + full index JSON string + put/blobs/del | Exact Origin, fixed Content-Length, complete index; 409 is never auto-retried. |
| /api/files/{id}.{ext}?name=... | GET | File byte stream | Authenticated, optional dl=1 and Range, streamed without full in-memory buffering. |

All POST requests use Origin exactly equal to the configured HTTPS origin. GET requests do not send Origin. No bearer token, device-token/session exchange, /api/ops, PUT note route, multipart upload or direct D1/R2 call was introduced.

## Session credential storage and expiry

The origin is normalized and restricted to HTTPS with no credentials, query, fragment or non-root path. Login accepts only a matching nb_pw Set-Cookie with Path=/, Max-Age=1209600, Secure, HttpOnly, SameSite=Strict and no Domain attribute. The opaque value, configured origin and expiry timestamp are encrypted together with AES-GCM under an AndroidKeyStore key; ciphertext is stored only in noBackupFilesDir. No cookie or password is persisted in ordinary preferences, metadata cache or logs. Password CharArray values are zeroed after login. Restored credentials are validated with /api/auth/me; a protected-call 401 removes the credential and marks the session signed out. Sign-out attempts the server logout and always clears local state.

## Snapshot, revision and cache design

GET /api/index supplies the full compact index and X-Rev. The client preserves the exact header value, compact metadata and array order. CloudNode.position is derived per parent and is not sent on the wire. The cache stores only origin, exact index JSON, revision and timestamp in app-private files, using atomic replacement. It excludes note bodies and credentials.

Every save contains rev, index as a full JSON string, and the exact put, blobs and del shapes. Note content is written through put:[{"path":"notes/{id}.html","content":"..."}]. Staged files are published only through blobs:[{"path":"files/{id}.{ext}","sha":"{staging-id}"}] in the same save as the index node. 409 triggers a fetch of the latest server index and (for note saves) current note body, while retaining the attempted local nodes/draft in CloudArchiveConflict. The client never retries a stale payload automatically.

## Stable downstream interfaces

- Agent 06: stageFile(File, onProgress), stageContentUri(Uri, onProgress), CloudStagedBlob(stagingId, sizeBytes), saveArchive(nodes, noteWrites, blobs, deletes) with CloudBlobCommit(path, stagingId).
- Agent 07: state: StateFlow<CloudRepositoryState>, refresh(), saveArchive(...), CloudArchiveConflict for revision conflicts.
- Agent 08: openFile(id, extension, originalName, download, range): CloudFileResponse; response owns a stream/connection and must be closed. 401/416 are typed errors.
- Agent 09: state.session, restoreSession() and signOut(); the cookie is not exposed.

Detailed signatures, error behavior, progress thread, stream ownership/cancellation and all route headers are in [android-cloud-client.md](../architecture/android-cloud-client.md).

## Build and test results

Commands required by the assignment:

- cd android && ./gradlew --no-daemon assembleDebug — NOT RUN in this source-editing session.
- cd android && ./gradlew --no-daemon assembleRelease — NOT RUN in this source-editing session.
- cd android && ./gradlew --no-daemon test — NOT RUN in this source-editing session.

No test pass is claimed. Repository CI results should be reviewed on the pull request before merge. No new Gradle dependency or test-owned path was added.

## Known limits and unresolved dependencies

- The notes screen uses a native HTML-source text editor and a plain-text preview; it deliberately avoids a WebView and is not a WYSIWYG HTML editor.
- The file stream boundary is available, but download caching/viewer UI and WorkManager scheduling remain with Agents 08 and 06 respectively.
- Byte-range support is optional at this boundary and will be exercised once Agent 02's server implementation is available.
- The backend v1 handlers and owner-provisioned D1/R2 staging resources must be tested in the appropriate non-production environment; this client task did not access them.

## Production and PR status

No production credentials, cookies, secrets, D1/R2 resources or live archive data were accessed. No deployment, migration or production data change was performed.

- PR URL: https://github.com/UnpainLlama/noodlebin/pull/7
- Implementation commit SHA: 969e1d4455651b1ccfee120c399d143bc32ffafb
