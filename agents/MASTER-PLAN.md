# Master Implementation Plan

## Product outcome
Prism Gallery remains the native Android application. Noodlebin becomes the private cloud platform behind it and remains accessible through its existing browser app. Android gains sign-in, cloud browsing, notes, uploads, opt-in album backup, downloads, offline copies and cloud media viewing. The browser app remains a first-class client and must use the same APIs to prevent conflicting writes.

## Architecture
### Android
- Import the Prism Gallery Gradle project into this repository at android/.
- Preserve the existing Kotlin namespace/package.
- Confirm the new applicationId before Agent 0 finalises Gradle; do not invent one.
- Preserve all four Prism styles and current gallery behaviours.
- Add native cloud screens, networking, upload queue, downloads/cache and viewer integration.
- Add Internet and network-state permissions; require HTTPS and disallow cleartext.
- Protect device tokens with Android Keystore-backed encryption and prevent tokens being copied through Android backup.
- Use HttpURLConnection and org.json.
- WorkManager 2.9.x is the only pre-approved new Android dependency. Additional dependencies need written approval.
- New text goes in dedicated English/German resources following LanguageState. Do not edit Strings.kt.

### Backend
Cloudflare Pages Functions remain under functions/. D1 stores metadata and sibling order. Private R2 stores note HTML, file bytes, thumbnails and temporary upload objects. Auth supports browser sessions and native bearer tokens. Node operations are bounded, atomic/idempotent. Note revisions prevent lost updates. Multipart upload supports large files/resume. File delivery supports byte ranges and inline MP4/WebM.

### Web
Keep plain HTML/CSS/JS modules and public/ as Pages output. Migrate metadata/file actions to new APIs. Preserve menus/features. Add /?embed=notes and /?embed=notes&id={id}. Implement Liquid Glass, One UI, HyperOS and Gemini, each with light/dark. No framework, CDN, web offline mode or PDF.js.

## Current-state risks
Current Noodlebin README describes a single R2-backed index, private R2, cookie auth and a 25 MB upload cap. Prism Gallery README describes an offline-only app without Internet permission. Integration changes those facts: update privacy/permission disclosures, preserve local use while signed out, make backup opt-in and never delete phone originals during cloud operations. Inspect source before relying on this plan; report mismatches.

## Data rules
Preserve node IDs/field semantics/parent relationships. Preserve R2 keys notes/{id}.html and files/{id}.{ext}; new thumbnails at thumbs/{id}.jpg. Import index.json into D1 without changing IDs/order; R2 untouched during import. All R2 access remains authenticated. Stale note revisions return 409. Repeated ops create no duplicates. Phone deletion and local cache removal never delete cloud originals. Purge is explicit and requires confirmation. Document staging cleanup.

## Delivery
Agent 0 creates next from current Noodlebin main and establishes foundation. main remains production/untouched. Feature agents use scoped branches/worktrees and PRs into next. Start with three or four concurrent workstreams, adjusting to actual Codex capabilities, usage, machine capacity and review bandwidth. Never bypass usage limits. Agent 11 is independent release reviewer. Agent 12 handles named defects only.

## Non-goals
Do not replace Prism with a web wrapper; put the whole site inside Android; create a separate dashboard; build web offline mode; add PDF.js; change provider; expose R2 publicly; rewrite unrelated gallery functionality; or deploy/migrate production without explicit owner approval.

## Decisions Agent 0 records
1. Android applicationId.
2. Exact PrismGallery source commit imported.
3. D1 production/preview binding names and IDs (IDs are configuration, never secrets).
4. R2 production/preview bucket bindings.
5. Exact mapping of legacy index.json fields to D1 columns.
6. Device token expiry representation.
7. Note revision/ETag strategy.
8. Upload maximum policy based on verified current Cloudflare limits.
9. Release signing plan and whether CI artifacts are unsigned/signed.

Unknowns remain explicit; never silently guess.