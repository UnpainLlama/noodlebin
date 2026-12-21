# Noodlebin × Prism Gallery — Agent Pack

**Platform:** OpenAI ChatGPT / Codex. This replaces the Claude-based plan.  
**Scope:** Copy-ready prompts for Agents 0–12, shared engineering rules, architecture, contracts, sequencing, GitHub workflow, tests and release requirements.

## Start here
Read this file, MASTER-PLAN.md, OPERATING-RULES.md, ARCHITECTURE-AND-API-CONTRACTS.md, DEPENDENCIES-AND-SEQUENCE.md, GITHUB-AND-ACCESS.md, TESTING-SECURITY-RELEASE.md and your assigned prompt. Verify repository access and branch state before editing.

## Repositories
| Repository | Role | Default branch |
|---|---|---|
| UnpainLlama/noodlebin | Integration workspace: Pages Functions, web app, tests and final Android project under android/ | main |
| UnpainLlama/PrismGallery | Android source to import under android/ | master |

Agent 0 copies Prism Gallery without .git, build output or local secrets, preserving its licence. Keep the original repository unchanged unless an upstream change is explicitly authorised.

A Cloudflare R2 bucket may be named noodlebin-data. A GitHub repository with that name also exists; it is not the bucket and must not be used as application storage.

## Roster
| Agent | Role | Activation |
|---|---|---|
| 00 | Foundation/repository integration | First |
| 01 | D1, authentication, node operations and notes API | After contract freeze |
| 02 | R2 multipart, thumbnails, downloads and streaming | After contract freeze |
| 03 | Web API migration and note embeds | After API freeze; mocks allowed |
| 04 | Web design system: four styles, light/dark | After baseline |
| 05 | Android session, repository, settings and notes client | After Android contracts |
| 06 | Android upload queue and album backup | After interfaces and Agent 2 protocol |
| 07 | Android cloud browser | After interfaces; fake repository allowed |
| 08 | Android downloads, offline cache and viewer | After interfaces and Agent 2 protocol |
| 09 | Android navigation and gallery upload actions | After Agents 5–8 interfaces |
| 10 | QA, security, privacy and regression | Test design early; final report after integration |
| 11 | Independent integration/release reviewer | After QA evidence |
| 12 | Recovery/defect-fix specialist | On demand only |

There are **13 agents numbered 0 through 12**. Agent 12 is a reserve specialist, not an unrestricted parallel developer.

## Launch
Copy the complete prompt from the assigned agent file into a Codex task/session. If the installed version supports subagents, use bounded subtasks. Otherwise use separate sessions or sequential tasks with isolated worktrees. Separate ChatGPT conversations do not automatically share history, files, credentials or working directories.

## Operating model
- ChatGPT: planning, specifications, decisions and review.
- OpenAI Codex: repository edits, terminal commands, tests and worktrees where supported.
- GitHub: source of truth for branches, commits and PRs.
- GitHub Actions: remote Android build authority when local SDK is unavailable.
- Cloudflare preview resources: development/test only.
- Production: untouched until explicit owner approval.

A ChatGPT GitHub connector does not prove a separate Codex process inherits the same credentials. Every agent verifies access in its active environment. Never bypass GitHub permissions or product usage limits.

## Completion standard
An agent is done only when acceptance criteria are demonstrated, relevant checks were actually run, the diff is scoped, incomplete work is disclosed, handoff is complete and a PR targets next after Agent 0 creates it. A generated ZIP or assertion that code should work is not evidence.

Preserve existing product behaviour, node IDs, metadata, R2 paths, copyright and GPL-3.0 obligations. This is integration/migration, not a rewrite. No web framework/CDN, web offline mode or PDF.js.