# Wave 1 — contract-aligned independent agent prompts

These revised prompts are based on the merged docs/api/contract-v1.md on next. Each prompt is standalone and is intended to be pasted into its own Codex session.

## Launch order

Start Agents 01, 02 and 05 in separate Codex sessions, each using a separate branch/worktree. Agent 04 (web design) is independent and can run concurrently.

| Agent | Assignment | Branch |
|---|---|---|
| 01 | D1 metadata backend while preserving v1 routes | agent-01-d1-v1 |
| 02 | Authenticated R2 file byte-range support | agent-02-r2-range |
| 05 | Android client for v1 cookie/session and snapshot API | agent-05-android-client |

## Critical shared contract

All three agents must preserve docs/api/contract-v1.md: signed 14-day nb_pw cookie, /api/index, /api/notes/{id}, /api/blob, /api/save, and authenticated /api/files/{name}. No bearer/device-token API, /api/nodes, /api/ops, PUT /api/notes or multipart /api/upload protocol is part of v1.

The current next branch has no active D1 binding because the owner has not supplied real resource IDs. Agent 01 must preserve legacy R2-only behavior until an owner-provisioned DB binding exists and must not edit wrangler.toml or access production resources.

Every agent must fetch the latest next before branching, stay within its owned paths, submit a PR targeting next, and leave it unmerged for review.
