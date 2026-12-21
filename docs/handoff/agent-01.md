# Agent 01 handoff — D1 metadata backend for API v1

## Status

Implementation is on `agent-01-d1-v1`, based on the latest `next` head fetched at `3c211a348d15ae2c51fe4bde9a1136f4249ef0ef`.

The branch adds a D1 metadata path behind the existing API routes. If `env.DB` is absent, index reads and saves continue through the existing R2 `index.json` implementation. No binding IDs or resource names were added.

## Files changed

- `functions/_lib/d1.js` — D1 index reconstruction, validation, per-parent ordering, revision checks, lock, save staging, compensation and cleanup.
- `functions/_lib/store.js` — retain the R2-only commit path and prevent note/file reads while a D1-backed save is publishing R2 objects.
- `functions/api/index.js` — route `GET /api/index` to D1 only when `env.DB` exists.
- `functions/api/save.js` — route the existing `POST /api/save` payload to D1 when bound; keep the R2 path otherwise.
- `migrations/0002_archive_state.sql` — revision/lease state and retryable R2 cleanup queue. Migration 0001 is unchanged.
- `scripts/import-index.js` — dry-run importer and guarded local-only SQL generator for an owner-supplied `index.json` export.
- `scripts/fixtures/agent-01-roundtrip.json` — synthetic nodes with interleaved siblings, root/child relationships, all kinds, bookmark/trash timestamps and file metadata.
- `scripts/verify-d1-compat.mjs` — synthetic D1/R2 mocks and failure-injection verification.
- `docs/handoff/agent-01.md` — this handoff.

`wrangler.toml`, `migrations/0001_init.sql`, Agent 02 file handlers/helper, public assets, Android, central `tests/**`, workflows and production resources were not changed.

## D1 schema and binding

The implementation uses the existing `nodes` table and all columns from `0001_init.sql`. Each input node's `pos` is assigned by counting earlier nodes with the same parent ID. D1 reads order rows by root/parent group and then `pos`; this may group different parents compared with the original interleaving, but preserves the relative order of every sibling set. `pos` is never serialized.

Migration 0002 adds:

- `archive_state`: one row containing the canonical empty-index revision and a save lease token/expiry.
- `archive_cleanup`: idempotent R2 object keys queued for deletion only after a successful metadata commit.

The initial revision `29fb056f6fc8bf5cca1a132503cdee70` is SHA-256's first 16 bytes over the canonical empty v1 index text. With `env.DB` present, a missing binding/schema or failed D1 operation returns a safe 503; there is no silent R2 fallback. With `env.DB` absent, the existing R2 behavior remains active.

## Endpoint compatibility

