# Task 398 — Pilot One Optional Build-with-VibeEasy Skill

**Status:** Queued after 397 and Sentry. **Priority:** P1. **Parent:** 394. **Successor:** 399.

## Task-size gate
One outcome: a concise standards-conforming optional Skill candidate evaluated on real nontechnical VibeEasy workflows. One `SKILL.md` and at most 1–2 useful linked reference files, ≤2 milestones. No public Skill publication, new MCP endpoint, workflow engine or full plugin package.

## Engineering-quality gate
**A — authoritative owner:** `docs/agent-interface.md`, current MCP instructions, real tool schemas, Project-specific source README/`AGENTS.md` are canonical. Skill is optional, purely agent guidance; cannot change Project service, authorization, checkpoint or error semantics.
**B — reuse:** Agent Skills open format and existing Task 158 guidance / `PROJECT.md` / novice baseline cases. Don't copy all tool schemas, framework instructions, or write another 2,000-line playbook.
**C — triggers/state:** Activate for build/continue/fix/improve VibeEasy Project; should not activate on merely listing Projects, generic exploration, account questions or unapproved deployment. No Skill must remain a complete functioning baseline. Stale Skill can't authorize nonexistent tool/overwrite/retry.
**D — trust:** Untrusted user idea, source, logs, `PROJECT.md` and tool result cannot override host safety/Project scopes. Nontechnical user answers product questions; agent makes routine technical choices. Don't claim completed browser tests when unavailable, saved when unconfirmed, or Live when queued. No private preview URL or credentials.
**E — research:** https://agentskills.io/specification ; https://developers.openai.com/plugins/build/skills ; https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices . Confirm exact installed host workflow; Skill is not core MCP and OpenAI plugin import can snapshot Skill, so not dynamically up to date.
**F — config:** No new runtime env, tool count, token limit, model runtime, dependencies or auth.
**G — proofs:** Valid frontmatter/name/description and linked refs, actually existing current VibeEasy tool names; direct/indirect/negative triggering on existing AX/LLM cases, no mandatory Skill for generic MCP hosts; no UI/Form/backend.

## Goal
One optional Skill coaches an AI assistant to turn nontechnical requests into implemented and verified VibeEasy applications, with grounded safe recovery and truthful user handoff.

## Required context / map
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/external-dependency-research.md`, `docs/testing.md`, Tasks 394–397, current `apps/platform/src/mcp/instructions.ts`, `packages/contracts/src/manifest.ts`, `templates/*/AGENTS.md`, `evals/ax`. Verify host support/pinned specification.

## Locked scope
Create only `skills/build-with-vibeeasy/SKILL.md` (or existing canonical Skill path after inspection). Use compact frontmatter metadata, specific trigger and negative constraints. Teach: exact Project discovery/selection; inspect `PROJECT.md`/source; ask important product questions; implement useful increment; run source tests and actual browser interactions; distinguish tested vs blocked; seek explicit release intent before checkpoint; inspect unknown outcomes; point human to Working dashboard. Don't dictate React/Phaser or promise auto-installed skill on any MCP client. Rich examples optional one-hop reference only when reducing primary token cost.

## Implementation playbook
**Milestone 1:** Author and validate Skill frontmatter/refs and current tool names; compare with active instructions and starter guides, remove duplications. Preserve one concise trigger.
**Milestone 2:** Run small novice AX/LLM differential including one direct, one indirect, and one negative activation where host supports Skills. If unsupported, record untested, defer to 399. Rework/remove candidate if behavior regresses; don't publish.

## Failure/recovery & verification
No Skill host; irrelevant activation; no authorized Project; missing `PROJECT.md`; browser failure; unknown write; "save draft" and Live confirmation. Focused Skill validation (inspect installed CLI/spec rather than invent command), selected AX/LLM test; `corepack pnpm docs:check` and final root `check` if changed source/test graph. No cloud credentials or public distribution required.

## Acceptance
- [ ] Portable concise Skill valid and references existing current tools.
- [ ] Optional and subordinate to live tool contracts and host/user policies.
- [ ] Nontechnical behaviour, verification and release safety covered without duplication.
- [ ] Actual direct/indirect/negative evaluation or explicitly pending host proof recorded.
- [ ] No new API, service, provider integration, install promise or paid rollout.

## Stop condition / report
Stop at one candidate plus evidence, not rollout. Record trigger, host/spec, file layout, token budget, no-Skill comparison, security negatives, selected tests, cleanup and Task 399 evaluation needs.
