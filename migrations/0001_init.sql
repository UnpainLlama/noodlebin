-- Metadata-only schema for the current Noodlebin index.json node model.
-- Note HTML and file bytes remain in private R2 objects.
CREATE TABLE IF NOT EXISTS nodes (
    id   TEXT PRIMARY KEY NOT NULL,
    p    TEXT,
    k    TEXT NOT NULL CHECK (k IN ('note', 'folder', 'file')),
    t    TEXT NOT NULL,
    s    INTEGER NOT NULL DEFAULT 0 CHECK (s IN (0, 1)),
    c    TEXT,
    u    TEXT,
    i    TEXT,
    d    TEXT,
    m    TEXT,
    z    INTEGER CHECK (z IS NULL OR z >= 0),
    f    TEXT,
    x    TEXT,
    pos  INTEGER NOT NULL DEFAULT 0
);

-- Supports ordered sibling lookups. pos is derived from each parent's existing
-- relative order in the index.json nodes array during migration.
CREATE INDEX IF NOT EXISTS idx_nodes_parent_pos ON nodes (p, pos);
