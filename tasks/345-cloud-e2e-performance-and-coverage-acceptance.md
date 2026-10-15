# Task 345 — Cloud E2E Performance and Coverage-Preservation Acceptance

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
**Priority:** P0
**Depends on:** [344](344-cloud-focused-selection-and-complete-suite.md), [339](339-cloud-e2e-baseline-and-proof-inventory.md), [341](341-cloud-oauth-fixture-ownership.md), [342](342-cloud-browser-process-ownership.md), [343](343-cloud-diagnostic-cancellation-and-settlement.md)
**Open questions:** none

## Goal

One integrated outcome in three validation milestones: prove the cloud-harness improvements preserve the entire hosted scenario/loop/trust-boundary coverage and produce honest measured results. Broad validation is appropriate here, broad feature implementation is not. Do not silently fix authentication, native runtime, deployment routing or unrelated tests inside this acceptance task.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Stop condition / non-goals

Stop at evidence-based cloud acceptance. No broad implementation, automatic cloud rerun schedule, test cache, new browser pool, removed tier/repetitions, product deployment/reset or unrelated feature approval.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.
**Type:** Integrated hosted acceptance/audit — discovered defects require narrow follow-ups.
**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [338](338-cloud-e2e-performance-plan.md)
**Dependency context:** Tasks 339–344 resolved with local and focused-hosted evidence or explicit remaining blockers.
**Related acceptance:** 337 remains local/deterministic; 434 owns preceding native/browser/local-auth/image-host acceptance and 448 owns preceding diagnostics acceptance. Preserve their actual evidence and recorded deferrals; they do not certify this optimized cloud harness.
**Successor:** Return to [README.md](README.md); no deferred work is automatically admitted.

### Required context and authority

Read parent 338, Task 339's complete baseline ledger, all changed helper/caller source and 341–344 completion evidence. Inspect the actual final `package.json`, cloud launcher/config, helper unit-test selectors, world cleanup and all `.cloud.test.ts` bodies. A 'done' task checkbox or cached local test log is not hosted evidence.

Expected changes are this completion record, parent 338 status/evidence and accurate queue status only. Corrective code goes to its owning new child or narrow follow-up, followed by focused rerun and refreshed acceptance. Preserve old product acceptance and failed/waived records unchanged.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Engineering-quality gate

**A/B — Authority:** actual deployed HTTP/OAuth/MCP/browser/provider/database observations and receipt-owned resources prove cloud behavior. Reuse the real existing suite and diagnostics. Local mocked helper tests establish harness logic only; they cannot establish provider scheduling, cloud network/isolation, live routing or recovery.

**C — State/races:** complete run is uncached, serial, no filter and no test retry; use the same fresh accounts/Projects/cold states and exact original repetitions. Repeated acceptance runs do not share live worlds, SQL rows, browser state, provider resources or tokens. Do not close resources while diagnostics/launch continuations remain active.

**D — Trust/safety:** existing Doppler test config, explicit destructive opt-in, native account/namespace and deployment preflight must pass. Operate only disposable owned resources, not arbitrary production Projects. Logs/traces/screenshots may contain credentials or source; keep raw evidence private, review/redact shared summaries and never commit auth URLs/cookies/passwords.

**E — Facts:** identify actual harness and deployed revisions, installed Node/Playwright/Chromium/MCP/Vitest/provider pins and relevant placement/provider observations. A local Git SHA alone cannot identify a remote version. Existing `/ready` verifies some identity/contract fields; do not assume it proves all desired release equality—record independently available actual releases and label unresolved skew.

**F — Policy:** no smaller full selector, changed reset count, increased deadline, lower hash cost, disabled security assertion, remote cache, parallel suite admission or unapproved CI trigger may appear in the combined diff. Existing limits are failure bounds, not performance targets.

**G — Evidence map:** baseline obligation -> retained actual hosted assertion/loop; helper optimization -> observed phase/count change; trust/lifetime -> local negative plus real browser/provider proof; failure -> primary/cleanup evidence; full pass -> unfiltered command completion and owned cleanup. No numerical coverage estimate substitutes for this map.

### Mandatory cloud coverage reconciliation

