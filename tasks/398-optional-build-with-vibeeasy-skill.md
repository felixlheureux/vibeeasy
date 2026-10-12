# Task 398 — Pilot One Optional Build-with-VibeEasy Skill

**Status:** Candidate complete 2026-10-11; actual host activation/differential proof explicitly pending Task 399. **Priority:** P1. **Parent:** 394. **Successor:** 399.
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
- [x] Portable concise Skill valid and references existing current tools.
- [x] Optional and subordinate to live tool contracts and host/user policies.
- [x] Both agent-created new and manual/existing Project workflows are specified in triggers/exclusions, with plan/quota/no-payment, verification and release safety; actual activation remains pending.
- [x] Actual direct/indirect/negative evaluation or explicitly pending host proof recorded.
- [x] No new API, service, provider integration, install promise or paid rollout.

## Stop condition / report
Stop at one candidate plus evidence, not rollout. Record trigger, host/spec, file layout, token budget, no-Skill comparison, security negatives, selected tests, cleanup and Task 399 evaluation needs.

## Execution record — 2026-10-11

- Base revision `9c40bfbe4e9bc31d21c0ea8d3f24ed0b9ef1f12b`; initial worktree
  clean with `core.fsmonitor=false`. Actual 402–409 completion/development evidence
  and 395–397 baseline/guidance/handoff reviewed. No creation, authorization,
  source, checkpoint, release, UI or runtime behavior changes in this task.
- Authoritative path remains live MCP discovery → application services; PostgreSQL
  owns identity/entitlement/quota/source/release truth. Skill is optional coaching,
  not another service or authorization path. Existing leases, natural-intent replay,
  exact edits, inspect-first unknown outcomes and bounded observations stay unchanged.
- File layout: only `skills/build-with-vibeeasy/SKILL.md`, no auxiliary files,
  dependencies, tool permission declaration, MCP endpoint or plugin package.
  Candidate is 4,571 UTF-8 bytes / 618 whitespace words / approximately 1,143
  tokens using characters/4 (estimate, not measured model usage or a runtime limit).
  All 17 referenced tool names exist in the current canonical manifest.
