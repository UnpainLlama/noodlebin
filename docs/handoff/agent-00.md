# Agent 00 — Foundation handoff

## 1. Objective status

**Foundation prepared for merge into `next`; Android CI on the latest PR head is the remaining check.**

The initial `next` branch was created from the recorded Noodlebin main commit. A dedicated `agent-00-foundation` branch was created from `next`. The Prism Gallery source project, GPL-3.0 license and cloud scaffolding were added to the dedicated branch. The database migration, preview binding placeholders, and CI workflows are included as source changes, but no local build or baseline test evidence is available. PR CI has passed the web tests; Android debug/release is still building. The acceptance gate remains open until successful Android build evidence is attached and owner-supplied Cloudflare IDs are configured.

## 2. Exact files changed

The complete diff is the authoritative list. Foundation additions/updates include:

- `android/**`: imported Prism Gallery Gradle project, resources, manifest, adjusted README and app Gradle dependency; cloud models, upload queue, and Compose screen/settings stubs.
- `.github/workflows/test.yml`: run existing web test suite for PRs targeting `next` and `main`.
- `.github/workflows/android.yml`: Android debug and release builds, APK artifact upload and APK byte-size summary.
- `migrations/0001_init.sql`: metadata-only D1 schema and parent/order index.
- `wrangler.toml`: retained existing production R2 binding; D1 and preview bindings are deferred pending real owner-provisioned resource IDs.
- `docs/api/contract-v1.md`: shared browser/Android API and authentication contract.
- `docs/deployment/cloudflare-bindings.md`: Cloudflare Pages deployment diagnosis and safe resource provisioning steps.
- `docs/architecture/node-model.md`: source-verified field semantics, ordering and R2 object mapping.
- `docs/architecture/foundation.md`: source provenance, security posture, unresolved API boundary and environment setup.
- `docs/handoff/agent-00.md`: this report.

## 3. Implementation summary

The Prism Gallery application is copied under `android/` without a nested Git repository, build outputs, signing keys or release signing configuration. Its declared Kotlin namespace `com.example.amoledgallery` and existing application ID `com.prismgallery.app` are preserved. GPL-3.0 license and source copyright notices are retained.

The manifest adds network permissions, rejects cleartext traffic and disables Android backup. Legacy backup XML and Android 12+ data-extraction XML explicitly exclude all app-data domains from cloud backup and device-to-device transfer. The release signing configuration and upstream signing certificate claims were removed; CI artifacts are unsigned. WorkManager KTX 2.9.1 is the only new Android dependency. Cloud node metadata and transfer models are defined once. The shared v1 API/auth contract is documented in `docs/api/contract-v1.md`; `CloudApiContract.kt` centralizes Android route/header constants, while the UI/repository/session/file/upload components remain stubs pending implementation against it.

The D1 schema maps verified node fields and derives `pos` from the order of each parent's entries in the existing index. Note HTML and file bytes remain in private R2.

## 4. Dependencies and contract notes

- Existing Gradle toolchain: AGP 8.5.2, Kotlin 2.0.21, Gradle 8.9, JDK 17.
- Added Android dependency: `androidx.work:work-runtime-ktx:2.9.1`.
- Networking contract: platform `HttpURLConnection` and `org.json` only.
- No endpoints, auth token structure, API response fields, upload routes, pagination, or retry semantics were invented.
- Production and preview D1 IDs and preview R2 bucket name are not yet configured. Do not deploy D1-backed handlers until the owner supplies distinct real resources.
- The inspected Noodlebin main tree contains no checked-in `index.json` fixture. The legacy importer rewrites IDs, so it must not be used as the ID-preserving migration path.

## 5. Commands and test evidence

| Check | Command / evidence | Result |
|---|---|---|
| Baseline web tests | `npm test` | Not run: local clone failed before repository files could be obtained because the environment could not resolve `github.com`. |
| Post-change web tests | GitHub Actions `R2 storage tests` [run 50824712959](https://github.com/UnpainLlama/noodlebin/actions/runs/50824712959) | **PASS** — `npm ci` and `npm test` completed successfully on the PR head. |
| Android debug/release build | GitHub Actions `Android builds` [run 50824712806](https://github.com/UnpainLlama/noodlebin/actions/runs/50824712806) | In progress at handoff update. The first attempt failed during SDK setup (`tools` package removed upstream); action was updated from v3 to v4. The current run has passed SDK setup and is executing the Gradle debug/release build. |
| SQLite schema smoke test | In-memory Python `sqlite3` execution of the migration SQL | PASS — table and index created; invalid kind, bookmark and negative-size constraints rejected. This does not replace a D1 test. |

Exact failed baseline retrieval command:
`git clone --depth=1 --branch main https://github.com/UnpainLlama/noodlebin.git /tmp/noodlebin-agent00`
Result: `fatal: unable to access 'https://github.com/UnpainLlama/noodlebin.git/': Could not resolve host: github.com`.

Cloudflare Pages initially reported a preview build failure for commit `098cd7c`. The exact dashboard log was inaccessible through the available GitHub integration. The Wrangler placeholder D1 IDs and preview bucket name were removed from active configuration; Cloudflare later reported a successful preview deployment for commit `f6fcd49`. This points to the placeholder bindings as a likely cause, but the exact error line remains unconfirmed. The preview deployment is not a D1 integration test.

## 6. Known defects and limitations

- Cloud APIs and UI are stubs, not an operational integration.
- Application ID is preserved from the source project; confirm that this existing store identity is the intended deployment identity before release.
- Preview and production D1 identifiers and preview R2 bucket name must be supplied by the owner.
- No checked-in archive fixture was available to test lossless migration or sibling ordering.
- No Android APK size is reported here until CI creates actual APK artifacts.
- The first PR may require a follow-up run after workflow definitions are present on the base branch, depending on GitHub Actions workflow policy.

## 7. Security and data impact

No secrets, `.dev.vars`, keystores, signing configs, local databases, APKs or private archive files were added. The Android manifest disallows cleartext and Android backup. The production bucket name remains the existing root binding only; preview has a separate placeholder bucket. No production D1/R2 access, migration, or deployment was performed. No production data was changed.

## 8. Outstanding work

1. Replace D1 and preview R2 placeholders with owner-provisioned, isolated resources after dashboard review.
2. Implement the documented v1 Noodlebin API/auth contract in the D1-backed backend and add integration tests.
3. Add synthetic migration fixtures and tests that prove ID, metadata, hierarchy and sibling-order preservation.
4. Implement D1-backed metadata APIs and authenticated R2 body/file endpoints in their assigned owners' paths.
5. Implement Android cloud UI, authentication, downloads, uploads and offline queue behavior against that contract.
6. Obtain successful PR CI evidence for Android debug/release on the current head; the earlier Android run passed and reported 69,801,651-byte debug and 5,114,515-byte unsigned release artifacts.
7. Review and merge the pull request only through the repository's normal review process.

## 9. Pull request

Draft PR: [#2 — Agent 00: establish Android integration foundation](https://github.com/UnpainLlama/noodlebin/pull/2), from `agent-00-foundation` into `next`. The PR remains open and unmerged. No merge is performed by Agent 00.
