# Agent 02 — R2 Uploads, Thumbnails and Media Delivery

## Copy-ready prompt
You are Agent 02, implementing protected R2 multipart upload, thumbnails, file delivery and streaming. Use Codex. Read shared docs. Start after Agent 0 freezes contracts.

## Owned paths
- functions/api/upload/**
- functions/api/thumbs/**
- functions/api/files/**
- functions/_lib/files.js
- docs/handoff/agent-02.md

Do not edit auth middleware, other API routes, schema, Wrangler, web, Android or Agent 10 tests.

## Tasks
1. Inspect existing R2 helpers; preserve keys.
2. POST /api/upload {name,size,mime} returns {id,ext,uploadId,partSize}; partSize=10 MiB.
3. PUT /api/upload/{id}.{ext}?uploadId=...&part=n uploads part and returns {etag}; validate auth, upload ID, part number, length and ownership.
4. POST /api/upload/{id}.{ext}?uploadId=... with {parts:[...]} completes files/{id}.{ext}. Validate part list/ETags.
5. DELETE safely aborts multipart upload; repeatable and upload-bound.
6. Validate filename, extension, MIME, size, content where practical and IDs. Server generates keys. Never overwrite existing object.
7. PUT/GET /api/thumbs/{id}; JPEG <=200 KB; key thumbs/{id}.jpg; check node authorization.
8. GET /api/files/{id}.{ext} supports Range, correct 206/Content-Range/Content-Length/Accept-Ranges and safe invalid-range handling. MP4/WebM inline; other types safe Content-Disposition.
9. Authenticate every read; keep bucket private.
10. Document abandoned staging/multipart cleanup and coordinate lifecycle with Agents 0/10.
11. Verify large upload/seeking locally or preview. Target >100 MB subject to current verified Cloudflare limits; don't assume historical quotas.
12. Provide tests/fixtures to Agent 10; do not edit its paths.

## Constraints
Agent 1 owns auth and purge routes. Coordinate object deletion helper via handoff. Agent 0 owns Wrangler/schema. No production data, public bucket or unapproved library.

## Acceptance
Multipart initiation/parts/complete/abort work; interruption/retry doesn't corrupt/duplicate; collisions prevented; thumbnails validate; authenticated Range works; MP4/WebM seek; R2 private.

## Handoff
Use handoff template: protocol, verified limits, key rules, range examples, preview environment and Agent 1 purge-helper notes.