Inventory all final matching files against Task 339's actual post-434 baseline, not the historical 15-file list, this review's 26 files or only edited consumers. Retain all baseline scenario titles/variants/loops and account/Project freshness, with explicit old-to-new assertion mapping where helper mechanics changed. New tests may add coverage; missing tests cannot be explained merely as 'covered locally'.

Particularly preserve:

```text
real admission/signup/DCR and unauthenticated OAuth challenge
SDK PKCE, native Enter-key login, consent/cookie binding, state/issuer/code and token exchange
cross-Project/auth scope and generated-origin trust boundaries
actual initial application rendering and required-resource failure sensitivity
HMR with unchanged document identity and URL
finite in-container Playwright exec, real interaction/HMR/failure/recovery and read_image delivery
modern/legacy retired-browser-tool absence and no agent preview-navigation disclosure
hosted-preview API/ingress absence and non-waking workspace observation
native App authentication/Working D1 and confirmed Live human review
truthful cold/source/local-process/unknown states and recovery
checkpointed source/R2/D1 authority; explicit fixture destruction and uncovered-source safety fences
physical replacement identity and boot/sentinel evidence
three fresh cold-ensure Projects with three resets each (nine total)
three development-DB replacements and both consecutive process-lifecycle journeys
source-integrity DB/no-DB and request/reply-loss variants, source-to-release lineage
process lifecycle recovery and code intelligence state
DB-free, enabled-but-unused and DB-backed scenarios where currently present
current App/Basic/Website/Game template variants; retired Starter absence
App-owned ordinary signup/login, Working–Live isolation, protected Notes and retired first-user-route rejection
checkpoint ZIP exact revision/dirty-source exclusion, cold/foreign/revoked access and automatic-save cases
agent/dashboard Project creation, response-loss reconciliation and included-entitlement/quota boundaries
actual Live release/candidate health/activation and preserved previous serving release
all failure diagnostics, useful cause/phase/correlation and targeted-redaction proof added through 448
partial-setup ownership, custom finalizers and exact receipt-preserving cleanup
```

The specific file bodies determine remaining required assertions. Similar startup or OAuth setup does not make golden, readiness, native app, D1-recovery and production-release tests interchangeable. No reduced smoke selection closes this task.

### Performance evidence requirements

Use Task 339 baseline and equivalent final work. Report command, harness SHA, deployed releases, selected scenario and repetition inventory, machine/browser pins, actual sample count and outcome. Deployment/provider changes during sampling are confounders; do not attribute them to harness changes. Where possible compare old/new harness against the same verified deployment using owned disposable checkouts, not by reverting the shared branch or deploying a historical service. First inspect exact-revision guards: source-integrity currently requires the serving release to equal checkout HEAD. Preserve that assertion. If it prevents a same-deployment full comparison, report the constraint, arrange any separately authorized matching rollout through the existing owner, and label release differences as confounders. Never disable a guard, auto-deploy from this task or claim unchanged deployments when they differ.

Measure separately:

| Measurement | Interpretation |
| --- | --- |
| Full uncached cloud elapsed time | Complete same-scope acceptance only |
| Chromium launches per compatible world | Process reuse, not skipped auth/context work |
| Fresh context counts/isolation | Retained trust boundary, not an optimization target |
| Admission/signup/consent/MCP time | Real product/provider path still executed |
| PostgresFixture/client lifecycle count | Harness reuse, not assumed database-container savings |
| Navigation/render/HMR phases | Removed incidental wait, with app evidence retained |
| Diagnostic timers/requests/settlement | Failure-path correction, separate from successful-run speed |
| Checkpoint/release/reset/recovery time | Same real actions and repetitions, provider variability noted |
| Cleanup latency/results | Exact resources removed or explicitly unresolved |

Take a complete final no-filter run and comparable baseline/final samples within authorized provider cost/resource limits. Reuse valid same-revision samples instead of rerunning every heavy journey unnecessarily. Repeated targeted samples support a targeted claim; limited full samples are explicitly labelled, without invented medians/percentiles or extrapolated whole-suite percentages. All failed attempts remain part of evidence. Faster partial selection is not faster full coverage.

## Behavior and acceptance

