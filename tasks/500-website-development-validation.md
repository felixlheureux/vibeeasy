# Task 500 — Make Website validation appropriate for generated Projects

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [499](499-resumable-workspace-exec.md)
**Open questions:** none

## Goal

Make Website Project checks validate the current application without repeatedly certifying the unchanged starter.

### Why now / dependency

check performs two template build/Miniflare passes plus a final build. Tests hard-code starter copy and prohibit scripts/forms even though Projects are meant to be customized.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at Website validation and generated template coherence. Do not optimize the entire repository test suite; 323 still owns it.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 499; execute before 472. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- templates/website/package.json
- templates/website/tests/node/build.test.mjs
- templates/website/AGENTS.md
- templates/website/README.md
- apps/platform/tests/runtime/native/website-template.runtime.test.ts
- tests/cloud/website-template.cloud.test.ts

**Known-good pattern:** Reuse the existing template generation/catalog tooling and native Website acceptance. Keep the shared standalone Node/Corepack/pnpm stack and current deployment build owner.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Keep a lightweight default local check: typecheck plus genuine application tests. Move baseline-template assertions (example identity, no islands/forms, dual synthetic origins and provider binding baseline) into VibeEasy's template acceptance owners.
- Keep one explicit build command. The deployment pipeline still builds the exact pinned revision; do not build multiple identical trees merely because check/test/build invoke one another.
- Retain meaningful SEO/output/health coverage at the appropriate platform/template tier. This is an authorized ownership change, not deletion of regression coverage or a green result manufactured by skipping tests.
- Existing Projects may legitimately have their own tests. Do not overwrite those suites, assume starter assertions remain correct after editing, or make Chromium a mandatory check dependency.
- Refresh generated bundled Website template/catalog bytes through the existing generator, including lockfiles only if necessary. No unrelated Astro/package upgrade or speculative imageService workaround.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Check the pinned Astro adapter/Miniflare behavior and existing template generator; a successful build is not a dev-runtime proof.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Locate the current template generation/check scripts and record their exact names before modifying bundles. Use a count of actual build invocations to prove duplicate removal, not a timing benchmark. Hosted template/runtime health remains in 504/434's appropriate scenario.

## Behavior and acceptance

- [ ] AC1: Website checks validate the generated application without rerunning unchanged template certification; meaningful starter assertions move to their platform owner and exact pinned deployment builds remain required. Every locked decision and named milestone remains required.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Actual invalid source/type error | Default check fails with useful output. |
| Legitimate renamed content or added interaction | No obsolete starter-identity/no-script assertion rejects it. |
| Build/Worker health regression | Still detected by the named platform/template acceptance owner. |
| Changed template but stale catalog JSON | Generator/bundle check detects drift; no claim that editing source updated deployed images. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Classify and relocate baseline assertions

**Deliverable / implementation:** Create an assertion ledger: existing assertion, whether template-only or application-owned, and exact destination/test case. Consolidate shared built output where semantics allow; preserve both public-origin behaviors in platform acceptance.

### Milestone 2 — Simplify standalone scripts and guidance

**Deliverable / implementation:** Remove repeated build work and starter identity constraints from generated Project checks. Explain lightweight editing checks, explicit build and optional browser interaction checks.

### Milestone 3 — Refresh and validate the actual starter

**Deliverable / implementation:** Regenerate immutable Website bundle, create an owned fresh template fixture and verify the documented commands. Confirm adding a legitimate script/form or changing identity is not rejected solely for differing from starter content.

## Removal and documentation

### Documentation impact

- docs/app-standard.md
- docs/testing.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --dir templates/website check
corepack pnpm --dir templates/website build
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/website-template.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`500-website-development-validation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.
