# Task 512 — Retire preview fixtures and reconcile the supported workflow

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 511. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Remove preview-only verification and instructions without losing proof of retained product behavior.

## Why now / dependency

Cloud golden, recovery and lifecycle fixtures use DashboardPreview/PreviewBrowser alongside real source/auth/release assertions. Deleting whole tests or keeping a hidden proxy just to run them would both violate the request. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/testing.md; docs/agent-interface.md; docs/local-development.md; docs/debugging.md; docs/README.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- tests/cloud/{browser,dashboard-preview,fixtures}.ts and actual consumers — remove test-runner access to hosted development apps.
- tests/cloud/{control-panel-preview,preview-hmr,preview-private-boundary}.cloud.test.ts; tests/local/working-app-{embedding,hmr}.ts — classify exclusive versus mixed assertions.
- tests/cloud/native-app-auth.ts, container-verification and browser-loop journeys — retained in-container verification owners.
- apps/platform/src/mcp/{instructions,model-text}.ts; skills/build-with-vibeeasy/SKILL.md; template AGENTS/README; dashboard handoff prompts.
- AGENTS.md and active docs/feature-only historical task instructions — reconcile implemented preview removal, with 434's retained evidence preserved.

**Known-good pattern:** Reuse finite workspace.exec Playwright and workspace.read_image for application verification; use existing production.inspect/release journeys for human review. Reuse current fixture receipts and assertion ledgers.

## Engineering-quality gate and proof obligations

- Assertion ownership → old file/title/assertion to retained native/source/auth/release owner or explicit feature removal → no unexplained skipped tests.
- Harness lifetime → runner browser versus container Chromium → no browser-process sharing across those boundaries.
- Source safety → unchanged recovery/reset counts and real durable-source/DB assertions → no customer fixture resets or silent loss.
- Instructions → actual tool discovery and copied dashboard/Skill prompt → no fake preview URL or mandatory browser success before save.
- Docs → implemented code owners → delete obsolete dedicated feature instructions, repair links, keep unrelated failure/cleanup evidence truthful.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete hosted-preview helper/fixture code and tests whose sole product contract is removed. Move retained rendering/interaction/local HMR/auth/source/recovery assertions to existing native browser or Live owners with exact case mapping.
- Local agent verification stays on demand; no mandatory Chromium run for every edit/save. Platform acceptance may verify it. Keep image tooling and native App auth; do not reinstall a second browser.
- Preserve cold/replacement repetitions, independent identities and genuine source/DB/release coverage for retained features. Their later deliberate redesign under 471/493 is separate. No .skip, empty selector pass, reduced default suite or test retry.
- Human review instructions say confirmed Live release. Source saved, local check passed, release queued and Live are separate facts; autosave is not advertised before 471 implements it.
- Delete dedicated obsolete preview docs/plans/history when their owning implementation is fully removed, including superseded 435/436–440 feature-only instructions and old private/full-size viewer guidance. Preserve mixed unresolved evidence/owned cleanup from 428/434 and historical records that still support retained obligations; move only concise necessary facts to the current owner, never create a legacy feature archive.
- Update objective architecture/config/docs checkers for the new supported model; do not merely exempt preview paths or preserve empty packages to satisfy old checks.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

One migration of preview-dependent verification/guidance to retained product owners. No new test framework, performance optimization or product browser API. 340 is canceled by this plan; 339 later inventories the actual post-removal suite.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Verify pinned Playwright navigation/assertions and MCP image result support only for changed fixtures. Local app readiness is rendered evidence, not networkidle or screenshot-only success. Check supported command selectors rather than inventing runners.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Reconcile and migrate mixed fixture coverage

**Deliverable / implementation:** Create the old assertion→retained owner/removal ledger. Migrate mixed golden/source/DB/lifecycle checks using existing container exec/image/auth helpers; delete empty preview fixtures and local embedding harnesses. Keep runner versus native browser ownership explicit.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run focused harness and meaningful native tests; compare discovered assertions/variants/repetitions against the ledger, not raw file counts. Fix a red boundary before the next milestone.

### Milestone 2 — Remove obsolete guidance and certify the supported workflow

**Deliverable / implementation:** Update MCP/server/Skill/template/dashboard instructions and active docs to local checks plus confirmed Live review. Remove obsolete preview-only task/docs with repaired links; keep 434 host deferrals and unresolved cleanup facts. Audit exports/scripts/dependencies and objective architecture rules.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run discovery/instruction checks, docs/architecture checks and fresh full deterministic validation; confirm no public workflow still directs users to Start preview or exposes a dev URL. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Mixed test includes source/auth recovery proof | Move that proof to real retained boundary before deleting helper. |
| Native browser cannot verify an app | Report failed/unverified; do not fabricate success or block durable source saving. |
| No successful Live release | Guidance says not deployed; no fake URL or automatic publication. |
| Obsolete document contains unresolved owned-resource evidence | Preserve necessary facts at the current cleanup owner before deleting feature instructions. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/fixtures.test.ts tests/cloud/preflight.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm docs:check
corepack pnpm check:architecture
~~~

Choose actual focused MCP/discovery selectors from the current package before broad affected tests. 513 executes matched hosted removal smoke; 434 retains named-host image consumption, while later 490/504 own source/runtime redesign acceptance. One owner's pass cannot waive another's distinct obligation.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] No hosted-preview harness, viewer-only test, obsolete instruction or feature archive remains in maintained code/docs.
- [ ] Every removed/moved meaningful assertion has a retained real owner or explicit authorized feature retirement.
- [ ] Local browser/auth/image, source/DB/recovery and Live evidence remain covered without mandatory per-edit browser use.
- [ ] Current MCP/Skill/dashboard prompts consistently separate source/checks/release/Live and never advertise a development URL.
- [ ] Fresh nonempty focused/full checks pass and unresolved 434 evidence/cleanup survives accurately.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Predecessor assertion handoff

509 removed exclusive local working-app-embedding/HMR modules and their direct
smoke calls because their product imports were deleted host/embedding owners.
Mixed control-panel-smoke source/auth/DB assertions remain to migrate here.
Cloud viewer fixtures temporarily use tests/support/preview-host.ts; remove that
test-only formatter when their mixed owners are migrated. No supported product
navigation API or compatibility parser remains. Retained HTTP lifetime/semantic
health and native ordinary startup/source/auth proofs are recorded in 509.
