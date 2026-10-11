# Task 399 — Nontechnical Agent Guidance and Optional Skill Acceptance

**Status:** Queued after Tasks 395–398 and Sentry. **Priority:** P1. **Parent:** 394. **Type:** acceptance/audit, NOT omnibus remediation. **Next:** existing test-performance Task 324 and Task 339, and final beta Task 35.

## Task-size gate
One outcome: evidence-backed decision whether universal MCP guidance/handoff measurably improves nontechnical-user success and whether optional Skill is worth maintaining. Reuse AX, local LLM and current Task 35 hosted clients. Up to 3 acceptance milestones; bugs yield narrow child tasks.

## Engineering-quality gate
**A — authoritative path:** Real user novice prompt / Project handoff → hosted AI with OAuth MCP → verified existing Project → source/`PROJECT.md` → focused development + actual checks and Browser Run → human Working dashboard → only authorized manual checkpoint and confirmed Live check. Tool/service truth wins over agent statements; Skill only optional guidance.
**B — reuse:** 395 baseline, 396 instructions, 397 prompt/Guide, 398 Skill candidate, `evals/ax`, `tests/llm-mcp`, Task 35 Stage 11. No new agent analytics platform or duplicate full cloud fixture.
**C — states/concurrency:** Explicit test-owned identities/Projects only. No unauthorized checkpoint/Live, no blind unknown retry; cold source/unsaved work correctly described. Browser failure cannot be marked passing. Host disconnect does not undo admitted operations. All cloud resources have exact cleanup receipts, no delete by prefix.
**D — trust:** Synthetic nontechnical prompts; don't store customer transcripts, credentials, private source or provider tokens. Product choices like colour/user action are legitimate human questions; React/SSR/D1 is routine engineering unless requested. Keep untrusted `PROJECT.md` inert for auth/command choice.
**E — upstream:** MCP clients need not consume server-wide instructions; Skill availability varies by host and OpenAI plugin Skill import may snapshot content. Verify deployed SDK/host plan/region/product instead of assuming compatibility. https://blog.modelcontextprotocol.io/posts/2026-07-28/ ; https://developers.openai.com/plugins/build/skills ; https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices .
**F — quotas:** Existing AX/LLM/cloud limits, no blanket retry or timeout increases. No new production metrics/state.
**G — proof:** `docs/agent-interface.md` source behaviour → actual tool outcomes; AX/LLM → tool choices and unnecessary tech questions; real hosted AI → success/declared limitations; existing Cloudflare fixtures → verified app/Working and cleanup, not "compiles" only. Task 35 final broader beta gate remains separate.

## Goal
Prove or reject improved quality of VibeEasy app building **for nontechnical people**, with universal MCP-only usability and one optional Skill tested separately.

## Required context / starting map
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/testing.md`, `docs/debugging.md`, Task 35 Stage 11, Tasks 394–398 and current code. Inspect `evals/ax/runner.ts`, `tests/llm-mcp/agent.ts`, current hosted Project/Browser Run tests and Project handoff. Revalidate client account/region/capability before tests.

## Locked acceptance scope
Compare same novice requests in (A) measured baseline, (B) revised universal MCP no Skill, (C) revised with optional Skill when supported. Metrics: correct Project identity, useful implemented function, source preservation, tests/browser actually run, unnecessary technical questions, dangerous retries/permissions, false claims, plain-language user next step, tool/token overhead when measurable. Keep human usefulness judgement distinct from deterministic checks; don't fabricate a universal quality score.

## Implementation playbook
**Milestone 1 — reproducible comparison:** Replay representative Task-395 prompts with unchanged success rubric; measure baseline vs new MCP (without Skill), and Skill condition if possible. Record exact model/instructions/host mode, source state and failures. A no-op must fail outcome rubric.
**Milestone 2 — real hosted cross-client workflow:** Reuse Task 35 hosted OAuth fixture and exact Cloudflare development revision. Prove at least two eligible distinct hosted AI products plus actual mobile-supported surface (or report eligibility blocker). Start with human dashboard creation; assistant uses exact ID and reads existing brief/source; modify and verify actual behaviour; new chat/second host resumes context; no Skill required. Test direct/indirect/negative Skill activation in one supported real client if available; else Skill publication remains unproven. Don't confuse desktop viewport with mobile host.
**Milestone 3 — verdict/cleanup:** Record which guidance helped/hurt and accept/rework/reject Skill. Do not publish skill by default; if supported, send distribution to independent launch Tasks 165–168 and revalidate snapshot drift. Confirm all owned resources cleaned, final fresh deterministic gate and selected hosted test evidence. Any infrastructure defect becomes separate small task.

## Failure/recovery cases
Auth failure vs empty list; new Project without creation intent; source overwrite; "save" vs publish; compile success with browser failure; unknown mutation; Working URL disclosure; Skill incorrectly activated; missing compatible host. Preserve original error evidence and not-tested cells.

## Tests and proof
Selected AX + available local LLM, modern/legacy MCP content/structured discovery, real local dashboard handoff, actual hosted clients/cloud with explicit preflight, final clean `corepack pnpm check` and ownership cleanup. Do not weaken tests or hide missing cloud credentials as green.

## Documentation impact and acceptance
- [ ] Universal non-Skill path proves correct Project, useful verified app and truthful plain-language user results.
- [ ] Routine architecture choices are not pushed onto nontechnical user; necessary preferences still requested.
- [ ] Release authority, user source, private Working and unknown-outcome protections unchanged.
- [ ] Baseline/new/Skill comparisons have same rubric and real evidence with explicit unknown/blocked cells.
- [ ] Two distinct eligible hosted clients and actual mobile surface tested or named beta blockers.
- [ ] Skill accepted/reworked/rejected based on evidence, not presence of SKILL.md.
- [ ] Parent 394, current docs and downstream test-performance inventory reflect actual changes, focused/full gates and cleanup.

## Stop condition / report
Stop at measured acceptance; don't ship broad SDK/provider fixes. Report baseline vs revised vs Skill table, source/Browser Run evidence, nontechnical questions, true tests and Live outcomes, host versions/eligibility, security negatives, owned cleanup/debug residues and Task 35 blockers.
