# Task 461 — Preserve Request Errors When Database Cleanup Fails

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 460. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Prevent request-owned database close failures from replacing the original request failure. One request resource-lifecycle pattern across existing Platform/Auth ownership; no database framework. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Request/page handler → owned DB action → connection close → existing terminal capture/response. Reuse `apps/platform/src/database-scope.ts` primary-plus-cleanup pattern and current Auth capture owner.

**State, trust and configuration:** Connection close is cleanup, not evidence a DB transaction rolled back or an auth mutation failed. A committed action and unknown delivery must keep their meaning. Each owned connection closes exactly once; foreign/shared pools are not closed.

**Applicable rule → owner → proof:** Cleanup error precedence → Platform withPrincipal/readiness and Auth handler/pages → both failures survive while successful response/cookie handling stays truthful. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Prevent request-owned database close failures from replacing the original request failure. Several handlers bypass the already-correct canonical database scope and await close in finally, allowing a secondary error to mask the first. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/database-scope.ts` — known-good scope.
- `apps/platform/src/http/context.ts` — withPrincipal finally.
- `apps/platform/src/http/api.ts` — readiness action and close.
- `apps/auth/src/index.ts` — authHandler/readiness close.
- `apps/auth/src/pages.ts` — each request-owned DB finally, including consent/security paths.
- `apps/platform/src/http/db-lifecycle.test.ts` — existing lifecycle assertions.

**Confirmed gap at the planning baseline:** Raw finally-await-close paths can replace an action error; Auth pages contain multiple independent copies. A cleanup error after a successful/committed action can also create misleading public failure without preserving action outcome. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not copy Platform source across app boundaries or create a shared generic DB package solely for this fix; use a small app-owned pattern where needed.
- Preserve exact response headers/cookies and OAuth redirect behavior; no double-close or suppressed connection leak.
- A cleanup-only failure must remain observable with truthful action outcome; never report that a committed password/admission/consent action was rolled back.

**Expected to change:** http/context.ts, http/api.ts, Auth index.ts/pages.ts. **May change:** a small Auth-owned lifecycle helper if repeated request patterns warrant it. **Do not change:** transaction semantics, pool/config changes, provider retries, raw SQL/connection details or broad database abstractions. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Check the installed pg/Hyperdrive close contract only if changing connection lifetime. This is primarily an internal precedence fix; no new external guarantee is needed. Verify Better Auth's returned response/after-commit behavior from the pinned source before choosing cleanup-only public handling. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Apply explicit action/cleanup precedence

1. Inventory every request-owned close in the named files; distinguish success, thrown action and already-produced response.
2. Reuse canonical dual-failure handling so the original error remains primary and close failure is attached with its role.
3. For cleanup-only failure, retain product outcome/cookie/redirect truth and capture at one owner; document the exact policy rather than silently swallowing.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Verify all request entry families use the pattern

1. Migrate the identified Auth page/handler and Platform request/readiness closes without changing their authorization order.
2. Exercise each distinct ownership pattern with success, action-only, close-only and both failures; a table-driven case can cover equivalent call sites.
3. Inspect actual HTTP/OAuth response headers and private exception graph, including no duplicate close/capture.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 461-A | Request action throws; close also rejects | Original plus close cause retained with roles, one terminal record. |
| 461-B | Action succeeds; close rejects | Cleanup visible; no false rollback or unsafe repeat-mutation advice; response policy documented. |
| 461-C | Auth response carries Set-Cookie/redirect; close path runs | No cookie/redirect corruption, one owned close, no credential logging. |
| 461-D | Readiness DB failure plus close failure | Original readiness cause survives with secondary cleanup; safe unavailable result remains truthful. |
| 461-E | Normal request, access denial and cancellation | Ownership/closure unchanged; routine denials/cancellation do not become duplicate defects. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/http/db-lifecycle.test.ts
corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.integration.config.ts tests/oauth-pages.integration.test.ts tests/admission-lifecycle.integration.test.ts
```

Use existing DB seams to inject close rejection; real PostgreSQL integration validates actual successful/committed action semantics. Do not mock the entire request handler. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 reuses an Auth/Platform fixture for a dual-failure event where feasible; actual local response/aggregate proof remains required even if hosted injection targets only one representative owner. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/code-architecture.md` for the implemented lifecycle rule and `docs/beta-defect-runbook.md` only if diagnostic interpretation changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Every named raw finally-close path has explicit tested primary/secondary precedence.
- [ ] Close-only failure remains visible without claiming rollback or recommending blind mutation replay.
- [ ] Actual cookies, redirects, response semantics and exactly-once owned closure are preserved.
- [ ] Both useful causes survive the existing redaction/envelope pipeline.
- [ ] No cross-app deep import, new pool policy or generic framework is introduced.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

