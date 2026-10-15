# Task 461 — Preserve Request Errors When Database Cleanup Fails

**Status:** Complete locally (2026-10-14); matching hosted dual-failure evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 460. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] Every named raw finally-close path has explicit tested primary/secondary precedence.
- [x] Close-only failure remains visible without claiming rollback or recommending blind mutation replay.
- [x] Actual cookies, redirects, response semantics and exactly-once owned closure are preserved.
- [x] Both useful causes survive the existing redaction/envelope pipeline.
- [x] No cross-app deep import, new pool policy or generic framework is introduced.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: existing Platform createDatabaseScope primary-plus-cleanup
pattern → withPrincipal/readiness; small app-owned Auth request DB scope → existing
request capture and framework/page handlers. No cross-app import or DB framework.
Inventory: Platform withPrincipal and readiness; Auth readiness/authHandler,
dispatchAuth and five page scope families (sign-in/up GET and POST, sign-out,
authorize, consent). Every independently created client closes once. The nested
credential dispatch still owns its own independent client.

Policy: action+close failure retain original primary with labeled secondary;
cleanup-only reports privately and returns the already-completed action value,
including exact Response/cookies/redirects. Default non-request Platform scopes
retain their existing throw policy. Auth origin callback collects before framework
conversion and flushes after its owned close, so a failed close joins the same
occurrence; nested scopes forward that collection to the outer request owner.
Existing Hono capture shares the exact escaping error identity. No rollback claim,
automatic retry, transaction, pool, connection lifetime or auth policy change.

Research: internal precedence fix; inspected current RequestScopedClient.end and
pinned pg 8.x Client.end, plus Better Auth 1.7.7/Better Call 1.4.0 response and
post-transaction-hook source already verified in 460. Close waits for owned work;
it does not establish rollback. Preserve the actual framework response after a
completed action. No new external guarantee/provider API is assumed.

Experiment plan: focused Platform request lifecycle fault matrix with actual
terminal graph, real Auth/PostgreSQL handler/page responses with narrow client
close failure, actual committed identity/cookies/redirects and SDK graph/count.
Existing workerd OAuth page owner proves protocol behavior. Serial costly owners,
then fresh full acceptance, exact owned log cleanup and focused regression.

Focused fixture correction: new Node page tests used app.request relative paths
(default http://localhost) but Origin http://localhost:8788; the existing same-origin
check correctly rejected 403 before allocating a DB. Use the absolute configured
origin to exercise the intended close boundary; no trust-policy change. The real
workerd OAuth page owner already passed all 8 cases. Also deduplicate identical
collected hook/framework error objects before aggregate capture, retaining the
first originating phase. No timer/concurrency/full-gate workaround or residue.

## Completion evidence — local candidate

Implemented canonical Platform scope reuse for withPrincipal/readiness with an
explicit optional completed-action cleanup reporter; default domain scopes still
throw cleanup failures. Auth owns withAuthDatabase: originating hook/framework
errors are collected before conversion and captured after the one owned close.
Nested credential dispatch forwards evidence outward. Action+cleanup retains an
aggregate with original primary and labeled secondary; a later Hono throw shares
its exact identity. Close-only reports privately and returns the exact successful
value/Response. No transaction, pool, connection lifetime, retry, authorization or
cross-app dependency change. The new helper participates in existing Biome checks.

Inventory migrated: Platform withPrincipal and readiness; Auth authHandler,
readiness, dispatchAuth, credential GET and POST, sign-out, authorize and consent.
No raw createDb/finally-end remains in those four request files. Each independent
client closes exactly once, including the two nested credential-page scopes.
Unrelated domain services/MCP scopes keep their established ownership.

| Case | Actual owner / executed evidence | Result and recovery invariant |
| --- | --- | --- |
| 461-A | Platform withPrincipal actual Hono response owner, action+close fault → real Telemetry graph; Auth readiness raw action+close → real SDK aggregate; actual Auth handler after-commit hook+close → one SDK/console occurrence | original plus close reason retained with roles; committed Auth user stays present |
| 461-B | Platform withPrincipal/readiness close-only fault; real PG Auth API and nested credential-page signup, with native end actually completed before injected rejection | completed status/value/session cookie preserved, private cleanup event, no replay/rollback claim |
| 461-C | actual Auth page sign-out with real persisted session and close rejection; actual signup cookie consumed by real getSession; workerd OAuth page owner | 303 Location /sign-in and Max-Age=0 retained; session removed; each owned close once |
| 461-D | Platform and Auth readiness dual-failure matrix with real terminal graph/SDK | safe 503 contains no reason/credentials; both private causes survive |
| 461-E | existing normal/access denial + MCP stream completion/cancel/failure lifecycle tests, plus real admission and OAuth page owners | quiet expected denial; no shared-handle close, duplicate close/capture or changed admission |

Focused commands: Platform vitest.config.ts src/http/db-lifecycle.test.ts — 14/14
passed; Auth vitest.config.ts tests/auth-lifecycle.test.ts tests/sentry.test.ts —
18/18 passed (6 lifecycle/12 Sentry); Auth vitest.integration.config.ts
 tests/admission-lifecycle.integration.test.ts — 21/21 passed; real workerd/PG
 tests/oauth-pages.integration.test.ts — 8/8 passed. Tests use real DB state for
commits; narrow native close rejection runs only after actual end and all test
spies restore. Auth/Platform tsc, architecture (311 files), docs (15 active/466 task
docs) and diff whitespace checks pass.

Synthetic output: dual readiness failure now yields one occurrence containing
`distinct readiness database disconnected` and `distinct readiness close rejected`,
without password values, while returning the same safe 503. Signup with close-only
failure returns its real 200 and usable session cookie plus a cleanup occurrence,
instead of discarding that completed mutation response.

Research remains internal precedence using pinned current source; no provider
contract/config change. Docs: code-architecture records policy, runbook explains
completed-action cleanup and aggregates. Independent upstream getSession origin
replacement noted in 449, not absorbed here. Hosted matching proof is unrun and
remains 470. No cloud mutation/deployment, generic framework, retries, timeout or
concurrency changes. No owned debug probe or bypass was introduced.

Fresh full gate rationale: the focused origin/capture/real-commit/response matrix
passes; repository runtime and other callers still require the task's final fresh
corepack pnpm check. Run once serially with existing local Docker/workerd settings;
record /tmp/vibeeasy-task461-check.log then remove that owned file and rerun focused
clean-candidate regression. No hosted/provider target is admitted.

First full gate: 31/32 successful, 0 cached, 3m49.177s; all test/type lanes passed,
only //#check:repo failed with two Biome organizeImports errors in Auth index.ts
and pages.ts. First failing boundary was static import ordering after the new scope
import; no runtime/provider failure. Retained exact errors in this record, corrected
only those imports with Biome. Focused full repository lint then passed. Removed
owned lint scratch log after verification. A fresh full gate is still mandatory;
new evidence is the exact static correction and green focused lint, not a speculative
rerun. Repeat once with unchanged serial settings/targets and clean the owned gate
log afterward. No timeout/concurrency/coverage change or additional resource reset.

Fresh corrected final `corepack pnpm check`: 32/32 successful, 0 cached,
3m49.352s. All lanes passed. Exact owned gate log removed after recording results;
all real DB/workerd fixtures settled. No owned cloud state, probe, bypass or debug
configuration remains. Post-cleanup focused Platform DB lifecycle/Auth lifecycle
regression and docs checks pass before commit. The initial lint-only failure and
its correction are retained above. CI is manual-only; no deployment was performed.
