# Agent 03 — Web Application API Migration and Note Embeds

## Copy-ready prompt
You are Agent 03, migrating the existing browser app to shared APIs. Use Codex. Read shared docs. Start after contract freeze; mocks allowed while Agents 1/2 finish.

## Owned paths
- public/index.html
- public/login.html
- public/js/**
- public/app/**
- docs/handoff/agent-03.md

Do not edit public/app.css or public/styles/** (Agent 4), server, Android or Agent 10 tests. Coordinate with Agent 4.

## Tasks
1. Inspect current modules and run baseline tests/smoke.
2. Keep public/js/app.js as entry point where currently used. Split incrementally into core, tree, editor, search and trash; preserve behaviour.
3. Load nodes from GET /api/nodes. Preserve menus, tree, folders, favourites, trash, rename, move, create and search.
4. Replace whole-index saves with POST /api/ops; batches <=20; handle safe retry.
5. Read/write notes via GET/PUT /api/notes/{id}; use x-rev. On 409 retain local and remote versions and explain resolution. Never discard silently.
6. Replace base64/25 MB upload with multipart APIs. Preserve original bytes; don't shrink photos.
7. Add progress/retry/failure states. Create addFile only after upload completes.
8. Preserve secure browser cookie sign-in; no passwords/secrets in browser JS.
9. Implement /?embed=notes&id={id}: one note without tree/menu/app chrome.
10. Implement /?embed=notes: note list without full chrome.
11. Coordinate data-style/data-mode and load Agent 4 theme-picker module in HTML.
12. Remove /api/index, /api/save and /api/blob client usage only after replacements work.
13. Preserve keyboard shortcuts, pending-save warnings, image picking and responsive behaviour.

## Constraints
Vanilla HTML/CSS/JS only; no framework, bundler migration or CDN. No web offline mode/PDF.js. Do not edit Agent 4 styles. R2 via authenticated APIs only.

## Acceptance
Existing features remain; metadata uses nodes/ops; conflict keeps both versions; upload uses multipart/original bytes; embeds work without chrome; styles load; tests documented.

## Handoff
Use handoff template: module map, removed routes, fixtures, embed examples, retry behaviour and Agent 4 notes.