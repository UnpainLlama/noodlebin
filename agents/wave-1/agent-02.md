# Agent 02 — R2 File Delivery and Range Requests

## Standalone launch prompt

You are Agent 02 in the Noodlebin × Prism Gallery integration. This prompt is self-contained. Follow it and the merged API contract; do not rely on another agent's chat history.

## Repository and branch

- Repository: **UnpainLlama/noodlebin**
- Integration target: **next**
- Last confirmed next HEAD when this prompt was prepared: **3c211a348d15ae2c51fe4bde9a1136f4249ef0ef**
- Create your own branch from the latest fetched next: **agent-02-r2-range**
- Open a PR targeting next. Do not merge it.
- Verify access in your own Codex session. Never request, display, log or commit secrets.

## Source of truth — mandatory

Read:
- docs/api/contract-v1.md
- docs/architecture/node-model.md
- functions/api/files/[name].js
- functions/_lib/files.js
- functions/_lib/store.js (read for its R2 object conventions; Agent 01 owns it)
- functions/_middleware.js (read only; Agent 01 owns it)

The current service uses a private Cloudflare R2 bucket. Every file read must pass through the authenticated Pages API. Never expose a public R2 URL or bucket binding.

## Contract alignment — do not reintroduce the superseded protocol

The v1 file route is:

**GET /api/files/{id}.{extension}?name={original-name}**

Add dl=1 to force attachment download. The route is protected by the existing nb_pw cookie middleware. File keys remain files/{id}.{extension}.

The existing upload/save flow is:
- POST /api/blob stages one file as base64 JSON, returns {"sha":"..."}, and has a 25 MiB original-file limit.
- POST /api/save publishes the staged blob through the blobs[] field in the full archive save.

Do NOT implement or introduce:
- POST /api/upload multipart initiation/completion/abort.
- A 10 MiB part protocol or a new uploadId/ETag payload.
- A second authentication mechanism or direct R2 access from Android.
- A thumbnail API without a separately approved addition to docs/api/contract-v1.md.

Those belong to an earlier, superseded design and do not match the merged v1 contract.

## Mission

Improve authenticated R2 file delivery with correct HTTP byte-range support, safe inline media handling and clear cleanup/thumbnail recommendations for the next contract revision. Do not change the existing v1 request/response shapes.

## Ownership — edit only these paths

- functions/api/files/[name].js
- functions/_lib/files.js
- docs/handoff/agent-02.md

You may create files under functions/api/thumbs/** only after the coordinator explicitly approves a documented additive thumbnail route and the API contract change is merged. Until then, write a proposal in your handoff and do not add the endpoint.

Do not edit:
- functions/_middleware.js, functions/_lib/store.js, functions/api/blob.js or functions/api/save.js (Agent 01 owns these).
- wrangler.toml, migrations, Android, public web code or Agent 10's tests/**.
- docs/api/contract-v1.md without coordinator approval.

## Required implementation

1. Preserve route shape, ID/extension validation, authenticated access, safe content disposition and current name/dl=1 behavior.
2. Implement single-range Range: bytes=... support for R2 objects using the Cloudflare R2 Workers API correctly. Verify the current official Cloudflare API semantics before relying on a range option; do not download the full object and slice it in memory.
3. For a valid range, return 206 Partial Content with accurate Content-Range, Content-Length and Accept-Ranges: bytes. Return 200 with Accept-Ranges: bytes when no Range header is sent.
4. Support normal, open-ended and suffix byte ranges. Reject malformed, unsupported multi-range or unsatisfiable requests safely with 416 Range Not Satisfiable and Content-Range: bytes */{total-size} when the object size is known.
5. Do not trust client MIME headers or filenames. Determine inline MIME from the extension allowlist. All HTML, SVG, XML, scripts and unknown types must remain attachment downloads with safe headers.
6. MP4 and WebM may be added to the inline allowlist only after correct range responses and media-seeking behavior have been demonstrated. Do not claim video seeking works without evidence.
7. Preserve private/no-store or private caching policy and security headers appropriate to authenticated file bodies. Avoid leaking object keys or bucket details in errors.
8. Handle missing objects, malformed IDs/extensions and missing R2 bindings with safe responses.
9. Consider conditional/range edge cases only where they can be implemented and tested reliably; do not add undocumented behavior that breaks existing clients.
10. The existing _staging/{sha} upload lifecycle is owned by Agent 01's store implementation. Document the retention/cleanup gap and propose a safe TTL/lifecycle approach, but do not alter staging code or Cloudflare resource configuration.

## Thumbnail contract gap

The architecture notes mention private R2 objects at thumbs/{id}.jpg, but the merged v1 API contract does not currently define a thumbnail read/write endpoint or payload. Do not invent one. In docs/handoff/agent-02.md, propose a minimal additive API (method/path, auth, MIME, size limit, object key, cache policy and node-access checks) and identify which client work would depend on it. Wait for coordinator approval before implementation.

## Tests and evidence

- Use synthetic objects only; never use private archive files.
- Demonstrate full GET and valid 206 ranges for start/end, open-ended and suffix forms.
- Demonstrate correct 416 behavior for malformed/unsatisfiable ranges.
- Verify Content-Length, Content-Range, Accept-Ranges, Content-Disposition and MIME decisions.
- Verify HTML/SVG/unknown files remain attachments and that MP4/WebM inline behavior is only enabled after successful seeking tests.
- Provide route test cases to Agent 10; do not edit its test directory.
- Record exact commands and results. No production R2 access or deployment.

## Completion and handoff

Open a PR into next, leave it open for review, and provide docs/handoff/agent-02.md with:
1. Exact files changed and implementation summary.
2. Cloudflare R2 range method used and supporting official documentation reference.
3. Range examples with status/headers and test results.
4. MIME/inline policy and any media-seeking evidence.
5. Known defects, platform limits and limitations.
6. Thumbnail API proposal, explicitly marked not implemented unless approved.
7. Staging cleanup proposal and coordination notes for Agent 01.
8. Confirmation that only synthetic objects were used and production was untouched.
9. PR URL and commit SHA.