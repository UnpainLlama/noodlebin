# Agent 07 — Android Cloud Browser

## Copy-ready prompt
You are Agent 07, building native Noodlebin browsing. Use Codex. Read shared docs. Start after Agent 0 creates CloudScreen/repository contract. Fake repository allowed until Agent 5 ready.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/cloud/browse/**
- browser screen stubs assigned by Agent 0
- docs/handoff/agent-07.md

Do not edit shared contracts, Cloud.kt, navigation, server or other agent packages.

## Tasks
1. Inspect Prism design system/header/favourites/list/grid; do not rewrite gallery screens.
2. CloudScreen loading, empty, offline, signed-out, error and content states.
3. Folder/note browsing, grid/list, breadcrumbs, Back callback.
4. Search, sorting and favourites/bookmarks.
5. Trash, restore and purge with explicit confirmation.
6. Rename, move, new folder and node operations using documented CloudRepository.apply JSON.
7. Preserve IDs/order; optimistic updates only with safe rollback/reconciliation.
8. Display UploadQueue status; coordinate Agent 6.
9. Fake repository fixtures for UI tests.
10. Support all four Prism styles with existing helpers.
11. Dedicated English/German strings following LanguageState; don't edit Strings.kt.
12. Supply tests/screenshots to Agent 10.

## Constraints
Agent 5 real repository/session; Agent 6 uploads; Agent 9 navigation; Agent 0 contracts. No payload changes/new libraries. Purge requires confirmation.

## Acceptance
Grid/list; breadcrumbs/search/sort/favourites; rename/move/create/trash/restore/purge; upload status; empty/loading/offline/signed-out states; four styles; no gallery regression.

## Handoff
Use handoff template: screen inventory, callback, fixtures, operation coverage and Agent 9 wiring requests.