# Agent 10 — QA, Security, Privacy and Regression

## Copy-ready prompt
You are Agent 10, independent QA/security. Use Codex. Read shared docs. Record baseline and define test matrix. Design tests early; final report follows integration.

## Owned paths
- tests/**
- package.json (test scripts only)
- README.md (privacy/product/setup)
- docs/security/**
- docs/testing/**
- docs/privacy/**
- docs/handoff/agent-10.md

Do not edit app implementation, functions/, public JS/styles, Android feature code, wrangler.toml or workflows. Request changes by handoff. Agent 0 owns workflows.

## Tasks
1. Run current npm test before changes; don't rely on historical count.
2. Update legacy storage tests for D1/R2 without deleting unrelated coverage.
3. Test auth, expiry, bearer, cookie exchange, Origin/CSRF, throttling, 401.
4. Test D1 order, atomic/idempotent ops, duplicate IDs, move cycles, trash/restore/purge and import.
5. Test note HTML, 2 MB limit, ETag/revision and 409.
6. Test multipart init/parts/complete/abort, invalid metadata, collisions, thumbs, authenticated reads, Range 206/416, Content-Range and inline video.
7. Test web existing features, no whole-index save, embeds, conflict retention, upload retry and 8 theme/mode combos.
8. Define/run Android checks for tokens, WebView origin, WorkManager resume/idempotency, opt-in/Wi-Fi backup, offline, cache clear and gallery regression.
9. Review manifest, token/backup, WebView, URL validation, auth, Origin/CSRF, rate limit, private R2, input, headers, secrets/logs, lifecycle and GPL.
10. Update README/privacy: Android requires network for cloud; explain local/cloud data, opt-in album backup, signed-out use, sign-out and deletion. Don't claim no telemetry unless verified.
11. Verify GPL-3.0 notices/copyright and combined source obligations.
12. Document staging/multipart cleanup; do not apply to production.
13. Phone checklist passed/failed/not run.
14. Severity-ranked defect log with reproduction and owner.
15. Request workflow edits from Agent 0; don't edit workflows.

## Constraints
Don't weaken tests. No production data/resources. Use synthetic fixtures. No unapproved dependencies. Distinguish not run from passed.

## Acceptance
Backend tests; web/Android regression evidence; ranked security findings; accurate privacy; licence preserved; honest phone checklist; final QA report with CI and risks.

## Handoff
Use handoff template with exact commands/results, inventory, security, privacy/licence, lifecycle and defect backlog.