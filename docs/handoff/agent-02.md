# Agent 02 — R2 file delivery handoff

## 1. Files changed

- `functions/api/files/[name].js`: retained the authenticated v1 route, added pre-validated single-range reads through the private R2 binding, 206/416 responses and safe generic storage errors.
- `functions/_lib/files.js`: retained the inline MIME allowlist and filename helpers; added single-range validation and normal/open-ended/suffix range normalization.
- `docs/handoff/agent-02.md`: this implementation, verification and follow-up report.

No other paths were changed. The v1 upload protocol and `/api/files/{id}.{extension}?name=...` URL remain unchanged; `dl=1` still forces attachment mode. No multipart upload endpoints, thumbnail endpoint, Android changes, middleware changes, store changes or contract edits were made.

## 2. R2 range implementation

The route calls the existing private Pages R2 binding only after the existing `nb_pw` cookie middleware has authenticated the request. It never returns a public R2 URL or binding.

For a valid single-range request, the handler:
1. Rejects malformed, unsupported and multi-range header syntax before calling R2. This is necessary because R2 treats those forms as a full-object read.
2. Calls `BUCKET.get(key, { range: request.headers })`. R2 parses the range and streams only the requested bytes from the same object version used to produce the metadata.
3. Uses `R2ObjectBody.range` and `R2ObjectBody.size` to construct the response headers. It checks that returned range metadata matches the requested range.
4. On R2 error 10039, calls `head()` only to obtain the current size for the 416 response.

The handler does not fetch the whole object and slice its body in JavaScript. The parser supports normal, open-ended and suffix ranges; it rejects malformed units, empty ranges and multi-range headers. Zero suffixes, reversed ranges, empty-object ranges and starts beyond EOF return 416. A suffix larger than the file is normalized to the complete representation, still returned as 206. An explicit range covering the whole representation is also returned as 206.

Official Cloudflare references:
- Workers API — R2 ranged reads and `R2ObjectBody.range`: https://developers.cloudflare.com/r2/api/workers/workers-api-reference/#ranged-reads
- Workers usage — “Handle range requests”, including passing request headers to `get()`, `head()` after error 10039 and `Content-Range`: https://developers.cloudflare.com/r2/api/workers/workers-api-usage/#handle-range-requests
- R2 error code 10039 (`InvalidRange`): https://developers.cloudflare.com/r2/api/error-codes/

Cloudflare documents that passing a `Headers` object as `range` makes R2 parse a single byte range, but malformed and multiple ranges are treated as a full-object read. This handler validates the syntax first and then passes `request.headers` as documented. If the object changes or the range is otherwise unsatisfiable and R2 throws an error ending in `(10039)`, the handler obtains the size with `head()` and returns 416.

## 3. Expected range response matrix

The following cases use a synthetic 10-byte object (bytes 0–9). These are route test expectations for Agent 10; no live R2 request was made in this editing environment.

| Request | Expected status | Required range headers |
|---|---:|---|
| No `Range` | 200 | `Accept-Ranges: bytes`, `Content-Length: 10`; no `Content-Range` |
| `Range: bytes=2-5` | 206 | `Content-Range: bytes 2-5/10`, `Content-Length: 4`, `Accept-Ranges: bytes` |
| `Range: bytes=7-` | 206 | `Content-Range: bytes 7-9/10`, `Content-Length: 3`, `Accept-Ranges: bytes` |
| `Range: bytes=-3` | 206 | `Content-Range: bytes 7-9/10`, `Content-Length: 3`, `Accept-Ranges: bytes` |
| `Range: bytes=0-9` | 206 | `Content-Range: bytes 0-9/10`, `Content-Length: 10`, `Accept-Ranges: bytes` |
| `Range: bytes=10-` | 416 | `Content-Range: bytes */10`, `Content-Length: 0`, `Accept-Ranges: bytes` |
| `Range: bytes=5-3` | 416 | `Content-Range: bytes */10` |
| `Range: items=2-5` | 416 | `Content-Range: bytes */10` |
| `Range: bytes=0-1,4-5` | 416 | `Content-Range: bytes */10` |
| `Range: bytes=-0` | 416 | `Content-Range: bytes */10` |

The 206 responses must also preserve the same safe `Content-Disposition` choice as a full response. Tests should verify the streamed bytes, not only headers. Full GET and range responses keep `Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff` and the restrictive per-mode CSP. 416 responses use `private, no-store`.

## 4. MIME and inline policy

The URL extension alone selects the allowlisted inline type. Client MIME headers and the `name` query parameter do not affect it. Existing raster images, PDF and audio types remain inline unless `dl=1`; all other extensions (including HTML, SVG, XML, script and unknown types) remain `application/octet-stream` attachments with `nosniff` and a sandbox CSP.

MP4 and WebM were not added to the inline allowlist. Browser video seeking was not demonstrated, so no seeking claim is made. The content disposition continues to use the sanitized `name` value and the existing UTF-8 filename encoding.

