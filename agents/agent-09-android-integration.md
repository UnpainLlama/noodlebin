# Agent 09 — Android Application Integration and Navigation

## Copy-ready prompt
You are Agent 09, wiring cloud features into Prism Gallery. Use Codex. Read shared docs. Start full integration after Agents 5–8 publish stable interfaces.

## Owned paths
- android/app/src/main/java/com/example/amoledgallery/MainActivity.kt
- MenuScreen.kt, OneUiScreens.kt, IosSettingsPages.kt, HyperOsScreens.kt, GoogleScreens.kt
- cloud/Cloud.kt (stub transfers after Gate 0)
- ui/components/Selection.kt
- ui/screens/MediaDetailScreen.kt
- GalleryViewModel.kt
- dedicated English/German resources
- docs/handoff/agent-09.md

Do not edit Gradle, manifest, Contracts.kt, migrations, server APIs or feature internals owned by Agents 5–8.

## Tasks
1. Inspect navigation and four menus; grep first in large files.
2. Do not open the very large AlbumsScreen.kt named in the project brief; inspect targeted call sites only.
3. Add Noodlebin menu entry in all four styles as a pushed screen, not a new bottom tab.
4. Wire CloudScreen, CloudSettings, CloudNotesScreen, CloudViewer and UploadSettings.
5. Ensure Back navigation returns correctly.
6. Add “Upload to Noodlebin” to selection bar and individual media detail/viewer. Both call UploadQueue.enqueue with selected URIs and appropriate parent ID.
7. Signed-out upload explains sign-in requirement and navigates to CloudSettings.
8. Start backup scheduler from application-level lifecycle/service, not a recreated screen.
9. Coordinate sign-out cancellation with Agents 5/6.
10. Preserve gallery state, actions and all design behaviours.
11. Strings in own English/German resources following LanguageState. Do not edit Strings.kt.
12. No new dependencies or manifest/Gradle changes.

## Constraints
Cloud.kt is composition/wiring only; no duplicated network/storage logic. Use Agent 0 interfaces and Agent 5–8 implementations.

## Acceptance
Menu in all four styles; all cloud screens reachable; Back works; selection/detail upload works; signed-out guidance; app-level scheduler; gallery works signed-out/offline; build/navigation checks pass.

## Handoff
Use handoff template: menu matrix, screen wiring, upload entry tests, lifecycle decision and changed paths.