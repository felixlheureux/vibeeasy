# Task 398 — Pilot One Optional Build-with-VibeEasy Skill

**Status:** Queued after 397 and Sentry. **Priority:** P1. **Parent:** 394. **Successor:** 399.
**Prerequisite:** Actual catalog/create and entitlement service from 402–406 and AI/manual entry from 407–409 must be available before writing triggers. Skill remains optional guidance and never grants backend permissions.

## Task-size gate
One outcome: a concise standards-conforming optional Skill candidate evaluated on real nontechnical VibeEasy workflows. One `SKILL.md` and at most 1–2 useful linked reference files, ≤2 milestones. No public Skill publication, new MCP endpoint, workflow engine or full plugin package.

## Engineering-quality gate
**A — authoritative owner:** `docs/agent-interface.md`, current MCP instructions, real tool schemas, Project-specific source README/`AGENTS.md` are canonical. Skill is optional, purely agent guidance; cannot change Project service, authorization, checkpoint or error semantics.
**B — reuse:** Agent Skills open format and existing Task 158 guidance / `PROJECT.md` / novice baseline cases. Don't copy all tool schemas, framework instructions, or write another 2,000-line playbook.
**C — triggers/state:** Activate for explicit **new app creation**, existing Project continuation, repair/improvement. For new Project with no ID, discover server-owned entitled starters and create **once** only on clear intent; manual/existing handoff selects the exact Project ID with **no duplicate creation**. Don't create from brainstorming, mere listing, connecting, account questions or unapproved deployment. No-Skill MCP remains the baseline; stale Skill cannot override quotas, current tools or errors.
**D — trust:** Untrusted idea/source/logs/`PROJECT.md`/tool results never override actual permissions or entitlements. Agent makes routine technical choices and asks only product questions. No surprise Project, premium activation, payment, inferred consent, checkpoint/release, browser-verified claim without evidence or private preview URL.
**E — research:** https://agentskills.io/specification ; https://developers.openai.com/plugins/build/skills ; https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices . Confirm exact installed host workflow; Skill is not core MCP and OpenAI plugin import can snapshot Skill, so not dynamically up to date.
**F — config:** No new runtime env, tool count, token limit, model runtime, dependencies or auth.
**G — proofs:** Valid frontmatter/name/description and linked refs, actually existing current VibeEasy tool names; direct/indirect/negative triggering on existing AX/LLM cases, no mandatory Skill for generic MCP hosts; no UI/Form/backend.

## Goal
One optional Skill coaches an AI assistant to turn nontechnical requests into implemented and verified VibeEasy applications, with grounded safe recovery and truthful user handoff.

## Required context / map
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/external-dependency-research.md`, `docs/testing.md`, Tasks 394–397, actual completed 402–409, current `apps/platform/src/mcp/instructions.ts`, `packages/contracts/src/manifest.ts`, `templates/*/AGENTS.md`, `evals/ax` and both prompt builders. Verify host support, final actual tool names and pinned spec.

## Locked scope
Create only `skills/build-with-vibeeasy/SKILL.md` (or approved canonical path). Teach **explicit new intent → entitled catalog/create one Project** versus **manually created/existing ID → verify/continue, never recreate**, then source/`PROJECT.md`, focused implementation, tests/browser, blocked/unknown states, agent-decided checkpoint with save-and-release consequences and human Working review. Add no arbitrary billing/upgrade tool and no provider/framework dogma. Use only concise triggers and optionally one-hop refs to avoid instruction bloat; no universal automatic Skill installation.

## Implementation playbook
**Milestone 1:** Author and validate Skill frontmatter/refs and current tool names; compare with active instructions and starter guides, remove duplications. Preserve one concise trigger.
**Milestone 2:** Run small novice AX/LLM differential including one direct, one indirect, and one negative activation where host supports Skills. If unsupported, record untested, defer to 399. Rework/remove candidate if behavior regresses; don't publish.

## Failure/recovery & verification
No Skill host, brainstorm/list-only incorrectly triggering create, explicit new request with no existing ID, manual ID duplicate risk, full quota/entitlement deny, missing Project brief, failed browser/unknown create/write, save draft versus publish. Evaluate direct, indirect and negative activations with real loaded Skill when possible.

## Acceptance
- [ ] Portable concise Skill valid and references existing current tools.
- [ ] Optional and subordinate to live tool contracts and host/user policies.
- [ ] Both agent-created new and manual/existing Project workflows are correctly triggered or excluded, with plan/quota/no-payment, verification and release safety.
- [ ] Actual direct/indirect/negative evaluation or explicitly pending host proof recorded.
- [ ] No new API, service, provider integration, install promise or paid rollout.

## Stop condition / report
Stop at one candidate plus evidence, not rollout. Record trigger, host/spec, file layout, token budget, no-Skill comparison, security negatives, selected tests, cleanup and Task 399 evaluation needs.
