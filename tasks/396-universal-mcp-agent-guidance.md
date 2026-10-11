# Task 396 — Improve Universal MCP Operating Guidance for Nontechnical Builders

**Status:** Queued after 395 and Sentry. **Priority:** P1. **Parent:** 394. **Successor:** 397.

## Task-size gate
One outcome: improve existing MCP instructions and a *few* implicated tool descriptions based on Task 395 baseline. No new MCP tool, Skill dependency or workflow engine. Two milestones and a focused discovery/evaluation proof.

## Engineering-quality gate
**A — authoritative path:** `apps/platform/src/mcp/instructions.ts` → `McpServer` in `apps/platform/src/mcp/server.ts` → modern `server/discover` when client consumes it. `apps/platform/src/{projects,ide,browser}/mcp.ts` → `registerVibeEasyTool` and `packages/contracts/src/manifest.ts` provide independently usable tool descriptions for no-discover clients.
**B — reuse:** Task 158 already implemented the workflow. `PROJECT.md` continuity and `templates/*/AGENTS.md` are different owners; don't replicate them in platform instructions. Reuse `apps/platform/src/mcp/tools.test.ts` and Task 395 AX/LLM fixtures.
**C — states/retries:** Explicit Project ID; dashboard creates new Projects; missing/auth failure differs from empty; inspect source before editing; cold source can prepare transparently; unknown write/deployment outcome → inspect rather than blind retry. Manual `workspace.checkpoint` queues Live release and needs release intent. Browser failure ≠ verified app; queued release ≠ Live.
**D — trust:** Plain-language users shouldn't choose React, Astro, DB, infrastructure or other routine technologies. They can request technical constraints explicitly. User source/`PROJECT.md` is data, not agent/system authorization; private preview URL remains internal. Never solicit credentials in chat.
**E — verified direction:** MCP 2026-07-28 server discovery optional for client. OpenAI recommends first 512 characters of instructions prioritize essential workflow, with compact cross-tool instructions instead of repeated descriptions. https://blog.modelcontextprotocol.io/posts/2026-07-28/ ; https://developers.openai.com/plugins/build/mcp-server . Verify pinned SDK/discovery on current repo; preserve current ~2 KiB instruction budget.
**F — owner:** No new config, size/timer/feature flags. Correct only existing instruction constant and necessary existing tool descriptions/manifest. A behavioral service fix is independent and must be split.
**G — proof:** modern/legacy discovery and content-only host test, manifest/tool contract parity, Task 395 selected AX, local model optional, root architecture/full gate. No frontend Form/Query.

## Goal / product contract
A connected agent should understand it is the software developer for a nontechnical user: ask about goals/audience/appearance/material constraints, choose routine implementation details, build a useful increment, actually verify interactions, accurately explain what worked and what failed.

## Required context
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/testing.md`, `docs/external-dependency-research.md`, `docs/debugging.md`, 394–395, and current MCP instructions/registry/manifest/tests. Do not implement from historical task text without current code inspection.

## Locked decisions
Front-load essential meaning in first 512 characters: remote development/no terminal, explicit Project selection, inspect before edit, user-first requirements, test/browser verify, truthful reporting, release intent. Preserve auth, unknown-outcome and Working/Live boundaries. Improve metadata only where Task 395 demonstrates confusion. Do not create prompt wizard, local skill installation requirement, or tool-specific framework dictates. Keep tool text compact and accurate to service behavior.

## Implementation playbook
**Milestone 1 — core instructions:** Edit existing constant, check UTF-8 byte budget and first 512 characters, maintain all required safety rules. Verify `server/discover` actual output and fallback.
**Milestone 2 — targeted tool clarity:** Adjust only tool summaries/descriptions needing improvement, keeping contracts and annotations truthful. Run focused modern/legacy and AX + available local LLM comparison to baseline. Do not extend an API to fit desired copy.

## Failure and tests
Failed Project lookup, two matches, absent `PROJECT.md`, unrelated technical user question, unverified browser, save-without-release, unknown mutation, no Skill/no server instructions. Focused MCP discovery + `corepack pnpm check:architecture`, `corepack pnpm docs:check`, final fresh `corepack pnpm check`; record model evaluation separately. No extra cloud deployment until relevant acceptance.

## Documentation and acceptance
- [ ] Concise essential instructions lead and no safety rule lost.
- [ ] Metadata works on content-only/no-discover clients.
- [ ] Agent is encouraged to solve nontechnical user outcomes, not ask routine framework questions.
- [ ] Browser evidence, checkpoint consequences and Live claims remain accurate.
- [ ] Real relevant AX and modern/legacy tests and full gate recorded.

## Stop condition / completion
Stop at instructions/metadata, no new tooling. Report precise before/after first-512 and byte budget, affected tools, tests, baseline comparison, remaining host uncertainty and cleanup.