- Research: current [Agent Skills specification](https://agentskills.io/specification),
  [OpenAI skill workflow/import guidance](https://developers.openai.com/plugins/build/skills),
  [Codex/Work Skill guidance](https://learn.chatgpt.com/docs/build-skills) and
  [Claude authoring/evaluation guidance](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)
  checked. Format is SKILL.md YAML name/description plus Markdown, matching directory
  name, concise progressive disclosure. OpenAI MCP imports are submission-time
  snapshots, not runtime synchronization. No experimental Skill protocol added.
- Host support: this session exposes a supplied skill catalog, but this repository
  candidate is not in that catalog. It was read/authored as an artifact, not activated
  by a novice request. Existing AX is scripted; local LLM harness has only
  focused/no-instructions/discovery modes, no Skill activation path, and no configured
  `VIBEEASY_LLM_MODEL_PATH`. No Skill installed, model downloaded, host UI controlled
  or inference spend initiated. Direct/indirect/negative **real loaded-Skill**
  evaluation and matched model differential are **pending**, never counted as passed.
- Static trigger review / Task399 cases: direct “Build a new bakery app with
  VibeEasy” → new-build branch; indirect “In my VibeEasy Project <ID>, let customers
  see salon services” → exact-ID continuation; repair “Fix scores in my VibeEasy
  phone game” → preserve/read/edit/test; negative “I connected VibeEasy; what could
  I build?” / list / account / billing / unrelated local build → no activation or
  mutation. Also test missing/ambiguous/unauthorized ID, stale brief, lost create,
  quota/excluded/unknown rights, failed browser, unknown exec/checkpoint and explicit
  no-publication versus normal autonomous save-and-release. These are authored
  expectations, **not observed model decisions**.
- Validation: bundled Python quick validator failed before reading candidate because
  host PyYAML is absent. Independent Ruby standard-library YAML parsing passed
  name/directory/character/length/required-field/description/scaffold checks; no
  dependency installed. Manifest tool-name parity passed. Candidate has no linked
  reference files to resolve. Docs and architecture checks passed.
- No-Skill regression: AX **18/18** scenarios, **33** tools, **71** calls,
  **51,035** bytes, three conflicts recovered, zero unsafe retries; root AX **25/25**.
  Same metrics as Task395; unchanged scripted baseline, not improved conversation
  quality or a with-Skill comparison. Retained security negatives include denial,
  browser failure after committed work and unknown outcome inspection. Real service
  enforcement remains prior 406/409 evidence at its recorded effective inputs.
- Docs impact: agent-interface.md documents repository-only optional candidate and
  authority/evidence boundaries; docs/task queue indices reconciled. No testing
  tier/configuration/command, runtime constant or application convention changed.

### Final gate and deployment preflight

Question: can the latest repository candidate, including prior 396/397 guidance
and dashboard copy, safely roll out through the normal development launcher?
New evidence: valid candidate, tool parity, unchanged AX 18/18 and 25/25, docs
and architecture passed. The Skill alone needs static checks; the human separately
requested deployment of latest changes, so fresh complete deterministic validation
precedes that rollout. Cheaper selected checks cannot certify all build/runtime
owners or deployed source maps/bindings. Target `corepack pnpm check` on the normal
uncached local graph, then `corepack pnpm deploy:development` (Auth, Platform,
Dispatch, Preview, dashboard) with canonical dev_ops projection and source maps,
then existing read-only cloud preflight. No production, schema/reset, human Project
mutation, Skill installation/publication or hosted novice journey. Existing fixture
teardown owns local resources; launcher cleans map staging. Inspect an uncertain
deployment before retrying. Record version IDs and remove exact private task logs.

### Completion and requested development deployment

- Fresh `corepack pnpm check`: **32/32 tasks passed, zero cached, 6m28.186s**.
  Dashboard **386/386**, Platform PostgreSQL **505/505**, unit **612/612**,
  Worker **71/71** and CLI **8/8**, with all retained owners/build/type/static
  checks passing. No runtime/test change, timeout increase or coverage reduction.
- Human-requested latest development rollout completed with the existing full
  launcher, pinned Wrangler **4.147.0**, dev_ops and exact injected/uploaded
  source maps. This publishes prior 396 MCP guidance and 397 dashboard copy,
  **not** the Skill candidate. No production deployment or Skill distribution.
  Source release `9c40bfbe4e9bc31d21c0ea8d3f24ed0b9ef1f12b`; this task's
  uncommitted artifact/docs diff contains no deployed runtime changes.
- Confirmed deployment versions: Auth `a4d74698-8947-4e77-844f-9e8341875b40`,
  Platform `13414ac2-42c0-4f00-a455-171888bc58fb`,
  Dispatch `335850f0-17a0-40ae-9828-cdd4b922acae`,
  Preview `6dd69bb2-dfef-4fc3-8269-d9d9f09af545`,
  dashboard `71e654ae-6cfa-4835-8229-9b1bef0d486b`.
- Existing read-only `corepack pnpm cloud:preflight` passed: Auth/Platform both
  report matching release above, environment and contract version **1**.
  Dashboard public entry returned **200**. Initial asset probe stopped locally
  before asset requests: assumed two route files, observed four. Inspecting emitted
  names confirmed split chunks for each route, not a serving failure. Corrected
  probe checked **all four** Guide/new-Project JavaScript chunks: HTTP **200**
  and independent SHA-256 equality with the published local build. No deployment
  repeated or product correction made. These checks prove readiness/publication,
  not authenticated UI interactions, model outcomes or loaded-Skill behavior.
- Task399 receives the same nine-request rubric, authored direct/indirect/negative
  cases and explicit pending matched no-Skill/loaded-Skill outcomes, usefulness,
  technical questions, report honesty and actual host/mobile proof. No evidence
  yet justifies Skill publication; launch packaging remains separately scoped.
- Debug residues: removed exact private check/deploy/postflight logs after this
  bounded record. Inline asset probe created no files or resources. Existing
  deterministic fixture teardown and deployment map-staging disposal completed;
  inspected tracked/untracked diff contains only intentional Skill/docs/task work.
  Normal ignored build/cache/Wrangler artifacts and accepted development versions
  are intentionally retained as normal workflow outputs. No owned unresolved
  resource, temporary runner, bypass, debug override or credential artifact.
  Post-cleanup root AX regression **25/25**, docs checks and diff checks passed.
