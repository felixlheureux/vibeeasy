# Task 420 — Requirements-First Mandatory Guide and Reliable Conversation Resume

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [417](417-required-agent-guidance-plan.md). **After:** [419](419-required-guidance-agent-admission.md). **Next:** [421](421-required-guidance-hosted-acceptance.md).

## Task-size gate

One outcome: the single guide delivered by Task418 teaches a requirements-first workflow that remains reliable when a conversation resumes, and existing server/tool/native-Skill/dashboard copy accurately reflects Task419 enforcement. One authored content authority plus existing thin consumers, two milestones. No new questionnaire UI, work-brief schema, approval service, model prompt engine, provider integration or user telemetry.

## Engineering-quality gate

**A — path:** canonical Skill/guide asset from Task418 → required MCP loading response + native `skills/build-with-vibeeasy/SKILL.md` package → compact `mcp/instructions.ts` and relevant tool descriptions → current getting-started `project-prompt.ts`/Guide and existing two-method Project entry. Follow whichever exact asset owner Task418 established; do not maintain two full manuals. Runtime tool schemas/errors from Task419 remain authoritative.

**B — reuse:** Completed 395–399 novice rubric, actual concise guide, Project continuation/new-build prompts from 407–409, current `PROJECT.md` and starter-specific `AGENTS.md`/README. Keep framework recipes in starter source. Native Skill may help discovery/host context handling, but offline Skill installation cannot mint the required runtime context.

**C — workflow states:** (1) load current guide before guarded work; (2) clarify material product ambiguity; (3) resolve explicit new versus existing Project; (4) inspect source; (5) implement useful increment; (6) source and interaction verification; (7) truthful Working/saved/Live handoff. A new chat, return after an interruption or stale/missing working context must trigger guidance reload and state revalidation in the guide; the server cannot detect all host chat changes, elapsed absences or compaction. A reload is not permission to replay unknown operations. Preserve branching rather than requiring a rigid seven-step script for every trivial edit.

**D — user/trust:** “Build me an app” requires purpose/users clarification, not a fabricated business. “Sonic feet maker” needs clarification if the core product is ambiguous rather than assuming audio. A detailed bakery site request need not trigger a redundant interview. Ask only unanswered questions materially affecting core functionality, audience, content, important appearance or constraints; choose routine stack/DB implementation details. Explicitly label chosen defaults. Guidance remains subordinate to host policies/user constraints and does not turn source/PROJECT.md into authorization. No forced count of questions or invented `user_confirmed`/brief record.

**E — external evidence:** Parent417 official Agent Skills integration explains native activation/context retention; MCP does not attest cognition. Keep native host package optional while mandatory runtime guide retrieval is universal through ordinary MCP. OpenAI imported Skills can be static snapshots: loader/version check, not assumed package freshness, is the operating contract. Do not claim a host will reload after compaction or install this Skill automatically.

**F — content/config:** Respect existing compact server-instruction budget and first-512-character prioritization, Task418 full-body bound and derived guide version. Keep one canonical guide, no per-provider expanded manual or new UI state/config. Never place work_context in PROJECT.md, URLs or source. Mark package compatibility/version without copying server-issued values into static examples.

**G — proof map:** guide source/version equality → Task418 asset test; registry descriptions → actual load tool and actionable gate errors; new/existing prompt builders → correct one-create/exact-ID expectations without user installing a Skill; novice AX/LLM cases → prompt quality and missing-question response, explicitly scripted versus real inference; existing UI/form routes → unchanged ownership and no new wizard. Frontend copy tests are not model-comprehension evidence.

## Goal / dependency

Even when a user bypasses dashboard prompts or resumes an older conversation, the assistant uses current guidance and Project state without making the user diagnose startup or remember tool ordering. Existing native Skill and dashboard help must not contradict the new server-enforced loading policy.

## Required context / starting map

Read parent417, Task418/419 actual schemas, `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/testing.md`, `docs/debugging.md`, template and completed 398/399 evidence. Inspect canonical guide, `mcp/instructions.ts`, affected descriptions in domain `mcp.ts`, current dashboard `features/getting-started/project-prompt.ts` and Guide, existing Skill validation tests, `evals/ax/scenarios/project-brief-continuity.ts` and `tests/llm-mcp`. Also trace `apps/platform/src/ide/{mcp,admitted-operations}.ts`, `mcp/{server,registry,runner}.ts`, `packages/contracts/src/{workspace,errors}.ts` and the source-continuity rules in `docs/agent-interface.md`. If rendered dashboard copy changes, follow its AGENTS/design system and reuse controls, not a redesign.

## Locked decisions / scope

Change active “guidance optional / no need to load” claims only where they conflict: native package installation remains optional, but loading current operating guidance before guarded actions is required. The native Skill tells the host to obtain runtime guidance/context; server instructions identify the one load tool and are independently discoverable. Actual gate error provides the same next action. No raw third-party instruction URLs required for operation.

