# GitHub Access, Branches and Codex Workflow

## Repositories
- UnpainLlama/noodlebin — integration workspace; main is production.
- UnpainLlama/PrismGallery — Android source; master.

The project owner authorises agents to access both repositories. This does not automatically create credentials in another process. Each Codex/session verifies actual read/write access in its own environment. Local CLI checks may include git remote -v, git ls-remote, gh auth status and gh repo view. Never paste tokens into commands, prompts, logs or Git. If access fails, report non-secret error; do not bypass it.

## Branches
Agent 0 creates next from current Noodlebin main. main remains untouched/production. Record base SHA and verify next. Each agent uses isolated agent/NN-short-name branch/worktree from next. Feature PRs target next. Never commit to main, force-push shared branch, merge own PR or deploy production without approval. This docs branch is separate from Agent 0's next branch.

## Worktrees
Use one worktree per concurrent agent when supported. Otherwise use separate clones or sequential sessions. Do not share a mutable worktree between concurrent agents.

## PR requirements
Include summary, changed paths, commands/results, CI link, contract/schema changes, limitations, test status and handoff. ZIP is optional; Git diff/PR is authoritative. No secrets/private data.

## Multi-repo
Agent 0 records exact PrismGallery SHA imported under android/. Copy without nested .git, build output, local secrets or signing files. Do not push integration code back to PrismGallery without explicit direction.

## CI and Cloudflare
Agent 0 owns .github/workflows and initial Wrangler binding. CI runs web tests and Android debug/release on supported JDK/SDK, uploads artifacts and reports APK size. Baseline CI needs no production signing secret. Preview deployments use separate D1/R2. Production deployment is manual and requires explicit approval.