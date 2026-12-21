# Noodlebin node metadata contract

## Source format

The current web client reads and publishes a version-1 archive index with this shape:

```json
{"v":1,"nodes":[{"id":"…","p":null,"k":"note","t":"…"}]}
```

This is a format description, not a sample record to migrate. The authoritative archive index lives in private R2 as `index.json`. The browser client explicitly states that the nodes array order is sibling order. D1 makes that order queryable by materializing it as `pos`, the zero-based ordinal within each parent group.

## Field mapping

| JSON field | D1 column | Meaning verified from source | SQLite affinity | Nullable |
|---|---|---|---|---|
| `id` | `id` | Stable node ID; validated as 8–16 lowercase alphanumeric characters | TEXT | No |
| `p` | `p` | Parent node ID; `null` means root | TEXT | Yes |
| `k` | `k` | Node kind: `note`, `folder`, or `file` | TEXT | No |
| `t` | `t` | Display title | TEXT | No |
| `s` | `s` | Bookmark flag; value `1` when set, otherwise omitted | INTEGER (0/1) | No (default 0) |
| `c` | `c` | Creation timestamp, written as ISO-8601 text | TEXT | Yes |
| `u` | `u` | Last-modified timestamp, written as ISO-8601 text | TEXT | Yes |
| `i` | `i` | Import timestamp; the existing importer writes an ISO-8601 timestamp here | TEXT | Yes |
| `d` | `d` | Deletion/trash timestamp; absent for live nodes | TEXT | Yes |
| `m` | `m` | Uploaded file MIME type | TEXT | Yes |
| `z` | `z` | Uploaded file size in bytes | INTEGER | Yes |
| `f` | `f` | Original uploaded file name | TEXT | Yes |
| `x` | `x` | File extension used in the R2 object key | TEXT | Yes |
| derived | `pos` | Sibling ordinal derived from `nodes[]` order for the same `p` | INTEGER | No (default 0) |

The migration constrains `k` to the three values the verifier accepts, constrains `s` to 0/1, and rejects negative byte sizes. It intentionally does not impose a foreign key on `p`: the hierarchy is validated by the application and a migration must be able to stage rows without assuming insertion order. The application must still reject missing parents, file parents and cycles.

## Content placement

- Note HTML remains in private R2 at `notes/{id}.html`.
- Uploaded file bytes remain in private R2 at `files/{id}.{x}`.
- New derived thumbnails are stored in private R2 at `thumbs/{id}.jpg`.
- D1 stores metadata only, never note bodies or file bytes.

The IDs in the existing R2 keys and archive metadata must remain unchanged during migration. The new API must preserve that relationship.

## Order preservation

To migrate `index.json`, calculate a separate zero-based `pos` for each parent ID while iterating `nodes[]` in its existing order. Persist rows without globally sorting them. Read sibling lists with `ORDER BY pos`; a secondary stable tie-breaker may be used only for malformed duplicate positions, not as a replacement for the preserved order. The migration adds `idx_nodes_parent_pos` on `(p,pos)`.

## Evidence and limitations

Verified source paths:
- `public/js/app.js`: documents array order as sibling order; updates `c/u`, `s`, and `d`; creates file metadata from upload results.
- `scripts/import-legacy.js`: writes `id,p,k,t,s,c,u,i` and stores note HTML separately.
- `scripts/verify-data.js`: validates IDs, kinds, hierarchy, note paths and file extensions.
- `public/js/viewers.js`: reads file display name, MIME type, byte size and extension.
- `README.md`: documents the R2 object layout and private-bucket requirement.

There is no checked-in `index.json` fixture in the inspected Noodlebin main tree. The checked-in legacy importer is an export converter: it generates new IDs and supports old localStorage note nodes, so it is not safe to use as an ID-preserving D1 migration. No customer archive or production R2 object was read. Before running a data migration, add synthetic fixtures covering root/child nodes, all three kinds, bookmarks, trash timestamps, optional file fields and deliberately interleaved siblings; verify the round-trip against the original JSON.
