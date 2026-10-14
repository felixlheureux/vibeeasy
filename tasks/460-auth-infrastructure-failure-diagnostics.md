# Task 460 — Distinguish Auth Infrastructure Failure from Expected Denial

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 459. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [ ] Infrastructure failure cannot masquerade internally as ordinary missing admission or enter its recovery branch.
- [ ] Expected denials retain current non-enumeration/security semantics and remain quiet.
- [ ] Pinned framework-consumed failures have one accountable capture with original cause/phase.
- [ ] After-commit failures retain truthful state/unknown semantics.
- [ ] Readiness and security facade failures preserve useful evidence without credential data.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

