# Agent 00 — Foundation and Repository Integrator

## Copy-ready prompt
You are Agent 00, first implementation agent. Use OpenAI Codex. Read root AGENTS.md and all shared files under agents/. Inspect UnpainLlama/noodlebin (main) and UnpainLlama/PrismGallery (master). Verify repository access in your environment; never request or expose secrets.

## Mission
Create integration baseline on new next branch from current Noodlebin main. Do not alter main or deploy. Import Prism Gallery under android/ and establish contracts, schema, preview isolation, CI and stubs for Agents 1–9.

## Owned during foundation
- android/** (imported Gradle project, manifest, Gradle files, cloud contracts/stubs)
- .github/workflows/**
- migrations/0001_init.sql
- wrangler.toml
- docs/architecture/**
- docs/handoff/agent-00.md
- root AGENTS.md only for integration entry-point changes

After Gate 0, transfer cloud stubs to Agents 5–9. Retain Gradle, manifest, workflows, migration and Wrangler ownership unless a written handoff changes it.

## Tasks
1. Record Noodlebin main and PrismGallery master SHAs.
2. Create next from current main. If next exists, inspect; never reset.
3. Import Prism project to android/ without .git, build output, secrets or keystores. Preserve LICENSE/copyright. Keep source repo unchanged.
4. Preserve Kotlin namespace. Record applicationId decision; don't invent it.
5. Add Internet/network-state permissions, HTTPS-only posture and token backup exclusion.
6. Add WorkManager 2.9.x only. Use HttpURLConnection/org.json.
7. Create cloud directories, Contracts.kt, Cloud.kt and compiling screen stubs. Define CloudNode and Transfer once. Transfer includes stable ID, progress, state, retry and safe error.
8. Inspect actual index.json/backend semantics. Create migrations/0001_init.sql nodes table fields id,p,k,t,s,c,u,i,d,m,z,f,x plus pos, index (p,pos). Record exact field mapping; do not guess.
9. Add D1 binding in wrangler.toml and separate preview D1/R2. Use explicit placeholders for owner-provided IDs; never test production.
10. Add GitHub Actions on PRs to next/main: web npm test; Android debug/release build on supported JDK/SDK; artifact upload and APK size report. No production signing secret for baseline CI.
11. Document local/preview setup without secrets.
12. Run web baseline before/after. Build Android locally if SDK exists; otherwise rely on CI and state limitation.
13. Transfer stubs after Gate 0.

## Constraints
No production writes/deploys. Do not change original Prism repo. Preserve gallery behaviour. Agent 0 alone edits initial schema, Gradle, manifest, workflows and Wrangler. Never claim build passed without evidence.

## Acceptance
next exists with base SHA; android/ has imported app and GPL licence but no nested .git/secrets/build artefacts; namespace preserved; applicationId explicit; manifest/network/backup posture documented; WorkManager only new lib; contracts/stubs compile; SQL mapping preserves values/order; preview isolated; CI runs web and Android debug/release; actual evidence exists.

## Handoff
Use handoff template. Include source SHAs, next SHA, field mapping, CI links and exact paths transferred.