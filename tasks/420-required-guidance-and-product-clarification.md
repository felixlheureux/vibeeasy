# Task 420 — Requirements-First Mandatory Guide and Consistent Agent Handoffs

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [417](417-required-agent-guidance-plan.md). **After:** [419](419-required-guidance-agent-admission.md). **Next:** [421](421-required-guidance-hosted-acceptance.md).

## Task-size gate

One outcome: the single guide delivered by Task418 teaches a nontechnical-user, requirements-first workflow, and existing server/tool/native-Skill/dashboard copy accurately reflects Task419 enforcement. One authored content authority plus existing thin consumers, two milestones. No new questionnaire UI, work-brief schema, approval service, model prompt engine, provider integration or user telemetry.

## Engineering-quality gate

**A — path:** canonical Skill/guide asset from Task418 → required MCP loading response + native `skills/build-with-vibeeasy/SKILL.md` package → compact `mcp/instructions.ts` and relevant tool descriptions → current getting-started `project-prompt.ts`/Guide and existing two-method Project entry. Follow whichever exact asset owner Task418 established; do not maintain two full manuals. Runtime tool schemas/errors from Task419 remain authoritative.

**B — reuse:** Completed 395–399 novice rubric, actual concise guide, Project continuation/new-build prompts from 407–409, current `PROJECT.md` and starter-specific `AGENTS.md`/README. Keep framework recipes in starter source. Native Skill may help discovery/host context handling, but offline Skill installation cannot mint the required runtime context.

**C — workflow states:** (1) load current guide before guarded work; (2) clarify material product ambiguity; (3) resolve explicit new versus existing Project; (4) inspect source; (5) implement useful increment; (6) source and interaction verification; (7) truthful Working/saved/Live handoff. New chat/known context loss should reload guidance, but the server cannot detect all host chat changes or compaction. A reload is not permission to replay unknown operations. Preserve branching rather than requiring a rigid seven-step script for every trivial edit.

**D — user/trust:** “Build me an app” requires purpose/users clarification, not a fabricated business. “Sonic feet maker” needs clarification if the core product is ambiguous rather than assuming audio. A detailed bakery site request need not trigger a redundant interview. Ask only unanswered questions materially affecting core functionality, audience, content, important appearance or constraints; choose routine stack/DB implementation details. Explicitly label chosen defaults. Guidance remains subordinate to host policies/user constraints and does not turn source/PROJECT.md into authorization. No forced count of questions or invented `user_confirmed`/brief record.

**E — external evidence:** Parent417 official Agent Skills integration explains native activation/context retention; MCP does not attest cognition. Keep native host package optional while mandatory runtime guide retrieval is universal through ordinary MCP. OpenAI imported Skills can be static snapshots: loader/version check, not assumed package freshness, is the operating contract. Do not claim a host will reload after compaction or install this Skill automatically.

**F — content/config:** Respect existing compact server-instruction budget and first-512-character prioritization, Task418 full-body bound and derived guide version. Keep one canonical guide, no per-provider expanded manual or new UI state/config. Never place work_context in PROJECT.md, URLs or source. Mark package compatibility/version without copying server-issued values into static examples.

**G — proof map:** guide source/version equality → Task418 asset test; registry descriptions → actual load tool and actionable gate errors; new/existing prompt builders → correct one-create/exact-ID expectations without user installing a Skill; novice AX/LLM cases → prompt quality and missing-question response, explicitly scripted versus real inference; existing UI/form routes → unchanged ownership and no new wizard. Frontend copy tests are not model-comprehension evidence.

## Goal / dependency

Even when a user bypasses all dashboard prompts, required guidance directs the assistant to establish the product before implementation. Existing native Skill and dashboard help must not contradict the new server-enforced loading policy.

## Required context / starting map

