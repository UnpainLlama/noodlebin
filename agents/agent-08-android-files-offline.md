# Agent 08 — Android Downloads, Offline Cache and Viewer

## Copy-ready prompt
You are Agent 08, implementing CloudFiles, downloads, keep-offline, save-to-device and CloudViewer. Use Codex. Read shared docs. Start after Agent 0 freezes contracts; coordinate with Agent 2.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/files/**
- CloudViewer implementation assigned by Agent 0
- docs/handoff/agent-08.md

Do not edit shared contracts, Cloud.kt, manifest/Gradle, MainActivity, browser, upload or server.

## Tasks
1. Inspect Prism photo/video viewer and cache; reuse where practical.
2. Authenticated GET /api/thumbs/{id} with safe cache.
3. localCopy with managed cache/offline storage.
4. Resumable GET /api/files/{id}.{ext} using Range; verify Content-Range and bytes before append.
5. keepOffline(node,on) stores selected files persistently, separate from evictable cache.
6. saveToDevice using Android storage/content URI APIs and user-facing flow.
7. Reuse Prism viewer for photos/videos from verified local copies. Other types open with correct MIME and content URI grants.
8. Report cache usage. clearCache removes transient only, not kept files.
9. Downloading/progress/unavailable/corrupt/offline states.
10. Verify airplane-mode access for kept files.
11. Local/cache deletion never deletes cloud objects.
12. Provide fixtures to Agent 10.

## Constraints
Agent 2 server file/range; Agent 5 auth/client; Agent 9 navigation; Agent 0 contracts. No public R2 URLs or unapproved downloader library.

## Acceptance
Thumbnail cache; resumable downloads; airplane-mode access; Save to device; Prism viewer reuse; content URI for other types; cache clear preserves offline; local removal preserves cloud.

## Handoff
Use handoff template: state machine, Range verification, storage/eviction policy, content URI and airplane-mode evidence.