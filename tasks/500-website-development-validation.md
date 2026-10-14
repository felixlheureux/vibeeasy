# Task 500 — Make Website validation appropriate for generated Projects

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 499; execute before 472. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

## Task-size gate

One executable outcome across the tightly coupled owners listed below, at most three milestones and one primary failure model. Re-run the TEMPLATE.md sizing gate before coding; target one reviewable agent-sized diff. If current caller inventory makes this several independently mergeable outcomes, split before assignment rather than add milestones or a generic framework.
Preserve completed 450 and subsequent concurrent work. Read the current branch before editing. The parent authorizes replacement of the old workspace ownership invariant; it does not authorize weakening Project isolation, stale-writer protection or exact release publication.

## Goal

Make Website Project checks validate the current application without repeatedly certifying the unchanged starter.

## Why now / dependency

check performs two template build/Miniflare passes plus a final build. Tests hard-code starter copy and prohibit scripts/forms even though Projects are meant to be customized.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), [debugging.md](../docs/debugging.md), and the specific documents in Documentation impact. Follow [external-dependency-research.md](../docs/external-dependency-research.md) for native/provider behavior; do not load unrelated frontend rules for a native-only task.

## Current implementation / starting map

- templates/website/package.json
- templates/website/tests/node/build.test.mjs
- templates/website/AGENTS.md
- templates/website/README.md
- apps/platform/tests/runtime/native/website-template.runtime.test.ts
- tests/cloud/website-template.cloud.test.ts

**Known-good pattern:** Reuse the existing template generation/catalog tooling and native Website acceptance. Keep the shared standalone Node/Corepack/pnpm stack and current deployment build owner.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Engineering-quality preflight

- **Authority/state:** trace public input → service → runtime owner → native/provider effect → evidence. Identify trusted Project/execution/generation and the atomic admission/publication point; no source file or log grants authority.
- **Race/retry:** record duplicate arrival, request loss, process exit versus cancellation, DO restart and physical replacement outcomes relevant to this Goal. Identify what can be safely inspected/repeated and what must not be relaunched.
- **Trust:** separate platform control metadata, customer-controlled argv/files/logs, bounded authorized output and secrets. Retain original useful causes through 450–470's diagnostic owners; cleanup/sink errors cannot replace the primary failure.
- **Configuration:** public IDs/status/cursors/bounds belong to contracts; resource byte/count/retention allocations to QuotaPolicy; wait/lifetime/backoff timing to RuntimeConfig; provider environment/bindings to existing configuration projection. Use no competing literals or new env knobs without a concrete need.
- **Applicable rules → owner → proof:** shared public shapes use packages/contracts/src/workspace.ts and actual service/transport consumers; native execution uses sandbox/native-* with real native proof where lifecycle is material; error fidelity uses existing errors/observability owners with retained-cause and secret-exclusion assertions. If a dashboard consumer changes, use its existing Query keys and shared status schema, with truthful unknown/error UI; do not add a Form or UI framework for fieldless actions.

## Locked decisions / invariants

- Keep a lightweight default local check: typecheck plus genuine application tests. Move baseline-template assertions (example identity, no islands/forms, dual synthetic origins and provider binding baseline) into VibeEasy's template acceptance owners.
- Keep one explicit build command. The deployment pipeline still builds the exact pinned revision; do not build multiple identical trees merely because check/test/build invoke one another.
- Retain meaningful SEO/output/health coverage at the appropriate platform/template tier. This is an authorized ownership change, not deletion of regression coverage or a green result manufactured by skipping tests.
- Existing Projects may legitimately have their own tests. Do not overwrite those suites, assume starter assertions remain correct after editing, or make Chromium a mandatory check dependency.
- Refresh generated bundled Website template/catalog bytes through the existing generator, including lockfiles only if necessary. No unrelated Astro/package upgrade or speculative imageService workaround.

## Implementation decisions still open

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

## Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

## External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Check the pinned Astro adapter/Miniflare behavior and existing template generator; a successful build is not a dev-runtime proof.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

## Engineering proof obligations

Locate the current template generation/check scripts and record their exact names before modifying bundles. Use a count of actual build invocations to prove duplicate removal, not a timing benchmark. Hosted template/runtime health remains in 504/434's appropriate scenario.

## Implementation playbook

### Milestone 1 — Classify and relocate baseline assertions

**Deliverable / implementation:** Create an assertion ledger: existing assertion, whether template-only or application-owned, and exact destination/test case. Consolidate shared built output where semantics allow; preserve both public-origin behaviors in platform acceptance.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 2 — Simplify standalone scripts and guidance

**Deliverable / implementation:** Remove repeated build work and starter identity constraints from generated Project checks. Explain lightweight editing checks, explicit build and optional browser interaction checks.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 3 — Refresh and validate the actual starter

**Deliverable / implementation:** Regenerate immutable Website bundle, create an owned fresh template fixture and verify the documented commands. Confirm adding a legitimate script/form or changing identity is not rejected solely for differing from starter content.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

## Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Actual invalid source/type error | Default check fails with useful output. |
| Legitimate renamed content or added interaction | No obsolete starter-identity/no-script assertion rejects it. |
| Build/Worker health regression | Still detected by the named platform/template acceptance owner. |
| Changed template but stale catalog JSON | Generator/bundle check detects drift; no claim that editing source updated deployed images. |

## Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --dir templates/website check
corepack pnpm --dir templates/website build
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/website-template.runtime.test.ts
```

## Verification discipline

The commands above are focused starting selectors under the current package scripts, not permission to claim an absent/new test exists or passed. Paths explicitly introduced by this task are new owners; verify runner discovery, record actual nonzero cases, and update the selector if extraction changes it. Run focused/affected checks during development, then affected package typechecks, architecture checks when boundaries change, and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; 504 owns hosted execution/recovery acceptance and 490 owns source/release acceptance. No full cloud run after every edit.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

## Acceptance criteria

- [ ] The Goal is implemented through the named authoritative path; each locked decision has a named assertion or explicit acceptance handoff.
- [ ] Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

## Completion report

Record **Implemented; Engineering evidence** (authoritative path, atomic/race/retry model, configuration ownership, applicable rules and proofs, shortcuts rejected); **Research** (exact pinned version, official source and implementation consequence); **Tests** (commands, selectors, discovered cases, candidate and actual result); **Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with exact safe next action). Update 493's case ledger and the queue only after evidence supports completion.

## Documentation impact

- docs/app-standard.md
- docs/testing.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

## Stop condition / non-goals

Stop at Website validation and generated template coherence. Do not optimize the entire repository test suite; 323 still owns it.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

