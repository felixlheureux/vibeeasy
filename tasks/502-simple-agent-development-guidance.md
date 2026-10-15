# Task 502 — Teach the simplified development workflow without admission receipts

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [485](485-source-save-status-and-agent-contracts.md)
**Open questions:** none

## Goal

Make agent guidance describe the actual simplified workspace workflow without a separate instruction-receipt admission gate.

### Why now / dependency

Queued 417–421 adds caller/version-bound guidance receipts and pre-effect denial. The actual incident cannot be solved by requiring an agent to acknowledge instructions. Existing guides also need the new execution/save meanings.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at correct concise guidance and retirement of the unimplemented gate. Do not introduce a prompt-policy service, new skills framework or mandatory browser verification.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 485 and 499–500; execute after 485, before 486. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/mcp/instructions.ts
- skills/build-with-vibeeasy/SKILL.md
- docs/agent-interface.md
- templates/website/AGENTS.md
- templates/website/README.md
- apps/platform/src/mcp/model-text.ts

**Known-good pattern:** Reuse the current MCP server instructions, build-with-vibeeasy guide and tool-specific examples; one canonical guide, linked from discovery, not copied into every result.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Replace the unimplemented guidance receipt/context gate with concise guidance only. The 493 planning cutover removes obsolete dedicated 417–421 task proposals and repairs links. Verify no receipt/enforcement implementation or dormant verifier appeared concurrently; remove it if present. Their useful requirements-first/resume/support instructions move here.
- Teach existing-project selection, source inspection, exact edits, normal cold source preparation, optional ensure/dev startup, execution ID inspection/cancellation, autosave coverage and checkpoint-to-release status.
- Teach use of the image-owned Playwright installation and matched browser path. Do not install another Playwright/browser copy for ordinary checks; explain opt-in checks without requiring browser success for saving.
- Keep 512's preview-free handoff: humans review only a confirmed current Live release; no dashboard iframe, Start preview instruction or external dev URL. Optional local verification does not publish. Update it for 485/499 without reviving removed fields.
- Broken tests/browser/dev server do not imply source rollback or save failure. Agents report what was implemented, which checks ran, source durability and confirmed release separately.
- Do not require a valid guide token, transcript, user-confirmed Boolean, guide-fetch retry or extra user confirmation before already authorized operations. Preserve auth, Project ownership, scopes, entitlements and destructive-action policy.
- Refresh tool discovery/versioned client examples so stale browser.open is not taught. Keep ChatGPT/Claude official support; no hosted compatibility claim without actual evidence.

### Teach bounded follow-up inspection

Use the canonical values/results from 499 and the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets), never copied numeric instructions that drift from config. Guidance says: submit once; retain execution ID; inspect using optional bounded wait and output cursor; obey returned retry-after guidance when unchanged; stop after terminal evidence. Busy means inspect the named existing execution rather than repeatedly submit another command. A request timeout/lost response does not cancel or relaunch work. Distinguish waiting budget, command lifetime, save progress and Live publication. Update existing AX/wire/content-only examples to catch rapid polling and replay advice, without adding a receipt gate, provider-specific workflow or a new prompt framework. [529](529-workspace-request-budget-acceptance.md) links these exact cases.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Use the existing instruction/discovery owners and one realistic resumed-conversation example. This proves delivery/contract behavior, not that a model always follows instructions; 504 records actual host evidence or its precise limitation.

## Behavior and acceptance

- [ ] AC1: Discovered guidance teaches source-first development, resumable commands, truthful autosave/checkpoint/Live states and optional native browser checks without an instruction-receipt gate or restored preview tools. Every locked decision and named milestone remains required.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

- [ ] AC8: Structured and content-only guidance teaches one submission and bounded cursor inspection using canonical retry evidence, with no busy-loop, automatic replay or stale hard-coded limits.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Running, unchanged, busy, lost start response and terminal failure examples | Structured and content-only guidance teaches one submission and bounded cursor inspection using canonical retry evidence, with no busy-loop, automatic replay or stale hard-coded limits. | 502 existing AX/REST/MCP guidance cases; 529 traces the same workflow |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Fresh conversation or stale discovery | Rediscover exact Project/tool contracts, inspect source and saved state; no new Project or browser-session workaround. |
| Command still running or unknown | Inspect same execution; no duplicate start or false passed-test claim. |
| Browser unavailable | Report unverified behavior; preserve save/deploy autonomy for authorized stable work. |
| Missing guidance receipt | Normal authorized operations remain usable because no such gate exists. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Rewrite the canonical workflow guidance

**Deliverable / implementation:** Map each instruction to an implemented contract after 485/499. Keep resumption and unknown-outcome handling concrete; remove outdated save/DB/preview prerequisites.

### Milestone 2 — Align examples and retire the receipt proposal

**Deliverable / implementation:** Update tool/model-text examples, relevant template guidance and links. Delete the superseded dedicated planning files and link their useful guidance to this task/current guide.

### Milestone 3 — Verify useful instructions reach agents

**Deliverable / implementation:** Run existing discovery and instruction union tests through modern/legacy/content-only supported surfaces. Assert actual content and result semantics without brittle full-prompt snapshots.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- docs/agent-interface.md
- docs/README.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/mcp/tools.test.ts src/mcp/model-text.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/mcp-instructions.integration.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`502-simple-agent-development-guidance`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.