Read parent417, Task418/419 actual schemas, `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/testing.md`, `docs/debugging.md`, template and completed 398/399 evidence. Inspect canonical guide, `mcp/instructions.ts`, affected descriptions in domain `mcp.ts`, current dashboard `features/getting-started/project-prompt.ts` and Guide, existing Skill validation tests, `evals/ax` and `tests/llm-mcp`. If rendered dashboard copy changes, follow its AGENTS/design system and reuse controls, not a redesign.

## Locked decisions / scope

Change active “guidance optional / no need to load” claims only where they conflict: native package installation remains optional, but loading current operating guidance before guarded actions is required. The native Skill tells the host to obtain runtime guidance/context; server instructions identify the one load tool and are independently discoverable. Actual gate error provides the same next action. No raw third-party instruction URLs required for operation.

Preserve explicit new intent plus included catalog/creation; existing/manual exact Project ID and no duplicates; brainstorm/connect-only creates nothing; paid upgrades remain human-only; missing or failed reads are not emptiness. Preserve implemented 413–416 source-safety/inspect-first semantics, not the old blanket “cold always recovers transparently.” Keep the current human-approved autonomous checkpoint/save+release behavior without inventing another confirmation step, while respecting an explicit no-publication constraint. Only confirmed Live URL may be shared.

## Implementation playbook

### Milestone 1 — one coherent concise operating guide

Refine the existing canonical body: required load/reload rule and context handling; ambiguity-before-substantial-build; concrete positive/negative examples; source and verification workflow with actual current tool names. Preserve trusted boundaries and no-terminal/host-neutral experience. Update native frontmatter trigger so vague development/scoping can load guidance without authorizing Project creation; do not exclude every brainstorming conversation from helpful requirements discovery.

### Milestone 2 — existing consumers and targeted evaluations

Align compact server instructions, indispensable tool descriptions, native Skill metadata and two existing dashboard prompts. No new checkbox, “read Skill” user button or mandatory installation. Reuse the novice rubric for vague app, ambiguous product, sufficiently detailed request, existing fix and brainstorm/no-create. Run configured local inference when available; label static assertions/AX scripts separately and carry real-host observations to 421. Validate exact guide hash/body and no unsupported tool or stale optional-reading wording.

## Failure/recovery / verification

Guide absent/stale → server gate, not self-attestation. Host loses context → instruct reload, no impossible automatic detection claim. Existing user supplied full goals → no repeated questions. Simple bug report → inspect the relevant source, don't force new-project onboarding. Unknown checkpoint/result → inspect, no forced rebuild. No Skill support → ordinary loader works; incompatible host errors are reported honestly.

Focused content/Skill/schema/AX tests, configured LLM case if available, affected frontend tests for copy, `check:architecture`/`docs:check` and fresh `corepack pnpm check`. No new paid inference, user transcripts or cloud resources to manufacture a model pass. Final true hosted behavior belongs to 421.

## Documentation impact / acceptance criteria

Update actual `docs/agent-interface.md`, Skill and current frontend guidance coherently; add a concise supersession note in active docs if needed. Do not reopen or rewrite completed 394–399/407–409 evidence or its old waivers.

- [ ] Canonical guide requires missing product clarification before substantial implementation, without a forced interview when requirements suffice.
- [ ] Native Skill, server/tool descriptions and both existing handoffs agree on mandatory MCP retrieval and optional native installation.
- [ ] No fake proof of comprehension, question-asking or user approval; work context never enters Project source/logs.
- [ ] Existing new/continue/billing/source-safety/verification/checkpoint permissions remain correct; no added workflow engine or dashboard wizard.
- [ ] Focused evaluations distinguish scripted, actual inference and unrun hosted evidence; current guide version/tests and final gate pass with cleanup.

## Stop / completion report

Stop at guide and consumer coherence. Report content before/after, byte/hash/version proof, actual novice replies when observed, untouched UI/Form behavior, tests, host limitations and remaining 421 acceptance. Do not publish/install plugins under this task or declare model compliance from successful retrieval alone.
