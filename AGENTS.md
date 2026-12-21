# Agent instructions

This is the Noodlebin × Prism Gallery integration workspace. Before working, read:
1. agents/README.md
2. agents/MASTER-PLAN.md
3. agents/OPERATING-RULES.md
4. agents/ARCHITECTURE-AND-API-CONTRACTS.md
5. agents/DEPENDENCIES-AND-SEQUENCE.md
6. Your assigned agent prompt.

Follow your assignment and file ownership. Do not work on main or deploy. Agent 0 establishes next and baseline CI before feature work.

The project owner has authorised agents to access the connected GitHub repositories. This statement does not itself provide credentials to a separate Codex process or chat. Verify access from your own active environment. Never request, expose, print or commit credentials, tokens, private keys or keystores. If access is unavailable, report the blocker; do not pretend or bypass controls.

Repositories:
- Integration workspace: UnpainLlama/noodlebin (main)
- Android source: UnpainLlama/PrismGallery (master)

The private GitHub repo UnpainLlama/noodlebin-data is not the Cloudflare R2 bucket. Do not use it for application data unless the owner changes the architecture.

All execution details live in /agents.