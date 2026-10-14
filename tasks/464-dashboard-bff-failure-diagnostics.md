# Task 464 — Capture Dashboard BFF Failures with Usable Correlation

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 463. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make BFF-local failures diagnosable while preserving upstream problem details. One dashboard Worker transport boundary; no browser state or backend business redesign. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Browser `/api/*` → dashboard Worker → Platform/Auth service binding → canonical ProblemDetails or stream. Reuse existing protected custom Worker logs, upstream correlation and shared error schema.

**State, trust and configuration:** The BFF transports authorized calls; it does not own Project/auth mutation truth. A lost response remains unknown. Invocation URLs and credentials stay excluded. Generated dashboard development config already enables custom logs at sampling 1 with invocation logs disabled; base local config is not deployed proof.

**Applicable rule → owner → proof:** Canonical errors + edge capture → `src/worker.ts` → actual failure response retains code/action/reference, and a protected BFF record contains safe original cause/phase. No browser-only reporter dependency in Worker. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make BFF-local failures diagnosable while preserving upstream problem details. BFF catches currently return generic problems with no capture, so a healthy backend Sentry setup cannot explain a BFF transport defect. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`control-panel-frontend.md`](../docs/control-panel-frontend.md), [`code-architecture.md`](../docs/code-architecture.md), [`configuration.md`](../docs/configuration.md), [`beta-defect-runbook.md`](../docs/beta-defect-runbook.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/control-panel/src/worker.ts` — archive, security mutation, creation, Project/status and session catch branches after 508 removes preview routes; asset/CSP response owner.
- `apps/control-panel/src/worker.test.ts` — actual Worker request/response tests.
- `apps/control-panel/scripts/wrangler-config.ts` and `wrangler.jsonc` — generated versus base logging configuration.
- `packages/contracts/src/errors.ts` — canonical ProblemDetails and public classification.

**Confirmed gap at the planning baseline:** Explicit catches bypass an automatic thrown-error owner and create problem responses without original cause or correlation. Project creation currently uses an auth outcome-unknown fallback; audit the shared canonical classification rather than inventing a BFF taxonomy. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Preserve valid upstream problems/references instead of wrapping them again or generating a second unrelated occurrence.
- Capture only BFF-owned transport/decode/response-contract defects at this owner; expected invalid form/body/auth denial stays quiet.
- Use the existing protected log destination; do not add Sentry DSNs, a service, a log proxy endpoint or backend source imports.
- Correlate without logging raw request URL/body/cookies, forwarded credentials, other credentials or archive content.

**Expected to change:** worker.ts plus a small Worker-owned bounded diagnostic helper only if needed. **May change:** generated config/read-only correlation headers and shared canonical schema only if an actual missing contract is proved. **Do not change:** business logic in BFF, source buffering, restoration of removed preview routes, auth admission changes, new logging infrastructure. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Official Workers Logs permits custom logs while invocation logs remain off. Verify actual generated/deployed dashboard settings and service-binding response/stream behavior. A thrown transport error after a mutation may mean commit already occurred; preserve inspect-first. Select safe error fields through the current redaction contract; do not dump provider/request objects. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Own local failures and preserve upstream identity

1. Enumerate every returned problem/catch branch by route family; identify upstream failure versus local transport/contract failure.
2. Use one BFF-owned capture boundary with bounded selected cause/phase and canonical correlation. Keep a primary and independent body/cancel failure together.
3. Correct only proven wrong fallback classification via shared contracts; a Project creation unknown result must not be relabeled ordinary auth failure. Keep original retry/inspection meaning.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Verify response, stream and delivery handoff

1. Carry safe existing upstream correlation in JSON and permitted headers; establish local reference for BFF-origin failure.
2. Exercise source-archive pre-header and late stream failure with Task 462's contract; preserve streaming/backpressure and no-store.
3. Prove local success/expected validation is quiet, emitted records contain useful text and no canaries, and sink failure cannot alter the response.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 464-A | Upstream canonical problem with error_id | Problem and reference preserved, no duplicate unrelated local defect. |
| 464-B | BFF service binding/fetch rejects during read | Useful original cause/route phase in protected record, canonical safe response/reference. |
| 464-C | Create/security mutation response lost | Truthful unknown/inspect-first result; no automatic repeat or workspace wake. |
| 464-D | Malformed/oversized upstream response or response cleanup failure | Useful contract/secondary reason, bounded processing, no raw body. |
| 464-E | Archive streaming failure or cancellation | Reference follows existing stream contract; no buffering or fake JSON after headers. |
| 464-F | Expected input/auth denial, normal success and failed log sink | Expected paths quiet; sink failure cannot change auth/product result. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/worker.test.ts
```

Test the exported Worker with the real BFF routing/mapper. Narrow upstream binding fixtures prove local failure handling, not hosted backend availability. Preserve existing CSP/cache/header assertions. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance retrieves a real BFF-origin custom Worker log and follows its user-visible reference. Sentry is not required for this intentionally log-owned edge boundary. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/control-panel-frontend.md`, `docs/beta-defect-runbook.md` and configuration documentation only if actual generation/ownership changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Every BFF catch/returned error has explicit expected-versus-owned-failure handling.
- [ ] Upstream canonical problems retain identity; BFF-local failures gain usable protected cause/phase/reference.
- [ ] Mutation uncertainty and public classification remain correct for the actual operation.
- [ ] Source streaming, auth/cookie trust, no-store and non-waking observation and completed preview-retirement invariants remain intact.
- [ ] Actual emitted log evidence is useful and bounded without new monitoring infrastructure.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


