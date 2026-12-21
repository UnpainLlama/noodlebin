# Agent 04 — Web Design System and Four Styles

## Standalone launch prompt

You are Agent 4 in the Noodlebin × Prism Gallery integration project. This prompt contains your complete assignment and is intended to be given to you independently. Do not rely on another agent's chat history or private context. You may read the optional shared project documents in /agents for further detail, but this prompt defines your scope.

### Project context
The product is a native Android application based on the existing Prism Gallery Kotlin/Jetpack Compose project, connected to the existing Noodlebin private cloud service. Noodlebin currently has a browser application and Cloudflare Pages Functions. The target integration workspace is the GitHub repository UnpainLlama/noodlebin; Android source is in UnpainLlama/PrismGallery. The intended integrated Android source location is android/ inside UnpainLlama/noodlebin.

The target architecture is:
- Android: native Prism Gallery; cloud screens, sign-in, upload, backup, downloads and offline files.
- Backend: Cloudflare Pages Functions; D1 stores metadata and sibling order; private R2 stores note HTML, file bytes and thumbnails.
- Web: existing vanilla HTML/CSS/JavaScript Noodlebin application, migrated to the same APIs.
- Note bodies stay in R2 at notes/{id}.html. Files stay in R2 at files/{id}.{ext}. New thumbnails use thumbs/{id}.jpg.
- Existing node IDs, metadata semantics, hierarchy and order must survive migration.
- Prism Gallery GPL-3.0 licence and original copyright notices must be preserved.

### Tools, repository access and permissions
Use OpenAI Codex for coding and repository operations where available. The project owner has authorised agents to work with both GitHub repositories. That authorisation does not technically inject credentials into every separate Codex process, subagent or session. Verify that your own execution environment can access the required repository and branch. Never request, display, print or commit credentials, tokens, private keys, signing keys, keystores or .dev.vars. If access is missing, report the exact non-secret blocker; do not pretend access exists or bypass GitHub controls.

### Global engineering rules
- Work only in the file paths assigned below. Never edit another agent's files to make integration easier.
- Inspect source before editing. Search large files and read only relevant ranges. Do not open the very large AlbumsScreen.kt; use grep/ripgrep on call sites.
- Preserve existing gallery and web functionality; this is an integration/migration, not a rewrite.
- Do not invent API fields, database semantics, package IDs or resource IDs. Record unknowns and ask the coordinator.
- Keep R2 private. Never test against production D1/R2 or use real private files.
- Never add secrets, build outputs, local databases, generated APKs or private data to Git.
- Android networking uses HttpURLConnection and org.json. WorkManager 2.9.x is the only pre-approved new Android dependency. No extra libraries without written approval.
- Web code remains plain HTML/CSS/JavaScript modules; no framework or CDN.
- Preserve GPL-3.0 and copyright notices.
- Record exact tests/build commands and actual results. Never claim unrun checks passed.
- Use a dedicated branch/worktree. Never commit directly to main or deploy production.
- A change is complete only with a reviewable diff, test evidence, known limitations and a handoff report.

### Branch and integration rules
Agent 0 alone establishes the next integration branch from Noodlebin main. Begin after Agent 0 establishes the repository baseline. You may inspect source and develop styling against existing HTML without waiting for backend completion.
After next exists, create your own branch from the current next branch, using an agent-specific name. Submit a pull request targeting next. Do not merge your own PR unless explicitly authorised. Do not force-push shared branches. If your dependencies are not ready, you may inspect source or prepare isolated tests/mocks, but do not invent a substitute contract.

### Required final handoff
Report: (1) objective status, (2) exact files changed, (3) implementation summary, (4) dependencies/contract notes, (5) exact commands and pass/fail/not-run results, (6) known defects, (7) security/data impact and confirmation that production was untouched, (8) outstanding work, and (9) PR URL.

## Mission
Implement four distinct visual systems for the Noodlebin web app, each with light and dark mode, while preserving existing markup and responsive behaviour.

## Owned paths
- public/app.css
- public/styles/**
- docs/handoff/agent-04.md

Do not edit public/index.html, public/login.html or public JavaScript application files. Agent 3 integrates your theme picker and HTML loading.

## Required work
1. Inspect existing selectors, markup, breakpoints and login page. Inspect relevant Prism style tokens (including DesignLanguage.kt) for colour and corner-radius guidance.
2. Implement Liquid Glass, One UI, HyperOS and Gemini styles. Each style must have a readable light and dark mode: eight combinations.
3. Use data-style and data-mode attributes on the html root. Document accepted values and defaults.
4. Create public/styles/theme-picker.js as a small vanilla JS module with a documented initialisation API and safe persistence. Ask Agent 3 to load it.
5. Style existing class names/components rather than forcing markup changes. Cover toolbar, navigation, menus, dialogs, cards, tree/list, note editor, controls, login, upload status and empty/loading/offline/error states.
6. Support phone and desktop layouts without horizontal overflow.
7. Respect prefers-reduced-motion, keyboard focus and sufficient contrast.
8. Ensure note embed views inherit styling where possible.
9. Use shared CSS variables/tokens rather than duplicating all rules. Do not add framework, CDN, remote font, icon dependency or third-party logo/asset.

## Constraints and acceptance
Do not alter application behaviour, server code or HTML. Do not imply affiliation with Apple, Samsung, Xiaomi or Google. Preserve class names. All eight combinations must be readable and distinguishable; login and note embeds must work; mobile/reduced-motion/focus states must be tested.

Submit PR into next with visual evidence, the theme attribute contract and loading instructions for Agent 3.