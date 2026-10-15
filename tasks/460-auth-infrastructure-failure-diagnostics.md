# Task 460 — Distinguish Auth Infrastructure Failure from Expected Denial

**Status:** Complete locally (2026-10-14); matching hosted Auth evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 459. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Preserve infrastructure failures before Auth converts them into ordinary responses. One Auth failure-classification/capture boundary, including its existing Platform facade. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Auth request → createAuth/admission hooks or readiness → Better Auth response handling → existing authDefectCapture; Platform security facade retains its upstream transport cause. Reuse Auth diagnostic projection and request-lifetime capture.

**State, trust and configuration:** Admission/identity database state remains authoritative; genuine invalid/expired/revoked/consumed admission stays fail-closed and non-enumerating. A DB failure is not evidence of missing admission. After-hook failure may follow commit and must not imply rollback. Credentials/invitation bodies never enter logs.

**Applicable rule → owner → proof:** Auth error fidelity → lifecycle/createAuth/index/session-facade → actual hook/framework response plus private SDK envelope distinguish expected denial from dependency failure without weaker authorization. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Preserve infrastructure failures before Auth converts them into ordinary responses. A database outage can look like an ordinary forbidden login and never reach Hono's thrown-error handler. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`beta-defect-runbook.md`](../docs/beta-defect-runbook.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/auth/src/lifecycle.ts` — validation and user/session create catches.
- `apps/auth/src/auth.ts` / `options.ts` — Better Auth construction and error callback ownership.
- `apps/auth/src/index.ts` — readiness catch and Hono terminal owner.
- `apps/platform/src/http/session-verifier.ts` — transport cause is already preserved; sessionBody decode catch still replaces it.
- `apps/platform/src/http/session-facade.ts` — security mutation transport wrapping.
- `apps/auth/src/sentry.ts` / `diagnostics.ts` — existing protected capture; reuse without replacing.

**Confirmed gap at the planning baseline:** Admission checks treat arbitrary DB exceptions as not_found or proceed into convergence; readiness returns 503 without capture. Platform security mutations replace the actual transport exception with a generic string. Better Auth may consume a failure into a response before Hono sees it. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Expected bad credentials/admission denial must remain quiet and non-enumerating; do not report every APIError as a defect.
- Only owned admission.not_found may enter the existing missing-admission recovery branch; infrastructure failure must not trigger a fallback that admits a session.
- Capture once before framework conversion where needed; use existing Auth Sentry lifetime/diagnostic owner, not a new logger/OTel pipeline.
- Retain original cause privately while keeping safe public status/retry semantics. Never echo passwords, invitation tokens, cookies or credential-bearing URLs.

**Expected to change:** lifecycle.ts, Auth composition/index and Platform session-facade.ts/session-verifier.ts. **May change:** a small existing Auth request-capture context seam/options type if required to wire the pinned framework callback. **Do not change:** auth provider/flow redesign, admission bypass, HTTP cookie policy change, enabling raw Auth invocation logs or Sentry client-IP collection. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Pinned Better Auth 1.7.7 `with-hooks.ts` queues after hooks after transactions; `api/index.ts` supports onAPIError and can return responses. Verify exactly which errors reach that callback and when, including owned hooks that return denial objects. Capture before loss; do not assume Hono onError sees every failed sign-in. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Separate expected admission outcomes from infrastructure errors

1. Enumerate current admission error codes and framework APIError paths; use owned typed discrimination, never arbitrary message matching.
2. Preserve original DB/runtime causes and capture them through the existing Auth owner before a public denial/response conversion; do not continue into not-found recovery on an infrastructure error.
3. Add the narrow framework error hook only where required by actual pinned behavior; avoid reporting the same occurrence again in Hono.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Cover readiness and facade handoff

