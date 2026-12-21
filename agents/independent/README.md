# Independent Agent Launch Prompts

These prompts are self-contained. Give each agent only its corresponding prompt file; it does not need another agent's chat history or a copy of the other prompts.

Repository context:
- Integration repository: UnpainLlama/noodlebin
- Android source repository: UnpainLlama/PrismGallery
- Production branch: main
- Integration branch: next, created by Agent 0
- Target integrated Android folder: android/

Start Agent 0 alone. Do not launch feature agents until Agent 0 has established the branch, source import, shared interfaces, schema, preview environment and CI baseline.

Launch in dependency-aware waves:
1. Agent 0 alone.
2. Agents 1, 2, 4 and 5 after foundation contracts are frozen.
3. Agents 3, 6, 7 and 8 when their stated dependencies are ready. Mock/fake implementations are permitted only where their individual prompt says so.
4. Agents 9 and 10 for integration and final QA.
5. Agent 11 for independent release review.
6. Agent 12 only for a named defect.

The exact prompts are separate files in this directory: agent-00.md through agent-12.md. These launch prompts include the key architecture, scope, constraints, dependencies, acceptance criteria and handoff requirements. The shared project documents in /agents are supplementary reference, not a substitute for an agent-specific assignment.