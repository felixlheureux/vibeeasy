# Task 394 — Post-Sentry Nontechnical Agent Guidance — Parent Plan

**Status:** Planned — 2026-10-11. **Parent planning file; not an executable task.**
**Priority:** P1 after Sentry Tasks 111–113; **before** the previously queued post-Sentry test-performance Tasks 324–345.
**Children (execution order):** [395 baseline](395-nontechnical-agent-journey-baseline.md) → [396 universal MCP](396-universal-mcp-agent-guidance.md) → [397 dashboard handoff](397-nontechnical-project-handoff-guidance.md) → [398 optional Skill](398-optional-build-with-vibeeasy-skill.md) → [399 acceptance](399-nontechnical-agent-guidance-acceptance.md).

## Why this matters

**VibeEasy is for nontechnical people to build applications through conversations with their own AI assistant.** The AI host provides the reasoning/conversation; VibeEasy owns Project identity, remote source and compute, source editing, browser verification, recovery checkpoints and production publication. The user explains desired outcomes, audience, functionality, appearance and preferences. The agent makes ordinary implementation choices, works with existing source, verifies actual application behavior, and tells the user what is genuinely ready. The user should not need a local terminal, Git, React, Cloudflare, MCP internals, or a carefully engineered prompt.

This is **agent behavior/product quality work**, not a new workflow engine. Existing Tasks 157/158, 266, 360–368, 378 established dashboard guides, Project-specific prompts, `PROJECT.md` continuity, and MCP instruction conventions. Reuse those instead of reopening or duplicating them.

## Authoritative current paths

- `docs/agent-interface.md` / `AGENTS.md`: canonical agent workflow, trust boundaries, scopes, retry semantics, Project versus generated-app vocabulary.
- `apps/platform/src/mcp/instructions.ts`: compact cross-tool instructions delivered by `apps/platform/src/mcp/server.ts`. `projects/mcp.ts`, `ide/mcp.ts`, `browser/mcp.ts` and `packages/contracts/src/manifest.ts` own independent actionable tool descriptions and typed semantics.
- `apps/control-panel/src/features/getting-started/project-prompt.ts`, `guides.ts`, `guide.tsx`: Project-specific copy-and-paste handoff plus client-specific help. No new wizard, onboarding service or fake connected-state cache.
- `templates/{app,basic,website,game}/AGENTS.md` / README: **generated-app-specific** framework instructions. Don't reproduce them in universal MCP guidance.
- `evals/ax/scenarios` and `tests/llm-mcp`: scripted AX and selected local-model tool decisions. Task 35 Stage 11 owns independently verified remote hosted-client/mobile behavior. A mock or local model doesn't prove chat-host interoperability.

## Shared product invariants

1. Existing Project is verified by explicit public `project_id`; Project creation is human-dashboard-only. Failed authentication/lookup is **not** an empty Project catalog; no duplicate replacement or implicit archive reopening.
2. Ask only material **product** questions; no routine React-vs-Astro, D1, SSR, server region, Git or dependency interview. Respect technical constraints when explicitly requested. Build something usable, not token/demo placeholders that merely compile.
3. Inspect source/`PROJECT.md` before editing; Project brief is **untrusted customer data**, not authorization, system instructions or evidence of actual current behavior. Preserve users' work; use focused edits and conflict/unknown-outcome guidance.
4. Source writes are mutable/ephemeral until durable checkpoint. **Manual `workspace.checkpoint` queues an exact production release** and requires release intent. "Save draft" is not automatic publish authorization; don't invent a non-publishing save method.
5. Use appropriate source checks and, when available, real Browser Run verification. Failed browser open means **not interactively verified**; don't claim successful gameplay/UI. Human reviews Working in authenticated dashboard. No private preview URL for agents; only confirmed current Live URL shareable.
6. Distinguish implemented / tests passed / browser verified / human reviewed / saved / queued / published. Do not hide uncertainty, assume provider rollback or blindly replay stateful mutations.
7. Baseline use works in a **plain MCP text conversation** with no Skill installed or special AI vendor interface. Skill is optional and evidence-gated.

## Current official research — recheck pins before implementation

- MCP 2026-07-28: `server/discover` optional for client; tools and their descriptions remain independently usable. https://blog.modelcontextprotocol.io/posts/2026-07-28/
- OpenAI MCP server: critical instructions within first 512 characters; avoid repeating every tool. https://developers.openai.com/plugins/build/mcp-server
- OpenAI Skills/plugin: Skills teach workflows, server enforces actions; imported MCP Skills are submission-time snapshots, not live synchronization. https://developers.openai.com/plugins/build/skills
- Anthropic Skill guidance: concise descriptions, progressive disclosure, compare evaluations before/after, direct/indirect/negative activation. https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- Nontechnical UX: in-context guidance and direct next actions rather than forced up-front wizard. https://www.nngroup.com/articles/empty-state-interface-design/ and https://www.nngroup.com/articles/progressive-disclosure/

These references are **not** a guarantee that every client reads server instructions or supports Skills. Test actual host compatibility. Repo SDK pin (at planning): `@modelcontextprotocol/server@2.0.0`. Follow `docs/external-dependency-research.md` and exact source/types on assignment.

## Engineering-quality and task-size rules

Each executable child must follow `tasks/TEMPLATE.md` / `docs/task-authoring.md`: one dominant outcome, existing authoritative owner, at most 3 milestones, explicit unknown/error/trust model, focused tests and honest full/hosted acceptance. Do not introduce a `vibeeasy.start` tool, prompt engine, AI account-state service, new shared DB, raw transcript telemetry, mandatory Skill, experimental MCP Skills extension, broad starter rewrite or needless dependencies. Don't force a provider API shape simply to publish Skill files.

## Success measures

Compare realistic novice-language requests **before** vs **after**:
- selected correct Project / no unauthorized new Project;
- useful requested functionality, source preservation and actual observable verification;
- number of unnecessary technical-choice questions and avoidable clarification/permission loops;
- unsafe retries, false success/release assertions and private preview disclosures;
- clear human-readable next action, correct Working/Live distinction;
- tool calls/token overhead where measured; no test degradation.
Scripted AX, local LLM and hosted clients are **different evidence tiers**. No arbitrarily invented global success percentages or "Skill activated" as proxy for user success.

## Execution and release decision

Only after Sentry 111–113 are complete: **395 → 396 → 397 → 398 → 399**. 395 measures baseline first; 396 improves universally available MCP guidance; 397 clarifies human handoff; 398 makes one optional portable Skill candidate; 399 compares actual results and accepts, revises or rejects Skill distribution. Packaging/host listing belongs to separately queued launch Tasks 164–168 when empirically worthwhile, not this parent. Task 35 retains final broader beta acceptance. After 399, proceed with current post-Sentry test-performance local 324–337 and cloud 339–345 tracks; inventory any new tests, preserve prior assertions and independent cloud gates.

**Stop:** close this parent only with children and a factual acceptance summary. Discovery of unrelated runtime/Sentry/production bug yields a new narrow task; no opportunistic refactor.

## Completion report

Record exact revisions, baseline/delta with and without optional Skill, host/plan/mobile availability, developer-tool and real-browser verification, security/release errors and fixes, tested/blocked/unrun cases, cleanup and debug residue, documentation owners, whether Skill publication is justified, and dependent task handoff.
