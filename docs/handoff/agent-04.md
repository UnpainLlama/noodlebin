# Agent 04 — Web design system handoff

## Objective status

**Implementation complete; review and Agent 03 integration remain.** Four distinct web visual systems and eight light/dark combinations are implemented within Agent 04's owned paths. No HTML, application JavaScript, backend, Android, Wrangler, or shared API files were changed.

## Files changed

- `public/app.css` — imports the four theme sheets and adds a shared semantic-token compatibility layer for the existing application selectors.
- `public/styles/liquid-glass.css` — Liquid Glass light and dark palettes and frosted-surface treatment.
- `public/styles/one-ui.css` — One UI light and AMOLED-oriented dark palettes, with spacious hierarchy and rounded controls.
- `public/styles/hyperos.css` — HyperOS light and dark palettes, with crisp controls and compact hierarchy.
- `public/styles/gemini.css` — Gemini light and dark palettes, with restrained blue/violet accents and soft surfaces.
- `public/styles/theme-picker.js` — documented ES-module initialization and theme-setting API with guarded localStorage persistence.
- `docs/handoff/agent-04.md` — this implementation and integration handoff.

## Theme integration contract for Agent 03

### Root attributes

Set the attributes on the document's `html` element:

| Attribute | Accepted values | Default |
| --- | --- | --- |
| `data-style` | `liquid-glass`, `one-ui`, `hyperos`, `gemini` | `liquid-glass` |
| `data-mode` | `light`, `dark` | `dark` |

All eight combinations have their own palette definitions. The style sheets are imported by `/app.css`; do not add four extra stylesheet links.

### Initialization and controls

Load the module from `/styles/theme-picker.js` on both the main application page and the login page. Initialize it after the root element exists:

```js
import { initThemePicker, THEME_STYLES, THEME_MODES } from "/styles/theme-picker.js";

const themePicker = initThemePicker();

// Call from the existing accessible style/mode controls:
themePicker.setTheme({ style: "gemini", mode: "light" });

// Read the active settings when populating control values:
const activeTheme = themePicker.getTheme();
```

The module does not create picker markup or modify application behavior. Agent 03 owns the accessible controls and their placement. Initial resolution order is explicit initializer options, a valid saved preference, valid existing root attributes, then the defaults above.

### Exported API

- `THEME_STYLES` and `THEME_MODES` — supported picker values and labels.
- `DEFAULT_THEME` and `THEME_STORAGE_KEY` — defaults and versioned persistence key (`noodlebin.theme.v1`).
- `initThemePicker(options)` — initializes the root attributes and returns a controller with `getTheme()` and `setTheme({ style?, mode? })`.
- `getTheme({ root? })` — reads normalized root attributes.
- `applyTheme({ style?, mode?, root?, persist?, storageKey? })` — applies validated attributes directly.

The module safely catches localStorage read/write failures; theme application still works in private or restricted browsing contexts. Successful changes dispatch `noodlebin:themechange` from the root element with the selected `{ style, mode }` in `event.detail`. An optional `onChange(theme)` callback is supported by the initializer.

**Login integration:** initialize the same module on `login.html` so the saved preference also skins sign-in. The login page does not need its own theme selector. Keep the existing `/app.css` link.

## Test evidence

| Check | Result | Evidence / scope |
| --- | --- | --- |
| Eight style/mode definitions | **PASS** | Static audit found all four styles with both `light` and `dark` root selectors. |
| Theme stylesheet wiring | **PASS** | All four sheets are imported at the top of `public/app.css`. |
| CSS structural checks | **PASS** | Balanced braces and comment delimiters in the main stylesheet and all four theme sheets; imports precede rules. |
| Legacy default semantic fallbacks | **PASS (static)** | Added 33 `:root` fallback tokens using the original palette: selected tree colors, save/dirty and status colors, links, code blocks, menu/dialog surfaces, focus and selection colors. Theme login-button accent styling now applies only when both theme root attributes are initialized. |
| Palette contrast | **PASS (token-level)** | All eight combinations meet 4.5:1 for the audited text, muted/subtle text, accent/link, status colors and white primary-button text against the page and panel bases. Lowest measured ratio: **4.79:1**. This is a token calculation, not a browser pixel audit. |
| Keyboard-focus and reduced-motion hooks | **PASS (static)** | Shared `:focus-visible` treatment, an explicit `.mi:focus-visible` menu-item ring and `prefers-reduced-motion: reduce` overrides are present. |
| Responsive breakpoints | **PASS (static)** | Existing 800px, 620px and 390px breakpoints remain in `app.css`; theme-specific phone adjustments are scoped to the same existing layout. |
| Login styling hooks | **PASS (static)** | Existing `.login`, form input, label, accent-backed submit button and `#lm.err` states are covered by the shared token layer. |
| Theme module syntax/API smoke test | **PASS** | Node 22 syntax check and a fake-root/localStorage smoke harness passed 10 assertions covering defaults, persistence, attribute updates, change events, invalid values, restoring saved preferences and storage failure. |
| Existing HTML ownership | **PASS** | `public/index.html` and `public/login.html` blob hashes match `next`; neither file was modified. |
| Full repository `npm test` | **PASS via GitHub Actions** | [R2 storage tests run #50835152041](https://github.com/UnpainLlama/noodlebin/actions/runs/50835152041) completed successfully on implementation commit `f1e4570f51184903f0766d835ec7ada26929956b` before the final documentation-only update; the run lists both `npm ci` and `npm test` as successful steps. Local execution was not possible because outbound GitHub clone/download DNS resolution failed. |
| Desktop/mobile browser layout, keyboard traversal, reduced-motion emulation and login rendering | **NOT RUN** | No browser run against the committed app was available in the local checkout. CSS hooks and responsive rules were statically checked only. |
| Screenshots / visual regression | **NOT AVAILABLE** | No screenshots are attached; do not treat the palette audit as visual evidence. |

## Known limitations and outstanding work

1. Agent 03 must load and initialize the module on both `index.html` and `login.html`, and connect its accessible style/mode controls to `setTheme()`. This handoff intentionally does not edit those owned files.
2. The note editor's in-document content uses the shared theme tokens and existing selectors. A separate document rendered inside an iframe has its own document cascade and cannot inherit the parent page's CSS; the existing viewer frame/container is themed, but cross-document iframe content needs its own stylesheet integration if that view requires it.
3. Browser-based visual validation is still outstanding: all eight combinations at desktop and phone widths, keyboard traversal/focus visibility, reduced-motion emulation, login-page rendering and screenshots should be reviewed after Agent 03 integrates the module.
4. The contrast result is calculated from defined palette tokens against page/panel base colors; translucent glass surfaces, images, browser antialiasing and every dynamic content state should receive visual review.

## Security, data and production impact

- Theme preference is the only persisted data; it is stored locally under `noodlebin.theme.v1`.
- No network requests, remote fonts, CDNs, third-party icon libraries, logos or external assets were added.
- No backend API, account data, notes, files, R2/D1 data, Android code, Wrangler configuration or shared API contract was changed.
- Production was not deployed or modified.

## Pull request

Open for review: [PR #3 — feat(web): add four theme systems and picker API](https://github.com/UnpainLlama/noodlebin/pull/3). The branch is `agent-04-web-design` and the target integration branch is `next`. The PR must remain open for review and must not be merged by Agent 04.
