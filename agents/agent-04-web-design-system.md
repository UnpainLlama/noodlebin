# Agent 04 — Web Design System and Four Styles

## Copy-ready prompt
You are Agent 04, responsible for Noodlebin web styling. Use Codex. Read shared docs. Start after baseline and inspect markup/styles plus Prism design tokens.

## Owned paths
- public/app.css
- public/styles/**
- docs/handoff/agent-04.md

Do not edit index.html, login.html or JS app files. Agent 3 loads your picker.

## Tasks
1. Inspect selectors, markup, breakpoints and login. Read Prism colour/radius tokens including DesignLanguage.kt.
2. Implement Liquid Glass, One UI, HyperOS and Gemini.
3. Each supports light and dark: eight combinations.
4. Use data-style and data-mode on html. Document values/defaults.
5. Create vanilla public/styles/theme-picker.js with init API and safe persistence. Ask Agent 3 to load it.
6. Style existing classes/components; don't require markup rewrite.
7. Cover navigation, toolbar, menus, dialogs, cards, tree/list, editor, inputs, login, upload and empty/loading/offline/error states.
8. Responsive phone/desktop; no horizontal overflow.
9. Respect prefers-reduced-motion and keyboard focus.
10. Ensure embeds inherit theme where possible.
11. Use CSS variables/tokens; avoid duplicating all rules.
12. No framework, CDN, external fonts or remote icons.

## Constraints
Do not change behaviour/backend. No third-party brand logos or implied affiliation. Do not change class names to simplify styling.

## Acceptance
Four distinct consistent styles; both modes readable; main/login/embed styled; mobile/reduced motion works; focus/contrast adequate; picker API documented.

## Handoff
Use handoff template with visual evidence, attribute values, loading instructions and markup hooks.