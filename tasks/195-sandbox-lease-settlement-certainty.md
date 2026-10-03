# Task 195 — Separate lease settlement from public retry guidance

**Priority:** P0 — next executable task; no cutover until parent 194 closes.
**Parent:** [194 — Sandbox review remediation](194-sandbox-1-review-remediation-gate.md).
**Next:** [196](196-sandbox-command-outcome-propagation.md).

## Goal / size gate

An ordinary, definitively settled domain failure must release its Project lease without destroying the working tree, while genuinely unresolved remote work remains fenced. One outcome at the existing service/coordinator settlement boundary; no new coordination framework. Task 197 separately owns stale-caller admission fencing.

## Current defect and authoritative path

Reviewed at `ad5feaa697ac265b9d361d2e572040549035097e`:

```text
HeadlessIdeService.editFile
 -> withProjectLease
 -> readFile / planExactEdit
 -> edit.context_not_found or edit.context_ambiguous, before source write
 -> retry === inspect_first
 -> lease not released
 -> expiration -> needsRecycle -> destroyCompute(lease_recovery)
```

`inspect_first` is public recovery advice, not proof that an admitted mutation remains alive. The current classification also catches other settled errors, such as missing/ambiguous browser targets. Keep public retry guidance truthful; do not change error metadata just to influence lease cleanup.

Read `AGENTS.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, `docs/code-architecture.md`, `docs/testing.md`, and parent 194. Inspect:

- `apps/platform/src/ide/coordinator-client.ts` / `.test.ts` — settlement/release decision.
- `apps/platform/src/ide/service.ts` — exact-edit planning, source generation and later writes.
- `apps/platform/src/sandbox/coordinator-lease.ts`, `coordinator.ts` and corresponding tests — expiry/recycle state machine.
- `packages/contracts/src/errors.ts` and `apps/platform/src/errors.ts` — retry policy versus private error/outcome information.
- Browser service/coordinator consumers of the same lease helper; locate the actual current owners before changing them.
- `apps/platform/tests/runtime/native/project-sandbox.runtime.test.ts` and existing service/integration edit tests.

Paths are starting points, not permission to overwrite newer code. Preserve 141 and 189–192 records.

## Locked decisions / owner → proof

- Coordination remains ProjectCoordinator + `withProjectLease`; source and preview authorization stay in application services. Prove behavior through the service and real lease transition, not only a fabricated error object.
- Do not use `error.definition.retry`, HTTP status, an error-message substring or final model prose as the internal pending-work decision.
- Do not always release failures. A provider RPC lost after admission, an unknown command result, or an interrupted write may still need a fence. Default unclassified infrastructure failures conservatively until their state is established.
- Do not maintain a scattered list of exceptions in every tool. Use the narrowest authoritative private settlement/effect classification, or annotate the existing application execution context at the point its state becomes known. Distinguish a known error raised before mutation from a failure raised after admitted work.
- Public `VibeEasyError`, canonical codes and next actions do not expose lease tokens, native handles or guest-controlled liveness metadata.
- Do not add another automatic reset/recycle policy. This change removes false triggers; Task 197 handles correct fencing of truly unresolved work.

## Milestone 1 — Define and apply the settlement decision

Trace every caller of `withProjectLease` and every path that returns unknown execution or throws after possible mutation. Record a compact decision table before editing:

| Outcome | Required ownership behavior |
| --- | --- |
| Successful, fully settled action | Release exact owned token once |
| Known validation/edit-context/read-only domain rejection with no remaining admitted mutation | Release; preserve its public error |
| Known failed command with all owned work settled | Preserve error/outcome truth; do not infer liveness solely from retry advice |
| Provider error/timeout or explicit result with possible outstanding mutation | Retain required fence; do not falsely release or mark completed |
| Lease already revoked / later owner exists | Stale release must not clear later ownership |

Track both dimensions when needed: a remote result can remain historically unknown even after its processes are proven terminated. That does not justify falsifying the public outcome or automatically destroying the filesystem. Conversely, a syntactic/domain-looking error thrown after remote mutation cannot be assumed settled from its name alone.

Implement the smallest internal contract that allows the helper to make this decision. Keep the default conservative for unclassified errors. Known exact-edit conflicts must be marked/derived as settled at their real owner before entering the write path. Preserve the original error and reporting cause; cleanup failures must not replace it.

Ensure a clean release and heartbeat teardown cannot race into releasing another token. Document how this state will be consumed by Task 197; do not build the latter's full epoch/admission mechanism here.

## Milestone 2 — Regressions and active documentation

Use deterministic promises/barriers, not sleeps. Required tests:

1. Existing unsaved file → exact-edit context not found → immediate next read succeeds, same content and physical generation, no compute destroy.
2. Same journey with ambiguous context; unchanged/no-op edit also settles cleanly without advancing source unnecessarily.
3. A settled browser target failure through the shared lease helper does not poison later Project work; use the current real domain path if it shares this helper.
4. An admitted RPC/write failure and a returned unknown execution result still retain the required protection. Do not make F1 green by releasing these cases.
5. Original error is preserved if heartbeat/release cleanup fails. Old-token release cannot clear a replacement token.
6. Advance the fake clock past the former lease expiry after a conflict; the next acquire must not enter `recycle_pending` or call `destroyCompute`.

Combine the first two into an existing native/service regression using an owned synthetic Project to demonstrate source preservation. Unit tests prove the classification; the native test proves the absence of reset/data loss. No historical Test1 mutation or cloud deployment.

Update active recovery/architecture documentation where it conflates retry guidance with outstanding work. Record actual remaining recycle behavior; do not claim all automatic destruction is absent if a narrowly defined lease-recovery shutdown still exists. Parent 194 owns the historical Task-192 erratum.

## Scope / non-goals

Expected: `ide/coordinator-client.ts`, the private settlement owner in service/error code if required, focused service/coordinator tests and active recovery docs. Adjacent browser code changes only to preserve shared-helper semantics. No new OAuth scopes, public approval fields, SDK/toolchain changes, database resets, timeout increases or broad error-system rewrite.

## Verification and acceptance

Run focused lease/service tests, the affected native owned-Project regression using the documented native-image runner, then `corepack pnpm check`, `corepack pnpm eval:ax` and `git diff --check`. Missing native prerequisites remain unverified, not passed; ordinary checks must not start a cloud test.

- [ ] Internal settlement is no longer derived from public `inspect_first` advice.
- [ ] Missing/ambiguous/no-op edit journeys retain unsaved data and do not trigger recycle.
- [ ] Settled domain failures release exact ownership; genuinely unresolved work remains protected.
- [ ] Heartbeats and cleanup preserve primary errors and cannot release a later owner.
- [ ] Focused tests, native source-preservation proof and full deterministic checks pass.
- [ ] Active docs state the real certainty/recycle model; no unrelated runtime redesign.

## Stop / report

Report the settlement decision table, exact internal owner, changed callers, conflict and unknown-work regressions, native source/generation evidence, checks/docs, and Task-197 handoff. Do not mark 194 complete or run 193; stop after this one finding is closed.