## 5. Tests, evidence and limitations

- Source files and the six mandatory contract/architecture/runtime paths were read from `next`; no production data was accessed.
- The checked-in `npm test` script runs syntax checks for three browser scripts and `node --test tests/*.test.js`. Existing tests cover image-download helpers, R2 store behavior and save policy, but not this route.
- A temporary harness in `/tmp/agent02-range-test` exercised the current route and helper logic with a synthetic 10-byte object and a mock R2 `head()`/`get()` binding. Exact commands:
  ```sh
  cd /tmp/agent02-range-test
  node --check functions/_lib/files.js
  node --check 'functions/api/files/[name].js'
  node --test test.mjs
  ```
- Result: both syntax checks passed; `node --test test.mjs` passed **6/6** tests covering full GET, start/end/open-ended/suffix/full-object 206 ranges, byte-for-byte bodies, malformed/unsupported/multi/unsatisfiable 416 responses, range headers, MIME/disposition, `dl=1`, `If-Range`, and rejecting malformed ranges before R2 `get()`.
- The temporary harness is not committed and mocks the R2 binding; it does not prove Cloudflare runtime behavior. This GitHub-only editing environment did not provide a full repository checkout, Wrangler runtime or bound R2 instance, so `npm ci`, the repository `npm test` suite and real Workers/R2 stream or browser media-seeking tests were not run. Do not treat mock results as deployed R2 integration evidence.
- Agent 10 should add synthetic route tests for full GET; start/end, open-ended and suffix ranges; a range spanning the full object; malformed/unsupported/multiple/unsatisfiable ranges; empty objects; R2 error 10039; missing objects/binding; and byte-for-byte response body checks.
- Also assert `Content-Length`, `Content-Range`, `Accept-Ranges`, ETag, disposition, MIME, `dl=1`, and security/cache headers on the appropriate status paths.
- `If-Range` currently suppresses Range processing and returns a full 200 response, following Cloudflare's conservative example. Validator-aware conditional range handling is intentionally deferred rather than partially implemented.

## 6. Thumbnail API proposal — not implemented

The architecture mentions private objects at `thumbs/{id}.jpg`, but v1 does not define a thumbnail endpoint. A future additive contract could specify:

- `PUT /api/thumbs/{id}.jpg`: same `nb_pw` cookie authentication and same-origin POST/PUT Origin check; raw `image/jpeg` request body; maximum 512 KiB; store only at `thumbs/{id}.jpg`.
- `GET /api/thumbs/{id}.jpg`: same authenticated session; fixed `image/jpeg` MIME; `X-Content-Type-Options: nosniff`; `Cache-Control: private, max-age=300`; never redirect to or expose R2.
- Both methods must validate the 8–16 lowercase alphanumeric ID and verify against the current archive metadata that the node exists, is a live `file` node and is not trashed before reading/writing its thumbnail. Reject absent, folder, note and trashed nodes without revealing object existence.
- The contract should define whether the server validates JPEG signatures/dimensions and whether thumbnail generation is client-side. The 512 KiB limit is a proposal, not a current contract limit.

Client dependencies: the browser and Android clients would need an approved thumbnail generation/compression step, an authenticated PUT integration after file save, and an authenticated GET/preview integration. Android must use its existing cookie session and same origin; it must not contact R2 directly. This API remains unapproved and was not created.

## 7. Staging cleanup proposal and Agent 01 coordination

The existing `_staging/{sha}` objects are deleted after a successful save, but abandoned uploads can remain indefinitely when a client never commits. Keep Agent 01's staging ID and request/response protocol unchanged. Recommend an owner-configured R2 lifecycle expiration rule scoped only to the `_staging/` prefix with a seven-day retention window. This allows normal offline/retry windows while bounding abandoned-object retention; final TTL should be agreed with the Android WorkManager retry policy. Verify the lifecycle rule in an isolated bucket before enabling it. Do not apply the rule to `files/`, `notes/`, `thumbs/` or other prefixes. If a seven-day lifecycle is not sufficiently predictable for cleanup operations, a scheduled prefix-scoped janitor can be considered as a separate owner-approved change.

Agent 01 owns `functions/_lib/store.js`, staging writes/deletes and resource configuration. No staging code or Cloudflare configuration was changed in this PR.

## 8. Data and deployment impact

Only source text and a synthetic 10-byte object in a local mock R2 harness were used. No production R2 binding, archive object, private file, deployment or data migration was accessed or changed. No credentials or secrets were requested, displayed, logged or committed.

## 9. Pull request

- PR: https://github.com/UnpainLlama/noodlebin/pull/5 (targets `next`; open, not merged).
- Route/helper implementation commit: `04329a76ec51d752940fa544e36904999f9071d3`.
- PR head when opened: `64ff9f1dbe170b42fc9e27368c70eb6372fda6ef`; a subsequent handoff-only commit records this PR metadata.