- [ ] AC1: all baseline cloud assertions/variants/freshness/loops remain, including nine cold resets and golden replacement states;
- [ ] AC2: real OAuth, context isolation, rendering/HMR, state recovery and Live release boundaries execute without local substitutes;
- [ ] AC3: world process/DB/diagnostic lifetime and primary-error/cleanup behavior are verified, with no unresolved owned resource silently ignored;
- [ ] AC4: complete no-filter uncached serial cloud run passes on identified deployed releases with no hidden retries/skips/deadline increases;
- [ ] AC5: local harness, actual browser/transport and hosted evidence remain clearly distinguished;
- [ ] AC6: comparable phase/count results and failures are reported without invented overall savings or reduced-work comparisons;
- [ ] AC7: local track/product task scopes, credentials/CI/production-target restrictions and historical records remain unchanged.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure routing / documentation

Preserve primary errors and bounded diagnostics before teardown. Unexpected hosted failure routes to the smallest actual owner; fix there and rerun focused then combined proof. Missing credentials/provider capacity/target readiness -> unavailable/blocked, not passing. Cancellation does not prove remote effects rolled back; inspect receipt-owned state. No foreign resource deletion or schema reset. Record cloud preflight/deployment skew limits explicitly.

Update this task and parent 338 with final revision IDs, covered cases/repetitions, cleanup receipts, phase/count table and real sample counts. Update current developer documentation only for implemented command/lifetime semantics. Do not rewrite old failures as root-caused or passed without evidence.

## Implementation plan

### Milestone 1 — Audit combined diff and baseline map

Check changes to helper lifetimes, call sites, launcher and documentation against the ledger. Verify no test/loop/security assertion was removed and root helper tests remain actually discovered. Confirm borrowed browser/process/DB ownership for every migrated consumer; standalone contexts/callers remain valid. Check effective retry/serial/deadline/cache policy and no-filter discovery. Resolve mismatches before claiming timing improvement.

**Gate:** a missing baseline case or unsupported full-command claim blocks acceptance; do not proceed by relabelling the suite.

### Milestone 2 — Run fresh correctness and failure proof

Execute changed deterministic helper tests and any actual local Chromium/transport probes, then the complete real cloud command under approved verified test target. Preserve scenario order/isolation requirements and all inner loops. Reuse focused child evidence for unchanged parts, but run the combined code after the last corrective diff.

If Task 342 adopted process reuse, verify at least one compatible world performs real OAuth and an actual compatible surviving dashboard/Live consumer with one owned local process while contexts remain fresh; if safely retained unchanged, report that decision and actual counts without fabricating a launch reduction. Cold worlds still have separate identities/Projects, and finite in-container Chromium verification retains its own lifecycle. Confirm completed browser launches/diagnostics leave no local pending work when world cleanup begins. Review exact SQL/provider/OAuth cleanup receipts and unresolved resources, not only process exit zero.

Use the smallest controlled failure probe needed for early identity ownership, retained application required-script failure or diagnostics/teardown. Prefer already-proven local negative cases plus disposable hosted failure-path evidence; do not induce a shared service outage. A controlled test-body failure after owned setup can exercise hosted diagnostics. Record it as an expected negative probe, not a successful product journey.

**Gate:** unresolved cleanup or an unrelated deployed product failure means acceptance is blocked/failed with exact owner, not silently skipped. No automatic redeploy, global reset or timeout change to finish.

### Milestone 3 — Publish comparable results and close independently

Reconcile discovered/executed case and reset counts, cleanup evidence and actual phase timings. Explain which changes reduce setup versus improve failure-path lifetime or focused developer scope. Report safe candidates retained unchanged with reasons. Close cloud parent 338 only when full hosted correctness is proven; Task 337/local track status remains independent. 502 owns current agent guidance; do not restore the removed guidance receipt-gate proposal.

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Use the final implemented filenames/commands from 341–344, with no no-tests-success flags:

```bash
git diff --check
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/fixtures.test.ts tests/cloud/oauth-ownership.test.ts tests/cloud/preflight.test.ts
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
# Also run the new helper tests and explicit local Chromium/transport checks at their declared owners.
# Existing hosted launcher, verified safe target, no file/title filter:
corepack pnpm test:cloud
```

After local caching exists, use the verified force-fresh deterministic path; the cloud launcher itself must remain uncached and separate. Do not mechanically rerun all targeted hosted tests after a complete same-revision run unless additional failure evidence or comparable samples require it. Never run the cloud suite during task authoring merely to populate a checkbox.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`345-cloud-e2e-performance-and-coverage-acceptance`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
