# Dependency Graph and Execution Sequence

## Wave 0 — Foundation
Agent 0 inspects both repos, creates next from Noodlebin main, imports Prism Gallery to android/, freezes Kotlin/API/schema contracts, configures preview D1/R2 and CI.

**Gate 0:** source/base SHAs recorded; Android/web baseline evidence; preview isolation; compiling stubs; unresolved decisions logged.

## Wave 1 — Backend and independent foundations
Agents 1, 2, 4, 5:
- 1: D1, auth, node/ops and notes API.
- 2: R2 multipart, thumbnails, files and streaming.
- 4: web styles/theme picker.
- 5: Android session, repository, cache and notes.

**Gate 1:** server endpoints tested; client compiles to contract; styling works with fixtures.

## Wave 2 — Client feature work
Agents 3, 6, 7, 8:
- 3: web API migration/embeds (mocks allowed before live backend).
- 6: WorkManager upload/backup (needs Agent 0 interface and Agent 2 protocol).
- 7: browser (fake repository allowed until Agent 5 ready).
- 8: downloads/offline viewer (needs contracts and Agent 2 API).

**Gate 2:** isolated modules/tests pass; interface mismatches resolved.

## Wave 3 — Integration and QA
Agent 9 connects Android navigation/gallery actions. Agent 10 runs integrated regression/security/privacy/licence review. Agent 10 may design tests earlier.

**Gate 3:** web suite, Android builds and server integration tests pass or failures are documented.

## Wave 4 — Independent review
Agent 11 is read-only and reports READY FOR OWNER APPROVAL, NOT READY or INSUFFICIENT EVIDENCE. It does not deploy or migrate production.

Agent 12 is on-demand only for a named defect with exact path allowlist.

## Dependency matrix
| Agent | Depends on | May prepare early? |
|---|---|---|
| 0 | none | foundation only |
| 1 | 0 | inspect source |
| 2 | 0 | inspect source/tests |
| 3 | 0; live 1+2 | mocks |
| 4 | 0 | static theme work |
| 5 | 0; live auth 1 | contract/mocks |
| 6 | 0+2 | queue design |
| 7 | 0+5 | fake repository |
| 8 | 0+2 | contract/fixtures |
| 9 | 5–8 | not full wiring before interfaces |
| 10 | 0–9 final | test design early |
| 11 | 10 and merged PRs | review prep |
| 12 | named failure report | no general work |

## Merge sequence
Agent 0; Agents 1+2; Agents 4+5; Agents 3,6,7,8; Agent 9; Agent 10; Agent 11. Actual order is controlled by gates, not agent number.

## Concurrency
Start with three or four independent workstreams; adjust to actual Codex features, usage, machine capacity, GitHub rate limits and review bandwidth. This is a recommendation, not a product limit. Never evade account limits. If subagents/worktrees unavailable, use isolated sessions or sequential tasks.

## Gate evidence
Require branch/PR, diff, exact test/build commands and results, known defects, updated contracts and handoff. A claim that code compiles is not evidence without a build result.