# Task 465 — Preserve and Report Dashboard API Failures

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 464. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make first-party dashboard API defects explainable through the existing client/reporting path. One browser API error lifecycle through fetch/decode, Query capture and existing recovery presentation; split if unrelated view redesign appears. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Feature API/query → lib/api/client.ts → shared schemas → Query/Router/React consumer → sole reportUnexpectedError/Sentry owner. Reuse Task 446 sanitized browser envelopes and existing RecoveryContent/read-error components.

**State, trust and configuration:** TanStack Query owns server state; mutations retain retry:false and inspect-first after ambiguous responses. Input validation differs from invalid server output. Server-reported API errors normally reference the server occurrence instead of producing a duplicate browser defect. Cancellation/offline is not automatically a platform defect.

**Applicable rule → owner → proof:** Errors + Query + canonical schema + UI → API client/report.ts/App query owner/read-error → actual query failure has safe cause/reference and clear recovery; no private key/form/result payloads or account-switch leaks. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make first-party dashboard API defects explainable through the existing client/reporting path. Current wrapper constructors discard original causes and reporting excludes every ContractFailure/ZodError, including first-party invalid-response defects that never reach a render boundary. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`control-panel-frontend.md`](../docs/control-panel-frontend.md), [`design-system.md`](../docs/design-system.md), [`agent-interface.md`](../docs/agent-interface.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/control-panel/src/lib/api/client.ts` — network/HTTP/decode/schema/mutation wrappers.
- `apps/control-panel/src/lib/errors/report.ts` / `sentry.ts` — sole capture policy and existing bounded projection.
- `apps/control-panel/src/app/app.tsx` — QueryClient and render boundary.
- `apps/control-panel/src/features/project-creation/api.ts` — validation/mismatch unknown-outcome wrappers.
- `apps/control-panel/src/features/projects/components/read-error.tsx` — current generic read recovery; inspect equivalent current feature consumers before editing.

**Confirmed gap at the planning baseline:** Network/contract/mutation wrappers lose cause; HTTP errors lose decode/correlation detail. Blanket class exclusions silence server-output contract defects; Query-owned failures can remain handled state and never reach App/route reporting. Recovery presentation often has only a generic retry label. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep canonical ProblemDetails unchanged through the client; retain cause/context privately when a semantic wrapper is necessary.
- Capture invalid server output/first-party defects once through the current reporter; do not report routine input validation, aborted work, ordinary offline errors or every server-owned API failure.
- Use bounded schema issue paths/codes, never invalid values, raw response/body/query keys or user form data.
- Show safe cause/action and available support reference through existing UI; inspect-first mutations must not get an unsafe generic Retry button.
- Preserve chosen shadcn design, private cache teardown, account scope, cancellation and actual mutation ownership.

**Expected to change:** client.ts, report.ts, App Query wiring, project-creation/api.ts and existing shared read-error presentation. **May change:** existing Sentry context type and a few immediate error consumers required to use the same presentation; re-run sizing beyond 8–10 core files. **Do not change:** new error/reporting framework, new forms/design system, blanket API error reporting, auto-mutation retry or source/archive worker protocol changes. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Inspect pinned TanStack Query 5.104.0 global QueryCache/MutationCache callbacks and retry semantics; avoid one report per observer/retry. Inspect actual Sentry11.6.0 envelope projection before adding selected context. Error cause preservation does not justify sending request payloads. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Preserve bounded API failure provenance

1. Retain original network/decode/schema/HTTP cause and safe stage/status/correlation in existing error classes; mutationFailure keeps the cause while preserving inspect_first.
2. Separate input validation from server-output schema mismatch, including createProject identity/result checks.
3. Read correlation from canonical validated payload/allowed headers; do not infer a real server event ID from an arbitrary response string.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Wire reporting and actionable recovery

1. Classify client defect versus server-owned failure versus expected operational state in the single reporter; integrate actual Query-owned failure handling without duplicate observers or unsafe retries.
2. Render the existing safe explanation/action/support reference in shared recovery UI; keep auth and unknown-mutation actions appropriate.
3. Verify actual emitted browser envelope, Query state and rendered desktop/mobile/keyboarding behavior; preserve private cache/account switching and stale-result guards.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 465-A | Successful HTTP with invalid JSON/output schema | Actual decode/issue path+code retained; first-party contract defect reported once, no data values. |
| 465-B | Failed HTTP with canonical problem/reference | Safe explanation/action/reference rendered, server occurrence preserved without duplicate browser defect. |
| 465-C | Malformed error response or network failure during mutation | Original stage/cause retained under inspect-first; no automatic resubmit. |
| 465-D | One failed query observed by multiple components/retried | Single accountable terminal reporting policy, not one event per observer/attempt. |
| 465-E | Input Zod error, abort, offline and account switch | Expected states quiet; no stale private result/callback leak. |
| 465-F | Create response identity mismatch and ordinary success | Mismatch remains uncertain with useful owned reason; successful creation and navigation unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/lib/api/client.test.ts src/lib/errors/report.test.tsx
```

Add Query/reporting and shared recovery cases to existing component owners; verify TSX discovery. Use existing browser/local-dashboard journey for real BFF integration and rendered narrow/desktop recovery; mocked HTTP fixtures alone are not backend proof. No CSS snapshots or primitive tests. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance retrieves a compiled-browser API-contract defect and shows a real BFF/Platform error reference in the dashboard; preserves Task 448's prior render-crash proof. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/control-panel-frontend.md` for the implemented reporting/Query/recovery policy; `docs/beta-defect-runbook.md` for server-versus-browser references. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] All named API/mutation wrappers retain useful bounded provenance without changing unknown-outcome semantics.
- [ ] Invalid server contracts reach the sole reporter while expected validation/cancel/offline stays appropriately quiet.
- [ ] Actual Query-owned failures are covered without per-observer/retry duplication.
- [ ] Existing recovery UI exposes safe action/reference and never offers blind mutation replay.
- [ ] Actual envelope and rendered/private-cache tests prove useful evidence, privacy and account isolation.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

