# Agent 06 — Android Upload Queue and Album Backup

## Copy-ready prompt
You are Agent 06, implementing persistent uploads and opt-in album backup. Use Codex. Read shared docs. Start after Agent 0 defines UploadQueue/Transfer and Agent 2 freezes multipart protocol.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/upload/**
- UploadSettings implementation assigned by Agent 0
- docs/handoff/agent-06.md

Do not edit shared contracts, Gradle, manifest, MainActivity, Selection, MediaDetailScreen or backend.

## Tasks
1. Inspect MediaStore/source URI and background work.
2. UploadQueue enqueue/retry/cancel via WorkManager, unique stable work and persistent transfer IDs.
3. Keep source URIs readable in background; handle revoked permissions/missing files.
4. Multipart: POST /api/upload {name,size,mime}; 10 MiB parts; persist uploadId/completed parts/ETags; resume verified part; POST completion; safe abort.
5. Upload original bytes; no compression/transcoding. Thumbnail only as client contract requires.
6. Create addFile only after completion; retry cannot duplicate nodes.
7. Progress, paused, retrying, failed/completed states and notifications.
8. Album backup off by default and opt-in per selected album; Wi-Fi only default. Remember uploaded items; avoid duplicates; never scan unselected albums.
9. Disabling backup stops future scans/queues but doesn't delete cloud files. Phone deletion doesn't delete cloud; cloud purge doesn't delete phone originals.
10. Handle process death/network interruption; no aggressive polling.
11. Dedicated English/German strings following LanguageState; don't edit Strings.kt.
12. Test matrix to Agent 10.

## Constraints
WorkManager 2.9.x only pre-approved library. Agent 2 server upload; Agent 5 auth; Agent 9 UI entry. Never log file paths/tokens. No upload without opt-in.

## Acceptance
One/many URIs enqueue; transfer survives restart/network loss; resume without duplicates; progress visible; backup opt-in/Wi-Fi default; phone/cloud deletion independent; failures recoverable.

## Handoff
Use handoff template: state model, unique work, part persistence, dedup key, notifications and interruption evidence.