-- Revision lease and retryable post-commit R2 cleanup for the D1 metadata backend.
-- 29fb056f... is SHA-256/first-16-bytes of the canonical empty v1 index text.
CREATE TABLE IF NOT EXISTS archive_state (
    id           INTEGER PRIMARY KEY CHECK (id = 1),
    rev          TEXT NOT NULL CHECK (length(rev) = 32),
    lock_token   TEXT,
    lock_expires INTEGER
);

INSERT OR IGNORE INTO archive_state (id, rev)
VALUES (1, '29fb056f6fc8bf5cca1a132503cdee70');

CREATE TABLE IF NOT EXISTS archive_cleanup (
    path       TEXT PRIMARY KEY NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_archive_cleanup_created
ON archive_cleanup (created_at);
