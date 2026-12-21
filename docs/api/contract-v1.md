# Noodlebin shared client API and authentication contract

**Contract:** Noodlebin Client API v1  
**Applies to:** Browser and Android clients  
**Compatibility:** Existing `/api/*` routes and payloads remain the v1 wire contract. Breaking changes require a new path prefix.

This contract is derived from the current Pages Functions handlers and browser client. The backend may move metadata from the R2 `index.json` document into D1, but the v1 HTTP contract must remain stable.

## 1. Base URL and transport

- Configure one HTTPS origin per environment, for example `https://archive.example.com`, with no trailing path.
- Use that same origin for login, metadata, note bodies, upload staging, saves and file downloads. Never call R2 directly.
- Use platform TLS certificate validation. No trust-all certificate manager or cleartext HTTP.
- Send `Accept: application/json` to JSON endpoints and `Content-Type: application/json` for JSON request bodies.
- The middleware requires an exact `Origin` header matching the request URL origin for every non-GET/non-HEAD API request. Browsers supply this automatically. Android must explicitly set `Origin: https://<same-host-and-port>` on POST requests.
- The API is same-origin; arbitrary CORS clients are not supported.
- Do not log passwords, cookies, note HTML, base64 file content or session identifiers.

## 2. Authentication

### 2.1 Login — `POST /api/auth/login`

Request:

```json
{"password":"<APP_PASSWORD>"}
```

The password must be a non-empty string with at most 256 characters. The request body is limited to 4 KiB.

Success is `200 {"ok":true}` plus this cookie:

```
Set-Cookie: nb_pw=<opaque-signed-session>; Path=/; Max-Age=1209600; HttpOnly; Secure; SameSite=Strict
```

The cookie is host-only (no Domain attribute), has a 14-day lifetime, and is signed with the server-only `SESSION_SECRET`. The client must treat its value as opaque.

Errors: `400` invalid/missing password, `401` incorrect password, `413` oversized request, `500` missing server configuration.

### 2.2 Session check — `GET /api/auth/me`

Valid cookie: `200 {"ok":true}`. Missing, invalid or expired cookie: `401 {"error":"not signed in"}`.

### 2.3 Logout — `POST /api/auth/logout`

Send the exact Origin header. The server returns `200 {"ok":true}` and clears `nb_pw` using `Max-Age=0`. Logout is safe to repeat.

### 2.4 Android cookie handling

Android uses the same cookie session as the browser. V1 has no bearer token, refresh token, Basic authentication or separate mobile-login endpoint.

- Capture `Set-Cookie` from successful login and send the cookie as the `Cookie` header on subsequent requests to the same HTTPS origin.
- Persist the cookie only encrypted with an Android Keystore-backed AES-GCM key. Never use ordinary unencrypted preferences/database rows or include it in logs, backup or analytics.
- The password is used only for login, never persisted, and discarded from memory when the request completes.
- Honour the cookie Max-Age. On any protected-call `401`, clear the local cookie and require sign-in again.
- On logout, call the endpoint and clear the local cookie regardless of response.
- `HttpOnly` prevents browser JavaScript from reading the cookie; the native HTTP client can receive it in response headers and manage it as a credential. Do not expose it to WebView JavaScript.
- Never forward the cookie to a different origin.

### 2.5 Session lifecycle and limits

The current session is stateless. There is no server-side per-device session record or refresh endpoint. Clearing the cookie on logout removes the local copy but does not revoke a cookie that was copied elsewhere. Rotating `SESSION_SECRET` invalidates every issued session. Changing `APP_PASSWORD` blocks new logins with the old password but does not invalidate already-issued sessions.

**Security follow-up before broad mobile release:** add server/edge login rate limiting and a revocable per-device session mechanism or explicitly accept the limitations above. The current login handler has no failed-login rate limit; clients must not retry incorrect passwords automatically.

## 3. Error envelope

JSON errors use `{"error":"message"}` and `Cache-Control: no-store`.

| Status | Meaning | Client behavior |
|---|---|---|
| 400 | Invalid request, invalid save payload, or expired staged upload | Do not blindly retry; re-upload/refresh as required |
| 401 | Incorrect password or missing/invalid/expired session | Clear cookie and sign in again for protected calls |
| 403 | Origin mismatch | Fix client configuration; do not retry unchanged |
| 411 | Upload lacks Content-Length | Send a fixed-length request body |
| 409 | Save revision conflict or save lock | Reload index and reconcile; never overwrite automatically |
| 413 | Request, note or upload too large | Reduce or split content |
| 503 | Required R2 binding unavailable | Environment/configuration failure |
| 500 | Server configuration or unexpected failure | Surface generic failure; do not expose internal details |

Clients must safely handle unknown non-2xx statuses.

## 4. Archive metadata

### 4.1 Read index — `GET /api/index`

Returns `200 application/json` with `{"v":1,"nodes":[...]}`, `Cache-Control: no-store`, and an `X-Rev` header.

`X-Rev` is 32 lowercase hexadecimal characters: the first 16 bytes of SHA-256 over the exact index JSON text. Clients must use this header verbatim and must not hash re-serialized JSON.

Node fields:

