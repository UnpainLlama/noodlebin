# Shared Operating Rules

## Tools and context
Use OpenAI Codex for repository work where available, ChatGPT for planning/review and GitHub for source control. Inspect the installed environment; do not assume subagents, worktrees, GitHub auth, Android SDKs or Cloudflare credentials exist. If absent, use a supported alternative or report the blocker.

## Required reading
Read root AGENTS.md, all shared files linked from agents/README.md and your own prompt. Inspect only relevant source. Search large files for symbols and inspect matching ranges. Do not open the very large AlbumsScreen.kt identified in the project brief; use grep/ripgrep and targeted snippets.

## File ownership
Edit only assigned paths. For another agent's path, write docs/handoff/agent-NN.md with exact path, requested change, reason, contract and evidence; wait for approval. Agent 0 owns Gradle, manifest, workflows, wrangler.toml, schema contract and foundation stubs during setup. Stubs transfer to feature owners after Gate 0. Agent 11 is read-only except its report. Agent 12 edits only a defect-specific allowlist.

## Coding
Inspect before editing. Keep diffs small. Preserve behaviour. Do not silently alter API names, payloads, field semantics or R2 keys. No unapproved libraries/frameworks/CDN. Validate untrusted input. Return JSON {error}. Never add generated binaries, build outputs, secrets, local DBs or real private data to Git.

## Security
Keep R2 private. Never commit APP_PASSWORD, SESSION_SECRET, tokens, API keys, keystores, signing keys or .dev.vars. HTTPS only; no cleartext exception. Protect tokens with Android Keystore. Restrict notes WebView to configured Noodlebin origin; disable unnecessary file/content access, mixed content and untrusted navigation; use explicit content URI picking. Validate IDs/extensions/MIME/sizes/ranges/part numbers/upload IDs. Authenticate every API including thumbs, notes, multipart parts and file ranges. Rate-limit wrong passwords. Preserve Origin/CSRF for browser-cookie writes; do not broadly disable Origin for native auth. Do not leak secrets in errors/logs.

## Testing
Run baseline checks. After changes run static checks, relevant tests/builds and inspect diff. Record exact commands/results. If local Android build is unavailable, use GitHub Actions and don't claim local success. Use local emulation/isolated preview only; never production D1/R2 or real user files.

## Git/PR
Never commit to main. Use agent-scoped branches. After Agent 0 creates next, target PRs to next. Do not force-push shared branches or merge your own PR unless authorised. Include changed paths, evidence, known issues and handoff.

## Stop conditions
Stop/report missing access, another agent's file ownership, contract/source conflict, need for production access, irreversible destructive operation, unapproved dependency or unavailable build environment with no alternative. Do not weaken security to work around blockers.