1. Capture the readiness dependency failure while preserving the safe 503 contract; cleanup precedence is Task 461.
2. Retain security transport/status/response-settlement evidence under the existing outcome-unknown wrapper; no credential request/body capture.
3. Exercise actual Better Auth sign-in/signup/session hook paths and response conversion, including after-commit failure and successful workspace convergence.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 460-A | DB rejection during admission validation | Useful cause/phase in private event; no false ordinary missing-admission diagnosis or authorization fallback. |
| 460-B | Missing/expired/revoked/consumed admission and invalid credential | Existing safe denial, no enumeration and no Sentry defect for expected outcome. |
| 460-C | User/session after hook fails after commit | Actual state retained; no rollback claim or blind replay; cause captured once. |
| 460-D | Framework catches an unexpected exception into Response | Existing capture runs before loss; returned safe contract remains valid. |
| 460-E | Auth readiness DB failure | 503 and retrievable infrastructure cause, without raw DB connection/query data. |
| 460-F | Password/security mutation transport fails or response cleanup fails | Outcome stays unknown, original and secondary causes preserved, no automatic resubmit. |
| 460-G | Session verification body read/decode fails | Keep the actual decode/read cause and phase under auth.unavailable; do not turn dependency failure into anonymous/not-found. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.config.ts tests/auth-lifecycle.test.ts tests/sentry.test.ts
corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.integration.config.ts tests/admission-lifecycle.integration.test.ts
```

Use real PostgreSQL/framework execution for admission and after-commit behavior. Add the facade case to its existing HTTP/integration owner located from current tests; verify response/SDK content, not only a hook callback invocation. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves one synthetic Auth infrastructure failure consumed into a response and verifies ordinary denial stays quiet; keep current Auth logging/IP restrictions. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` and `docs/architecture.md` for actual capture/denial distinction; no claim that all Auth public failures reveal internal causes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Infrastructure failure cannot masquerade internally as ordinary missing admission or enter its recovery branch.
- [x] Expected denials retain current non-enumeration/security semantics and remain quiet.
- [x] Pinned framework-consumed failures have one accountable capture with original cause/phase.
- [x] After-commit failures retain truthful state/unknown semantics.
- [x] Readiness and security facade failures preserve useful evidence without credential data.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: owned admission hooks and createAuth → existing Auth private
projection/Sentry request lifetime; Platform session facade/verifier → existing
VibeEasy error/Telemetry boundary. Keep genuine typed admission denial quiet and
fail closed. Only owned admission.not_found can enter session recovery. Reuse a
request-scoped reporting function through Hono/pages/createAuth; no second logger
or global request state. Hook failures report before Better Auth can replace them;
framework onAPIError covers remaining converted exceptions. Shared error identity
prevents a second terminal capture. Original causes survive selected, redacted
output copies; raw SQL/credential values are excluded. No provider/config change.