| JSON field | Type | Meaning |
|---|---|---|
| `id` | string | 8–16 lowercase alphanumeric ID |
| `p` | string or null | Parent ID; null is a root |
| `k` | string | `note`, `folder` or `file` |
| `t` | string | Title |
| `s` | integer, optional | Bookmark flag; 1 means bookmarked |
| `c` | ISO-8601 string, optional | Created timestamp |
| `u` | ISO-8601 string, optional | Updated timestamp |
| `i` | ISO-8601 string, optional | Imported timestamp |
| `d` | ISO-8601 string, optional | Trash/deletion timestamp |
| `m` | string, optional | File MIME type |
| `z` | integer, optional | File size in bytes |
| `f` | string, optional | Original file name |
| `x` | string, optional | File extension |

The `nodes` array preserves sibling order. D1 materializes sibling order internally as `pos`, but `pos` is not part of the v1 JSON wire format.

### 4.2 Read note body — `GET /api/notes/{id}`

The ID must match `^[a-z0-9]{8,16}$`. Response is `text/plain; charset=utf-8` containing the note's HTML body. A note not yet written returns an empty body. Bodies are separate private R2 objects at `notes/{id}.html`, not part of the index response.

### 4.3 Read uploaded file — `GET /api/files/{id}.{extension}?name={original-name}`

File bytes come from private R2 at `files/{id}.{extension}`. The URL extension determines the server's inline MIME allowlist; clients cannot override that policy with a MIME header. Add `dl=1` to force attachment download. HTML, SVG, XML, scripts and unknown extensions are always downloaded. Do not cache authenticated file bodies in shared/public caches.

## 5. Upload and save

### 5.1 Stage one file — `POST /api/blob`

Headers:
- `Origin: <exact API origin>`
- `Content-Type: application/json`
- `Content-Length: <known length>`
- `Cookie: nb_pw=<session cookie>`

Body:

```json
{"content":"<base64-of-file-bytes>","encoding":"base64"}
```

The original file is limited to 25 MiB and the encoded request body to 34 MiB. Content-Length is required; Android must use a fixed-length POST body, not chunked transfer. Success is `200 {"sha":"<40 lowercase hex characters>"}`.

Despite the legacy property name `sha`, this value is an opaque staging identifier, not a digest of file content. Keep it unchanged for the matching save. The server temporarily stores bytes under `_staging/{sha}`; it does not publish a file node until save.

### 5.2 Commit changes — `POST /api/save`

Request:

```json
{
  "rev":"<X-Rev from the most recent GET /api/index>",
  "index":"{\"v\":1,\"nodes\":[...]}",
  "put":[{"path":"notes/<id>.html","content":"<note HTML>"}],
  "blobs":[{"path":"files/<id>.<extension>","sha":"<staging identifier>"}],
  "del":["notes/<id>.html","files/<id>.<extension>"]
}
```

Rules:
- `rev` is the exact revision read by this client.
- `index` is a JSON **string**, not a nested object; it contains the complete node list.
- `put` accepts only `notes/{id}.html` paths.
- `blobs` accepts only `files/{id}.{extension}` paths and a 40-character lowercase hexadecimal staging ID returned by `/api/blob`.
- `del` accepts only note/file object paths.
- Limits: 24 MiB request body, 3,000,000 characters for index, 300 note writes, 100 staged files, 1,000 deletes, and 2,000,000 JavaScript string characters per note body.
- Node IDs must be valid and unique.

Success: `200 {"rev":"<new 32-character revision>"}`. Replace the cached revision with the returned value and clear pending writes/uploads/deletes.

Conflict: `409` means the index revision changed or another save holds the commit lock. Reload `/api/index`, fetch affected bodies, reconcile locally and retry using the new revision. Never retry a stale payload automatically.

### 5.3 Storage and consistency boundary

- The v1 HTTP contract is unchanged whether metadata is backed by R2 `index.json` or D1.
- D1 stores node metadata only. Note HTML and uploaded file bytes remain in private R2.
- A D1-backed implementation preserves IDs, compact JSON field names, sibling order and R2 object keys.
- A save is atomic from the client's perspective: stale revisions return `409`; metadata must not be partially published and objects must not be deleted on a failed commit.
- Clients never call D1 or R2 APIs directly.

## 6. Android implementation requirements

- Use `HttpURLConnection` and `org.json` for initial network and JSON support.
- Use one client/cookie store per configured base origin.
- Set `Origin` on every POST and use fixed-length request bodies for login, blob staging and save.
- Read `X-Rev` from `GET /api/index`; never derive it by serializing a parsed object.
- Decode note bodies as UTF-8 text. Stream file downloads rather than buffering large files in memory.
- Use WorkManager for durable transfer scheduling. Keep the staging ID associated with its file across retries; re-upload when the staging ID has expired.
- Never silently overwrite a revision conflict.

## 7. Required server hardening before broad mobile release

1. Add IP-aware/edge login rate limiting and a documented retry response.
2. Add revocable per-device sessions, or explicitly accept the current stateless 14-day cookie limitation.
3. Add integration tests for native-style Origin+Cookie requests, upload limits, expired staging IDs and `409` conflicts.
4. Test the same contract against real, owner-provisioned D1/R2 staging resources.
