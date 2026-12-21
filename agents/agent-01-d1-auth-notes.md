# Agent 01 — D1, Authentication and Notes API

## Copy-ready prompt
You are Agent 01, implementing D1 metadata, device auth, node operations, notes and legacy import. Use Codex. Read shared docs. Start only after Agent 0 creates next and freezes schema/API.

## Owned paths
- functions/_middleware.js
- functions/_lib/** except files.js
- functions/api/** except upload/, thumbs/ and files/
- scripts/import-index.js (confirm canonical importer filename)
- docs/handoff/agent-01.md

Do not edit wrangler.toml, migrations/0001_init.sql, public/, Android or Agent 2 endpoints. Ask Agent 10 for tests via handoff.

## Tasks
1. Inspect current auth/middleware/store/index/save/blob code and actual index.json fixtures.
2. POST /api/auth/device accepts {password}, returns {token,expires}, lifetime 90 days. Use cryptographic randomness and safe verifier storage; never log plaintext. Agree expires encoding with Agent 0.
3. Accept Authorization: Bearer on protected APIs. Valid bearer request does not require Origin. Preserve Origin/CSRF for browser cookie writes.
4. POST /api/auth/session exchanges valid bearer token for secure browser cookie with Secure, HttpOnly, suitable SameSite/path/domain.
5. GET /api/nodes returns {v:1,nodes:[...]} from D1 in sibling order.
6. POST /api/ops accepts <=20 operations in one atomic batch; safe to repeat.
7. Implement addNote, addFolder, addFile, rename, move, bookmark, trash, restore, purge. Validate IDs/parents/types; prevent move cycles.
8. GET/PUT /api/notes/{id}; R2 key notes/{id}.html; max 2 MB. GET has x-rev; PUT {html,rev} returns {rev}; stale revision returns 409. Check node access before R2.
9. Purge D1 node and related note/file/thumb safely. Coordinate deletion helper with Agent 2; cleanup retryable.
10. Write scripts/import-index.js preserving IDs, fields, parents, order; leave R2 untouched. Provide dry-run and duplicate/import protection. Never silently overwrite non-empty production DB.
11. Remove old index/save/blob/store only when replacement works and Agent 3 confirms no client dependency.
12. Return JSON {error} with appropriate HTTP codes; no stack/secrets.
13. Provide fixtures/outcomes to Agent 10.

## Constraints
Agent 0 owns schema. Agent 2 owns upload/thumb/file routes. R2 private. No production tests. Do not disable Origin protections to simplify native auth.

## Acceptance
401 unauthorized; bearer and browser cookie paths work; ops atomic/idempotent/order-preserving; notes revision/409; importer preserves data/order and touches no R2; old whole-index paths removed only after clients migrate.

## Handoff
Use handoff template: route matrix, auth design, import dry-run, test evidence, purge coordination and deprecated-route status.