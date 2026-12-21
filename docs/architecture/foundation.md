# Foundation architecture and integration decisions

## Branch and source provenance

- Noodlebin `main` at foundation start: `5dad7a1152f94ab7639e0373d28e5e9a5e01d7b7`.
- Prism Gallery `master` at import: `2cb4adc008abcefd3b1f7481583040aa76239306`.
- Integration branch `next` was created from that exact Noodlebin main commit.
- Agent branch `agent-00-foundation` was created from `next`.
- Prism source is GPL-3.0; preserve `android/LICENSE` and source copyright notices.

## Android identity and build

The imported Gradle project preserves:
- Kotlin namespace: `com.example.amoledgallery`.
- Application ID: `com.prismgallery.app` (already explicitly declared by the Prism source).
- Java/Kotlin target: 17; Android Gradle Plugin 8.5.2; Kotlin 2.0.21; Gradle wrapper 8.9.

The only added Android dependency is WorkManager KTX 2.9.1. HTTP transport and JSON handling are constrained to platform `HttpURLConnection` and `org.json`; no extra networking library is approved. The upload queue and cloud UI are compile-ready stubs pending an agreed API contract.

Android manifest posture:
- `INTERNET` and `ACCESS_NETWORK_STATE` permissions are present for cloud features.
- `android:usesCleartextTraffic="false"` rejects cleartext HTTP.
- `android:allowBackup="false"` disables Android Auto Backup. `@xml/backup_rules` excludes all app data on older Android versions; `@xml/data_extraction_rules` excludes all app data from both cloud backup and device-to-device transfer on Android 12+. `android:usesCleartextTraffic="false"` is independent of this backup posture. Do not persist session credentials in plaintext or export them through another mechanism.

No release signing configuration, keystore, or keystore properties were imported.

## Backend data boundaries

- D1 binding name: `DB`; metadata table and order mapping are defined by `migrations/0001_init.sql`.
- Existing production R2 bucket binding remains named `BUCKET` and points to the pre-existing `noodlebin-data` bucket in the root Wrangler configuration.
- Preview uses separate owner-provisioned D1 and R2 resources. The preview identifiers are placeholders until the owner supplies real, distinct resources.
- Note bodies and file bytes remain in private R2. D1 must not store these bodies or bytes.
- R2 public access must remain disabled.

The active Wrangler configuration retains only the existing production R2 binding. It deliberately omits D1 and preview storage bindings until real production/preview resources are owner-provisioned. See `docs/deployment/cloudflare-bindings.md`. Do not run `wrangler pages deploy`, `wrangler d1 migrations apply`, or remote preview commands until resource IDs and preview isolation have been reviewed.

## Shared API and authentication contract

The canonical v1 wire contract is `docs/api/contract-v1.md`. It preserves the current browser Pages Functions routes and payloads for Android: HTTPS same-origin calls, the signed 14-day `nb_pw` HttpOnly cookie, exact `Origin` on POST, `X-Rev` optimistic concurrency, note bodies in private R2, staged uploads and `409` conflicts. Android transport remains `HttpURLConnection` plus `org.json`. The API contract does not imply that D1-backed server handlers or Android networking are already implemented.

## Backup and privacy

Cloud credentials, signing keys, keystores, `.dev.vars`, build outputs, local databases and user data are excluded from the import. No production D1/R2 resources were accessed or modified by foundation work.