| Existing endpoint | D1-enabled behavior | No DB binding |
|---|---|---|
| `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | Unchanged cookie authentication | Unchanged |
| Middleware Origin check | Unchanged exact-origin requirement for non-GET/non-HEAD API methods | Unchanged |
| `GET /api/index` | Reconstructs compact v1 JSON from D1; emits exact-text `X-Rev` | Reads R2 `index.json`; emits existing `X-Rev` |
| `GET /api/notes/{id}` | Reads `notes/{id}.html` from R2; returns 409 during an active D1 save lease | Reads R2 as before |
| `GET /api/files/{name}` | Agent 02 handler remains unchanged; shared `readRaw` blocks reads during an active D1 save lease | Reads R2 as before |
| `POST /api/blob` | Unchanged R2 staging at `_staging/{sha}` | Unchanged |
| `POST /api/save` | Uses D1 metadata commit and R2 body/blob handling behind the existing payload | Uses the existing R2 index commit |

The compact wire keys remain `id,p,k,t,s,c,u,i,d,m,z,f,x`. Root `p:null` is retained, optional values are omitted when absent, and `pos` is never exposed. The v1 route set and request fields are unchanged.

## Save consistency and failure recovery

D1 and R2 do not share a distributed transaction. The implementation does not claim cross-service atomicity.

1. A conditional update of the singleton `archive_state` row acquires a lease. The submitted revision is checked against the stored revision while holding that lease. A competing save receives 409.
2. The submitted index is validated before R2 publication: IDs, kinds, parent existence/type, duplicate IDs, cycles, optional fields, file extensions/metadata and object-path-to-node relationships are checked. Sibling positions are derived from source array order.
3. Note bodies and staged file bytes are copied to unique temporary R2 keys. Existing final objects are copied to per-save backup keys before any final key is overwritten. Staging upload keys are retained until D1 commit.
4. Final note/file keys are published while the D1 lease is held. D1-backed index, note and file reads reject requests while the lease is active, preventing ordinary API reads from observing the publication window.
5. One D1 batch conditionally replaces the metadata rows, updates the revision, releases the lease and inserts cleanup tasks. Every metadata statement is guarded by the same expected revision and lease token. The batch is atomic within D1.
6. If D1 fails or the final compare-and-swap loses, already-published R2 targets are restored from backups (or a newly created target is removed). Temporary keys are queued for cleanup. Staged upload keys remain available for a retry. If compensation itself fails, the lease is intentionally left in place until expiry and recovery requires owner attention.
7. Only after the D1 batch succeeds are requested `del` objects, staging inputs, temporary copies and backups queued for R2 deletion. Cleanup is idempotent and retried on subsequent D1 index reads.

Limitations: a process termination after publishing final R2 keys but before the D1 batch completes can bypass in-process compensation. The retained backup keys are under `_staging/agent01/{token}/old/`; inspect/restore them before allowing reads if such an interrupted save is suspected. A lease expires after 15 minutes and is renewed during long R2 operations. Reads that began before a lease was acquired may finish during the save window. These boundaries are why this is best-effort cross-service coordination, not a distributed transaction.

## Importer

Dry-run (default; reads only a supplied local export):

```sh
node scripts/import-index.js ./owner-export/index.json
```

Generate guarded SQL for a local D1 database only:

```sh
node scripts/import-index.js ./owner-export/index.json --target=local-sql --out=./agent-01-import.sql
npx wrangler d1 execute DB --local --file ./agent-01-import.sql
```

The generated SQL checks that `nodes` is empty and `archive_state.rev` is still the canonical empty revision before inserting. It never reads R2, changes R2 keys or accesses production. Do not remove the guard or change `--local` to a remote target. The owner must supply the export. There is no overwrite/resume mode.

Dry-run report includes per-kind counts, root/child counts, hierarchy reference checks, sibling position checks, whether object existence was checked (it is not), and a deterministic SHA-256 fingerprint of the canonicalized v1 index. Note and file R2 object existence is deliberately not verified because the importer must not access private production R2.

## Verification and evidence

Commands intended for a local checkout:

```sh
node --check functions/_lib/d1.js
node --check functions/_lib/store.js
node --check functions/api/index.js
node --check functions/api/save.js
node --check scripts/import-index.js
node --check scripts/verify-d1-compat.mjs
node scripts/verify-d1-compat.mjs
node scripts/import-index.js scripts/fixtures/agent-01-roundtrip.json
npm test
```

The synthetic verification script covers D1 order/serialization, exact revision hashing, stale 409, duplicate/cycle/file-parent rejection, R2 rollback after a D1 failure, R2 rollback after a publication failure, retry of staged uploads, retryable post-commit deletion, and the no-DB R2 fallback. It uses in-memory mocks only.

The local shell could not clone the repository because outbound DNS access to github.com was unavailable, so the commands above were not run in a local checkout. The pull-request CI run **R2 storage tests** completed successfully: `npm ci` passed and `npm test` passed. The existing `npm test` script does not execute `scripts/verify-d1-compat.mjs`, so that synthetic D1/R2 verifier remains **not run** in this session and must be run from a checkout before approval. The Android build workflow was still in progress at the last status check. No Wrangler command was run.

## Owner requirements and known defects

- Owner must provision distinct production and preview D1 databases and bind them as `DB`; preview must use its own R2 bucket. No IDs/placeholders are committed.
- Owner must apply migration 0002 to each intended non-production environment after confirming its target. Production migration is not performed by this branch.
- Process termination during the R2 publish/D1 commit window has no automatic journal-based repair; see the limitation above.
- Orphaned temporary/back-up keys after a failed cleanup remain in `archive_cleanup` for retry. If R2 rollback itself fails, manual inspection is required.
- If a generated importer SQL file fails partway through local execution, the `nodes` table may be non-empty while the archive revision remains empty; the guard intentionally prevents rerunning over that state. Recreate/reset that local D1 database and rerun from a clean state rather than attempting an in-place resume.
- Login rate limiting and revocable server-side sessions remain outside this assignment and are unchanged from the API contract.

## Production/resource confirmation

No production D1 database, production R2 bucket, Cloudflare Pages deployment, remote migration, or production data was accessed, migrated, or changed. `wrangler.toml` was not modified.

## Pull request and commit

- PR: https://github.com/UnpainLlama/noodlebin/pull/6 (target: `next`; open and unmerged at the last status check).
- D1 implementation commit: `ae9e6f045904d8e736c0835e9232ca577652f5f6`.