Research: installed Better Auth 1.7.7 and @better-auth/core 1.7.7, current official
[options](https://better-auth.com/docs/reference/options) and
[v1.7.7 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.7),
pinned api/index.mjs, routes/sign-up.mjs and db/with-hooks.mjs. Pinned implementation
calls onAPIError before default response conversion, but signup may replace a
non-API create failure with FAILED_TO_CREATE_USER first; after hooks queue after
transaction commit. Consequently origin capture is necessary and a failed response
cannot prove rollback. Current owned VibeEasyDbError codes establish expected
admission outcomes; arbitrary provider-shaped code strings do not.

Proof plan: real PostgreSQL/framework sign-up/sign-in/after-hook owners with narrow
owned workspace failure port and actual database connection fault; actual SDK
outbound envelope, expected denial quiet, committed state/convergence, readiness
503, and security/session response fault ports. Run costly suites serially with
unchanged settings. Focused diagnosis first, one fresh full gate on final candidate,
owned log cleanup and focused regression. No cloud/provider mutation or deployment.

Focused first-failure record: the initial real-PG owner found the complete owned
admission code inventory also includes admission.already_consumed; treating it as
infrastructure changed concurrent redemption from 403 to 500. Added that exact
typed expected code, preserving denial. The proposed ended-client fault had not
connected first, so RequestScopedClient.end correctly did nothing and the test
received genuine not-found. Corrected the fixture to connect then close its own
client; no production client behavior change. Corrected the new revoke test to
use the existing string selector signature. These are focused, falsifiable fixes;
no timeout/concurrency/full-gate retry or provider mutation. All fixtures torn down.

Additional pinned finding: better-call 1.4.0 router.mjs prints non-API exceptions
through raw console after onError returns void. Better Auth's callback is called
before that fallback. The owned callback now captures then throws a safe internal
APIError for unexpected 5xx/non-API exceptions; Better Call returns its safe 500
without raw output. Expected 4xx remain unchanged. Actual SDK+console count asserts
one sanitized occurrence, including after-commit failure. Logger stays disabled.
Focused facade evidence initially lacked HTTP status because native exception
copies omit evidence fields when reprojected. The security boundary now restores
only selected safe fields from the canonical private graph, including numeric
status, while masking known credential bytes. The status+cleanup case passes
without weakening its status/cause assertion; no generic serializer refactor.

## Completion evidence — local candidate

Implemented typed admission discrimination, guarded lifecycle origin reporting,
shared request-scoped capture across Auth pages/framework/Hono, safe unexpected
framework conversion and readiness capture. Pure expected denials remain quiet.
Only not_found enters session recovery; DB failure does not attempt that query.
After-commit user/session failure retains real state and subsequent deliberate
sign-in converges workspace. The existing private projection excludes Drizzle SQL/
parameters, retains native cause/frames and masks known invitation/password values.
No new auth mechanism, admission bypass, raw logging, IP collection, cloud resource,
configuration or provider dependency was introduced. New reporter is covered by
existing Biome gate; existing Auth file scope remains unchanged.

Platform security facade preserves selected original transport/cleanup cause,
secondary status failure and numeric status under auth.outcome_unknown; credential
values are redacted before copying. Session bounded read/decode keeps actual stream,
UTF-8, JSON validation and size/cleanup causes under auth.unavailable. JSON parse
explanation is owned text with original type/frames, never response excerpts.
No automatic resubmission, anonymous fallback, cookie policy or byte-limit change.

| Case | Actual owner / evidence | Product result / recovery |
| --- | --- | --- |
| 460-A | real PostgreSQL connected-then-closed client → actual admission validation + session before hook → actual SDK envelope/native cause; one query per operation, no recovery query | infrastructure rejection, never ordinary not-found |
| 460-B | real Better Auth handler → missing/expired/revoked/consumed signup and invalid-credential sign-in; zero SDK/console events, existing concurrent invite redemption remains 200/403 | non-enumerating 403/401, no admission bypass |
| 460-C | real framework user/session after-hook failures via owned ensureWorkspace port; real committed user/session and workspace queried; actual SDK and sanitized console each once | committed state retained; independent sign-in converges successfully |
| 460-D | closed real DB → actual framework handler → onAPIError → SDK envelope includes native connection cause, auth.api phase | safe 500, no raw Better Call fallback |
| 460-E | actual readiness Hono route → dependency rejection → real SDK envelope and cause/phase | unchanged safe 503, closed handle |
| 460-F | actual security facade → AUTH fault transport/cleanup/status+cleanup → real Telemetry terminal graph, original and secondary reasons/status, known password/cookie bytes absent | inspect-first unknown, exactly one fetch; no replay |
| 460-G | actual session verifier → read reset/invalid UTF-8/JSON/oversize+cancel failure → real terminal graph | auth.unavailable 503, bounded read, original+secondary evidence, no body or anonymous result |

Focused commands: Auth unit owner `tests/auth-lifecycle.test.ts tests/sentry.test.ts`
16/16 passed (4 lifecycle, 12 Sentry); real Auth admission integration owner
17/17 passed; Platform unit session-facade/verifier 24/24 passed (16 facade, 8
verifier). Auth/Platform tsc, architecture (311 files) and docs (15 active/466 task
docs) passed. Capture sink failure additionally proves Sentry is attempted when
console throws, without duplicate hook/framework capture.

Synthetic before/after: actual admission DB failure previously became an ordinary
missing-admission result; now its SDK envelope carries `Client was closed and is
not queryable`, phase admission.validation, and a request ID, while actual missing
admission stays a quiet denial. Post-commit occurrence retains `distinct post-commit
workspace connection refused` without its password, preserving committed identity.

Docs: architecture records denial/infrastructure boundaries; runbook records phases,
post-commit state and lookup. Hosted matching ingestion/quiet denial is intentionally
unrun and handed to 470. Task 461 owns primary/DB cleanup precedence; no cleanup
refactor was absorbed. No external SaaS call beyond official docs/GitHub was made.

Fresh full gate rationale: focused real-framework/state/sink proof now passes on
the final candidate. A full `corepack pnpm check` is required to establish runtime,
other auth/transport owners and repository acceptance; focused tests cannot replace
it. Execute once with existing serial configuration against local Docker/workerd;
owned log /tmp/vibeeasy-task460-check.log is removed after recording results and
clean-candidate focused regression. No hosted target or cloud deployment.

Fresh final `corepack pnpm check`: 32/32 successful, 0 cached, 3m50.771s.
All lanes passed. Removed the exact owned /tmp gate log after recording results.
Real PG fixtures and workerd owners tore down; no owned cloud state, temporary
probe, bypass, debug configuration or unresolved residue remains. Post-cleanup
focused unit regression (Auth lifecycle/Sentry and Platform session owners) and
docs checks pass before commit. CI is manual-only; pushing does not deploy.