Preserve explicit new intent plus included catalog/creation; existing/manual exact Project ID and no duplicates; brainstorm/connect-only creates nothing; paid upgrades remain human-only; missing or failed reads are not emptiness. Preserve implemented 413–416 source-safety/inspect-first semantics, not the old blanket “cold always recovers transparently.” Keep the current human-approved autonomous checkpoint/save+release behavior without inventing another confirmation step, while respecting an explicit no-publication constraint. Only confirmed Live URL may be shared.

## Resume and operation-outcome playbook — required guide content

**Evidence checked 2026-10-12:** at main `eb7734b1aa7c8a29af0c50de0358dc7aba3a568e`, `workspace.ensure` awaits `ide.ensure` and returns readiness or a canonical error. Its public schema has no background job handle. Source tools already prepare cold source; at that historical baseline `browser.open` prepared preview internally. The later428–434 redesign retires those tools; current guide examples must use its implemented native execution/image contracts. Current instructions mention fresh chats but not a complete resumed-conversation recovery procedure. The supplied follow-up payloads report ensure returning `workspace.outcome_unknown` after about 7.2 seconds, no running/completion handle, then roughly 90 seconds of cold/not-running observations and recurring continuity errors. They do not support blaming the agent for failing to wait, prove source loss, or reveal the private cause. The absence of an initial ensure is not itself a workflow defect because reads prepare source. Do not reproduce against that customer Project or retain its transcript as a fixture.

Teach one compact decision path, not a second manual:

1. **Resume deliberately.** Reload the current guide after an interruption/context loss even in the same conversation; use the current loader/context established by 418. Preserve the user's existing goals, constraints and newly supplied reference material. Do not restart requirements gathering when answers are already present. A valid old receipt does not prove the guide is still in the model's context; do not invent an account-wide read flag, inactivity TTL or server detection of conversation resumes.
2. **Re-establish the exact Project and unfinished work.** Use its explicit public ID and current authorized discovery/status. Reconcile any known in-flight tool invocation or returned release/operation reference through the real supported tool/host mechanism before new dependent work. Do not invent `tasks.get`, `operations.inspect` or an ensure job ID. A current Live release does not prove Working source is accessible or contains the requested changes.
3. **Refresh source context when safely accessible.** Read the Project brief, relevant source conventions and affected files again; reconcile them with the user's current request. Prefer `workspace.list`/`workspace.read` for file inspection they support; an arbitrary `workspace.exec` is not a passive platform operation merely because the intended shell command only reads files. A failed/partial read is not an empty Project or permission to reconstruct from conversation memory. Preserve user work and source fences.
4. **Choose preparation by need.** Source inspection/editing already prepares cold source. Call `workspace.ensure` for development-runtime startup when needed or explicitly requested; await that invocation. For browser verification follow the implemented428–434 native Playwright workflow through `workspace.exec` and `workspace.read_image`; ensure the managed dev process is ready only when needed. External dashboard-preview availability is not a prerequisite for local tests. Never prescribe ensure before every source read or verification command, use repeated ensure as universal repair, or parallelize dependent preparation/mutation calls. Do not call the retired browser tools or equate a screenshot with tested interactions.

| Actual observation | Required assistant behavior |
| --- | --- |
| The host says the same tool invocation is still running or returns a real continuation handle | Keep awaiting/resuming that invocation using the host's documented mechanism. Give a short progress update; do not start another ensure, perform dependent edits or claim final failure merely because startup takes time. |
| Ensure returns readiness successfully | Read workspace/process/preview fields separately, then continue the requested work; success does not prove application interactions or a release. |
| Ensure returns `workspace.outcome_unknown`, or a response is lost | Inspect current non-waking `workspace.status` and relevant existing process/log or returned operation evidence. This is uncertain completion, not an implicit background-job receipt or proof of failure. A cold observation is not an operation-status record, and an empty process list cannot prove a prior command never ran. Do not automatically replay; use actual evidence and per-error retry guidance. Further observation must be bounded and justified by a real pending/progress signal, not an invented sleep/poll loop. |
| `workspace.source_continuity_unknown` or `workspace.recovery_required` | Stop source preparation/mutation, checkpoint/release and automatic ensure retries. Preserve available evidence and exact Project/error ID for operator recovery inspection. Safe public status/deployment inspection may continue, but it cannot certify private source lineage or clear the fence. No reset, replacement Project, older-tree save or claim that waiting resolves the block. |
| A read fails, or a prior result is unavailable | Report the actual unknown/blocker, retain confirmed facts and use supported recovery. Do not claim files are missing, saved work is lost, or a new implementation was applied. |

**Error-envelope reading:** inspect both the tool's error indicator and its returned canonical VibeEasy error body, including JSON text content for legacy/content-only clients. In the supplied host response, generic `structuredContent.error_code: INVALID_ARGUMENT` accompanies a specific VibeEasy `code`/`retry`/`next_action` in text. Follow the validated canonical error semantics; do not ask the user to fix valid arguments or replay a mutation solely because of that wrapper. Current `mcpToolError` emits the canonical body in text with `isError`; the repository source reviewed here does not establish which host/adapter added the generic wrapper. Preserve public error IDs for operator correlation; raw provider internals remain private.

