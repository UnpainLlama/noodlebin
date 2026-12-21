# Testing, Security and Release Gates

## Baseline
Run current Noodlebin npm test before edits; don't rely on historical test counts. Verify actual Android JDK/SDK/build settings. Current READMEs describe old 25 MB cap and offline-only Android design; inspect source.

## Backend tests
Auth/expiry/bearer/session/cookie/Origin/CSRF/throttle/401; D1 order, atomic/idempotent ops, duplicate IDs, move cycles, trash/restore/purge, importer preservation and no R2 changes; notes 2 MB/revision/409; multipart init/parts/complete/abort, invalid metadata, collisions; thumbnails; authenticated reads; Range 206/416 and Content-Range; inline MP4/WebM; private R2.

## Web tests
Existing menus/actions; nodes from /api/nodes; ops not whole-index saves; notes API; preserve both versions on conflict; multipart progress/retry; embeds without chrome; four styles × two modes; mobile/reduced motion.

## Android tests
Gallery works signed out/offline; HTTPS sign-in; Keystore token lifecycle; WebView origin restrictions; notes visible on web; WorkManager resume/idempotency; opt-in/Wi-Fi backup; phone deletion doesn't delete cloud; offline files open in airplane mode; cache clear preserves kept files; all styles/navigation/upload entry points work.

## Security review
Inspect manifest/cleartext, token storage/backup, WebView JS/file/content/mixed-content/navigation, URL validation, auth on all routes, Origin/CSRF, rate limiting, private R2, input validation, response headers, secrets/logs, staging lifecycle and GPL notices. Private data exposure or credential compromise is release-blocking.

## Privacy and licensing
Prism currently describes itself as offline-only/no Internet permission. Update docs to explain network permission, cloud data flows, local data, opt-in album backup, signed-out local usage, sign-out and deletion semantics. Do not claim no telemetry unless verified. Preserve GPL-3.0/copyright and document combined source obligations.

## Release gates
Web tests and Android debug/release CI pass; phone checklist passed/failed/not run; no unresolved critical/high issue; import dry-run and rollback reviewed; production D1/R2 IDs confirmed; data reconciled; applicationId/version/signing plan confirmed; privacy/licensing complete; Agent 11 recommends readiness; owner explicitly approves production migration/deploy. Agent 11 cannot deploy or migrate production.

## Manual phone checklist
Fresh install; local gallery signed out; sign in to preview; browse; edit note and verify web; upload photo/video from selection and detail; interrupt/resume; enable test-album backup; verify Wi-Fi; download and keep offline; airplane mode; sign-out cleanup; all styles; Back navigation; background/restart; notifications/storage.

Use synthetic files, not private data. Never test on production.