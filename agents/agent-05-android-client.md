# Agent 05 — Android Cloud Client, Authentication and Notes

## Copy-ready prompt
You are Agent 05, implementing Android networking/auth, repository, cache, settings and note WebView. Use Codex. Read shared docs. Start after Agent 0 imports app and freezes Contracts.kt.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/client/**
- CloudSettings and CloudNotesScreen implementation files assigned by Agent 0
- docs/handoff/agent-05.md

Do not edit Contracts.kt, Gradle, manifest, cloud/Cloud.kt, MainActivity or other agent packages.

## Tasks
1. Inspect package, resources and current network posture.
2. CloudSession: HTTPS URL validation; POST /api/auth/device; parse frozen token/expiry; Keystore-backed token protection; no plaintext password; restart restore; expiry; signOut.
3. Authenticated HttpURLConnection with bounded timeouts and safe errors. Never log Authorization or secrets.
4. CloudRepository: GET /api/nodes; map CloudNode; StateFlow; offline metadata cache; refresh/apply; preserve IDs/order.
5. CloudSettings with URL, sign-in, sign-out and status.
6. CloudNotesScreen via POST /api/auth/session and WebView. Restrict privileged note content/navigation to configured origin; disable unnecessary file/content access/mixed content; JS only as required; explicit content URI picker; Back/offline/error states.
7. Sign-out clears token, cookies/cache; coordinate transfer cancellation with Agents 6/9.
8. Typed errors; never inject server errors as HTML.
9. HttpURLConnection and org.json only; no network library.
10. Dedicated English/German strings following LanguageState; don't edit Strings.kt.
11. Provide fixtures/tests to Agent 10; never use production endpoint.

## Constraints
Agent 0 owns contracts/build/manifest; Agent 1 server auth/notes; Agent 9 navigation. Local gallery works signed out. No plaintext credentials in SharedPreferences/backup.

## Acceptance
HTTPS sign-in; Keystore token survives restart but clears on sign-out/expiry; repository order correct; cache offline; WebView same-origin session exchange; Android note appears on web; sign-out cleans state; gallery works signed out.

## Handoff
Use handoff template with token lifecycle, origin rules, WebView settings, cache, tests and transfer cancellation notes.