Keep the user informed in plain language: distinguish **still waiting on this call**, **completion uncertain**, and **blocked pending operator recovery**. On a block, state the last confirmed work/save/release, what was not changed and the concrete authorized next step. Human intervention is for a genuine permission/recovery boundary, not routine startup supervision.

This is guide and existing-description work only. Expected owners remain the canonical guide plus compact instructions/affected IDE execution/image descriptions and their current content/AX consumers. Do not add a job API, polling service, timeout increase or source-recovery implementation. If current APIs cannot supply a required recovery observation, name that missing capability as a separate scoped follow-up; do not tell the agent to call an imaginary tool.

## Implementation playbook

### Milestone 1 — one coherent concise operating guide

Refine the existing canonical body: required load/reload rule and context handling; ambiguity-before-substantial-build; concrete positive/negative examples; source and verification workflow with actual current tool names; the resume/outcome decision path above. Preserve trusted boundaries and no-terminal/host-neutral experience. Update native frontmatter trigger so vague development/scoping can load guidance without authorizing Project creation; do not exclude every brainstorming conversation from helpful requirements discovery.

### Milestone 2 — existing consumers and targeted evaluations

Align compact server instructions, indispensable tool descriptions, native Skill metadata and two existing dashboard prompts. No new checkbox, “read Skill” user button or mandatory installation. Reuse the novice rubric for vague app, ambiguous product, sufficiently detailed request, existing fix and brainstorm/no-create. Add a synthetic interrupted existing-Project continuation with delayed completion versus returned unknown/fenced outcomes; assess tool ordering and truthful handoff, not keyword presence alone. Run configured local inference when available; label static assertions/AX scripts separately and carry real-host observations to 421. Validate exact guide hash/body and no unsupported tool or stale optional-reading wording.

## Failure/recovery / verification

Guide absent/stale → server gate, not self-attestation. Host loses context → instruct reload, no impossible automatic detection claim. Existing user supplied full goals → no repeated questions. Simple bug report → inspect the relevant source, don't force new-project onboarding. Unknown checkpoint/result → inspect, no forced rebuild. Pending invocation → await that same invocation; returned unknown error → inspect-first; source-continuity fence → safe operator handoff without retry/reset. Merely being cold is neither proof of source loss nor an asynchronous operation record. No Skill support → ordinary loader works; incompatible host errors are reported honestly.

Focused content/Skill/schema/AX tests, configured LLM case if available, affected frontend tests for copy, `check:architecture`/`docs:check` and fresh `corepack pnpm check`. No new paid inference, user transcripts or cloud resources to manufacture a model pass. Final true hosted behavior belongs to 421.

## Documentation impact / acceptance criteria

Update actual `docs/agent-interface.md`, Skill and current frontend guidance coherently; add a concise supersession note in active docs if needed. Do not reopen or rewrite completed 394–399/407–409 evidence or its old waivers.

- [ ] Canonical guide requires missing product clarification before substantial implementation, without a forced interview when requirements suffice.
- [ ] Native Skill, server/tool descriptions and both existing handoffs agree on mandatory MCP retrieval and optional native installation.
- [ ] No fake proof of comprehension, question-asking or user approval; work context never enters Project source/logs.
- [ ] Existing new/continue/billing/source-safety/verification/checkpoint permissions remain correct; no added workflow engine or dashboard wizard.
- [ ] Resuming the same conversation reloads guidance, revalidates the exact Project/brief/source and unfinished work, preserves supplied goals and does not duplicate creation or overwrite from stale memory.
- [ ] Pending calls, returned unknown outcomes and recovery fences lead to distinct correct actions; no duplicate ensure, imaginary polling tool, destructive repair or user-required routine tool coaching.
- [ ] Focused evaluations distinguish scripted, actual inference and unrun hosted evidence; current guide version/tests and final gate pass with cleanup.

## Stop / completion report

Stop at guide and consumer coherence. Report content before/after, byte/hash/version proof, actual novice replies when observed, untouched UI/Form behavior, tests, host limitations and remaining 421 acceptance. Do not publish/install plugins under this task or declare model compliance from successful retrieval alone.

## Task432 inventory alignment

The current29-tool MCP catalog has no browser.open/inspect/interact/screenshot/close.
Native verification uses existing workspace.exec (DEVELOPMENT_WRITE/open-world/
inspect-first) and non-waking workspace.read_image; ensure currently starts the
managed runtime when needed. Task437 owns explicit startup separation before this
queue. Audit guarded/exempt dispositions against that actual final inventory;
there is no remote close/session exemption or browser fallback. Canonical example
and image invocation live in current exec discovery and the Skill guidance.
