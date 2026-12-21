# Agent 01 handoff — D1 metadata backend for API v1

## Status

Implementation is on `agent-01-d1-v1`. The branch was synchronized with the latest `next` head `2a341785140bae99560bbbc648d500c67f19898f` using merge commit `32edc0a42856e97693977dfeab5383a3bc860293` before this correction pass.

The branch adds a D1 metadata path behind the existing API routes. If `env.DB` is absent, index reads and saves continue through the existing R2 `index.json` implementation. No binding IDs or resource names were added.

## Files changed

- `functions/_lib/d1.js` — D1 index reconstruction, validation, per-parent ordering, revision checks, lock, save staging, compensation and cleanup.
- `functions/_lib/store.js` — retain the R2-only commit path and prevent note/file reads while a D1-backed save is publishing R2 objects.
- `functions/api/index.js` — route `GET /api/index` to D1 only when `env.DB` exists.
- `functions/api/save.js` — route the existing `POST /api/save` payload to D1 when bound; keep the R2 path otherwise.
- `migrations/0002_archive_state.sql` — revision/lease state and retryable R2 cleanup queue. Migration 0001 is unchanged.
- `scripts/import-index.js` — dry-run importer and guarded local-only SQL generator for an owner-supplied `index.json` export.
- `scripts/fixtures/agent-01-roundtrip.json` — synthetic nodes with interleaved siblings, root/child relationships, all kinds, bookmark/trash timestamps and file metadata.
- `scripts/verify-d1-compat.mjs` — synthetic D1/R2 mocks and failure-injection verification, including D1 response-loss reconciliation and backup retention.
- `package.json` — `npm test` runs the D1 verifier and fixture importer dry-run after the existing tests.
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

D1 and R2 do not share a distributed transaction. The implementation coordinates them with a D1 lease, R2 staging/backups and explicit commit-outcome resolution; it does not claim cross-service atomicity.

1. A conditional update of the singleton `archive_state` row acquires a lease. The submitted revision is checked against the stored revision while holding that lease. A competing save receives 409.
2. The submitted index is validated before R2 publication: IDs, kinds, parent existence/type, duplicate IDs, cycles, optional fields, file extensions/metadata and object-path-to-node relationships are checked. Notes and folders may both be parents; only a file node is prohibited from having children. Sibling positions are derived from source array order.
3. Note bodies and staged file bytes are copied to unique temporary R2 keys. Existing final objects are copied to per-save backup keys before any final key is overwritten. Staging upload keys are retained until a known D1 commit.
4. Final note/file keys are published while the D1 lease is held. D1-backed index, note and file reads reject requests while an active lease exists.
5. One D1 batch conditionally replaces the metadata rows, updates the revision, releases the lease and inserts cleanup tasks. Every metadata statement is guarded by the same expected revision and lease token. A batch that returns success retains the normal success path.
6. If the D1 batch throws or its compare-and-swap result is inconclusive, the worker re-reads `archive_state` through a fresh query. If the new revision is present and the complete persisted node rows match the expected new rows (including `pos` and all metadata columns), the save is treated as committed and R2 is **not** rolled back. If the old revision and this save's unexpired lease token are both still present, the batch did not publish and R2 compensation is safe.
7. If that outcome cannot be established, the handler returns 503 without guessing. It does not roll back R2, does not release its lease where it still owns it, and does not queue the affected backups for deletion. It writes `_staging/agent01/{token}/recovery.json` to R2 with the revisions and object plan, and logs the recovery key. Subsequent cleanup skips R2 staging/backup keys for any token that still has a recovery manifest. Reconcile the manifest against `archive_state`, the full `nodes` rows and the final R2 keys before manually removing the manifest; do not blindly retry that save.
8. Only a known committed save queues requested `del` objects, upload staging inputs, temporary copies and backups for deletion. Cleanup is idempotent and retried on subsequent D1 index reads. A known-not-committed save restores the R2 backups (or removes a newly-created target) and then queues only its temporary/backup objects for cleanup.

A worker crash is still distinct from an observed error: if the process terminates after publishing final R2 keys but before the D1 batch call/response can be reconciled, it cannot write the recovery manifest. The active lease normally blocks API reads until it expires; the token-scoped R2 temporary/backup objects remain for owner inspection under `_staging/agent01/{token}/`. There is no automatic journal replay for that hard-termination window. If compensation itself fails, the lease is intentionally not released and manual recovery is required. Reads that began before a lease was acquired may finish during the save window. These boundaries are why this remains best-effort cross-service coordination rather than a distributed transaction.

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

The synthetic verifier uses in-memory D1/R2 mocks only. It covers D1 serialization and revision hashing, sibling ordering, stale 409, duplicate IDs, missing parents, cycles, invalid file-parent/object relationships, note-parent compatibility, successful resolution after a committed D1 batch loses its response, unknown-outcome backup/recovery-manifest retention, R2 rollback after a confirmed D1 failure and a publication failure, staged-upload retry, retryable post-commit deletion, the shared read barrier statuses and the no-DB R2 fallback. The importer dry-run validates the synthetic fixture without generating SQL or accessing R2.

`npm test` now runs the D1 verifier and importer dry-run in addition to the existing syntax checks and tests. The local shell could not clone the repository because outbound DNS access to github.com was unavailable, so a local checkout was not available; the post-correction GitHub Actions run is the authoritative execution result and is recorded in the PR update below. No Wrangler command was run.

## Owner requirements and known defects

- Owner must provision distinct production and preview D1 databases and bind them as `DB`; preview must use its own R2 bucket. No IDs/placeholders are committed.
- Owner must apply migration 0002 to each intended non-production environment after confirming its target. Production migration is not performed by this branch.
- Process termination during the R2 publish/D1 commit window has no automatic journal-based repair; see the limitation above.
- Orphaned temporary/back-up keys after a failed cleanup remain in `archive_cleanup` for retry. If R2 rollback itself fails, manual inspection is required.
- If a generated importer SQL file fails partway through local execution, the `nodes` table may be non-empty while the archive revision remains empty; the guard intentionally prevents rerunning over that state. Recreate/reset that local D1 database and rerun from a clean state rather than attempting an in-place resume.
- Login rate limiting and revocable server-side sessions remain outside this assignment and are unchanged from the API contract.

## Shared read barrier for Agent 02

`functions/_lib/store.js` exports `assertMetadataReadable(env)` and `readRaw()` calls that same function. The helper is a no-op when `env.DB` is absent, returns 409 for an unexpired save lease, returns 503 for a missing/unavailable D1 state row or query error, and permits reads when there is no active lease.

The export-only commit is `a0ba1c3d5c326767fc24dbc098d069b3e7a8a6db`. It is a separate commit whose only file change is the `export` keyword on the existing helper declaration, so Agent 02 can cherry-pick that exact change without taking the D1 implementation commits.

## Production/resource confirmation

No production D1 database, production R2 bucket, Cloudflare Pages deployment, remote migration, or production data was accessed, migrated, or changed. `wrangler.toml` was not modified.

## Pull request and commits

- PR: https://github.com/UnpainLlama/noodlebin/pull/6 (target: `next`; keep open and unmerged).
- Latest `next` sync merge: `32edc0a42856e97693977dfeab5383a3bc860293`.
- Shared helper export-only commit: `a0ba1c3d5c326767fc24dbc098d069b3e7a8a6db`.
- Original D1 implementation commit: `ae9e6f045904d8e736c0835e9232ca577652f5f6`.
- Correction/verification commit details are recorded after the CI run.
