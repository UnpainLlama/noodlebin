# Agent 01 — D1 Metadata Backend, Existing v1 API

## Standalone launch prompt

You are Agent 01 in the Noodlebin × Prism Gallery integration. This prompt is self-contained. Follow it and the merged API contract; do not rely on another agent's chat history.

## Repository and branch

- Repository: **UnpainLlama/noodlebin**
- Integration target: **next**
- Last confirmed next HEAD when this prompt was prepared: **3c211a348d15ae2c51fe4bde9a1136f4249ef0ef**
- Create your own branch from the latest fetched next: **agent-01-d1-v1**
- Open a PR targeting next. Do not merge it.
- Verify that your own Codex session can access GitHub. Owner authorisation does not automatically inject credentials into every separate Codex process. Never display, request, log or commit secrets.

## Source of truth — mandatory

Read these merged files before editing:

- docs/api/contract-v1.md — authoritative HTTP/authentication contract.
- migrations/0001_init.sql — Agent 00's existing D1 node schema.
- docs/architecture/node-model.md — verified metadata field mapping and sibling order.
- docs/architecture/foundation.md — storage boundaries and deployment restrictions.
- Existing implementations under functions/api/**, functions/_lib/** and functions/_middleware.js.

**Preserve the existing v1 wire contract.** D1 is an implementation/storage change behind the existing API, not a new client API.

Do NOT implement or introduce:
- POST /api/auth/device, bearer tokens, 90-day credentials or POST /api/auth/session.
- GET /api/nodes, POST /api/ops, or operation-batch payloads.
- PUT /api/notes/{id} as a new note-save route.
- Multipart /api/upload endpoints or a 10 MiB part protocol.

Those belong to an earlier, superseded design and conflict with the merged contract.

## Existing v1 HTTP contract

### Authentication
- POST /api/auth/login with {"password":"..."}; success is 200 {"ok":true} plus signed nb_pw cookie.
- Cookie: host-only, Path=/, Max-Age=1209600, HttpOnly, Secure, SameSite=Strict.
- GET /api/auth/me checks the cookie; POST /api/auth/logout clears it.
- Keep cookie authentication. Do not add bearer auth or alter the 14-day lifetime.
- Middleware must continue to require the exact request-origin Origin header for non-GET/non-HEAD API methods. Do not weaken browser CSRF protection.
- The contract documents the absence of a failed-login rate limiter and the stateless-cookie revocation limitation. Do not invent an unsupported Cloudflare binding or silently change auth semantics. Report a concrete hardening proposal/blocker if rate limiting needs owner-provisioned infrastructure.

### Metadata and revision
- GET /api/index returns {"v":1,"nodes":[...]} and X-Rev.
- Wire node fields are the compact legacy names: id,p,k,t,s,c,u,i,d,m,z,f,x. Keep their existing meanings. D1's pos is internal and must not appear in JSON.
- The nodes array must preserve sibling order for every parent.
- X-Rev is the first 16 bytes of SHA-256 over the exact JSON text returned by that GET. Clients send it unchanged; do not ask clients to re-hash parsed JSON.

### Notes, files and saves
- GET /api/notes/{id} returns note HTML as UTF-8 text from private R2 key notes/{id}.html. It is a read route.
- Notes are written through POST /api/save in put:[{"path":"notes/{id}.html","content":"..."}]. Do not add a separate PUT route.
- Files are read through GET /api/files/{name}; Agent 02 owns that handler.
- POST /api/blob stages one file by accepting JSON {"content":"<base64>","encoding":"base64"} and returns {"sha":"<staging-id>"}. A file is not published until save.
- POST /api/save accepts:
  - rev: exact X-Rev from the latest index read.
  - index: complete v1 index JSON encoded as a string.
  - put: note object writes.
  - blobs: {"path":"files/{id}.{ext}","sha":"<staging-id>"} references.
  - del: note/file object keys to delete.
- Preserve the documented size/count limits, error envelope and 409 conflict behaviour in docs/api/contract-v1.md. Never automatically overwrite a stale revision.

## Mission

Move archive metadata persistence from R2 index.json to Cloudflare D1 while keeping the existing v1 Pages API and browser compatibility. Keep note HTML, staged uploads and file bytes in private R2.

## Ownership — edit only these paths

- functions/_middleware.js
- functions/_lib/** except functions/_lib/files.js
- functions/api/** except functions/api/upload/**, functions/api/thumbs/** and functions/api/files/**
- migrations/0002_*.sql only if an additional table/index is genuinely required; do not edit migrations/0001_init.sql
- scripts/import-index.js (or document a different canonical importer filename before using one)
- scripts/verify-d1-compat.mjs or another clearly named local verification script
- docs/handoff/agent-01.md

Do not edit:
- wrangler.toml or provision Cloudflare resources.
- Agent 02's file routes/helper.
- public/**, Android source, Agent 10's tests/**, GitHub workflows or production resources.
- The merged API contract unless the coordinator explicitly requests a versioned contract change.

## D1 deployment constraint — important

At this point the repository deliberately has **no active D1 binding** in wrangler.toml, because production and preview resource IDs have not been provisioned. The existing production R2 BUCKET binding must remain untouched.

Implement the D1 path against the binding name DB, but:
1. Do not add placeholder IDs or preview bucket names.
2. Do not change wrangler.toml.
3. Preserve the current R2-only behaviour when env.DB is absent, so existing Pages environments do not break before the owner provisions D1.
4. When env.DB exists but a D1 query/schema operation fails, fail clearly with a safe 503/500 response. Do not silently fall back to R2 and create split-brain writes.
5. Use only local mocks/fixtures or a local D1 database for validation. Do not access or migrate production.
6. Do not run wrangler d1 migrations apply against remote resources or deploy Pages.

Before implementation, report the proposed D1/R2 save-consistency strategy in your branch or handoff. D1 and R2 do not share a distributed transaction: explain how you serialize competing saves, compare-and-swap revisions, stage note/file writes, handle D1 failures, compensate or clean up orphaned R2 objects, and ensure deletes happen only after metadata commit. Do not claim cross-service atomicity unless your implementation and failure-injection tests prove the stated guarantee.

## D1 requirements

- Use the existing nodes table and columns from 0001_init.sql: id,p,k,t,s,c,u,i,d,m,z,f,x,pos.
- Derive pos from the order of siblings in the input index.nodes array, independently for each parent. Preserve IDs and field values; never regenerate IDs.
- Use D1 prepared statements and bound parameters. Avoid string-built SQL from node values.
- Reconstruct the v1 JSON deterministically from D1. Keep the compact wire field names, omit optional fields when the v1 source semantics require omission, preserve root p:null, and do not expose pos.
- Ensure round-trip ordering is deterministic and each parent's siblings remain in the same order.
- Validate IDs, node kinds, parent existence/type, duplicate IDs, file metadata and hierarchy cycles before committing. Do not introduce undocumented wire fields.
- Implement revision checking so concurrent clients receive 409; two saves based on the same old revision must not both silently succeed. Use a transaction-safe compare-and-swap/serialization approach. If additional D1 state is needed for revision or migration bookkeeping, add a forward migration such as 0002_...; do not rewrite migration 0001.
- Preserve current note/file R2 key formats. D1 stores metadata only, never bodies or file bytes.
- Preserve /api/blob staging semantics and its 25 MiB original-file limit; coordinate cleanup of staging keys with the existing store implementation.
- Do not delete R2 objects until the metadata save is committed. Make cleanup retryable and safe.

## Legacy importer

Create a safe importer for an owner-provided local export of the legacy index.json:
- Dry-run by default; require an explicit non-production target/action to generate or execute writes.
- Preserve all node IDs, compact fields, hierarchy, sibling order and existing R2 object keys. Do not copy, rewrite or delete R2 content.
- Reject malformed JSON, duplicate IDs, missing/non-folder parents, invalid kinds, cycles and impossible file metadata.
- Refuse to overwrite a non-empty D1 database unless an explicitly designed safe resume mode proves the same import was already applied.
- Report counts by node kind, root/child counts, missing references, order checks and a deterministic import fingerprint.
- Do not fetch private production R2 data. The owner must supply an export file through an approved route.

## Tests and evidence

- Create synthetic fixtures only. Include interleaved siblings, root/folder/note/file nodes, bookmarks, trash timestamps, optional fields and invalid hierarchies.
- Verify index serialization, exact X-Rev behavior, save success, stale 409, duplicate/cycle rejection, idempotent/retry behavior and R2 failure compensation.
- Test both modes: no DB binding (legacy R2 fallback) and a fake/local D1 binding.
- Record exact commands and results. Do not edit Agent 10's central test paths; provide test cases/fixtures and a route matrix to Agent 10 for integrated QA.
- No production data, no real user files, no deployments.

## Completion and handoff

Open a PR into next, leave it open for review, and provide docs/handoff/agent-01.md with:
1. Status and exact files changed.
2. D1 schema/migration use and DB-binding behavior.
3. Endpoint-by-endpoint compatibility with docs/api/contract-v1.md.
4. The D1/R2 concurrency and failure-recovery design, including limitations.
5. Importer usage, dry-run output and fixture evidence.
6. Exact test commands and pass/fail/not-run status.
7. Known defects and unresolved owner requirements.
8. Confirmation that production D1/R2 was not accessed, migrated or changed.
9. PR URL and commit SHA.