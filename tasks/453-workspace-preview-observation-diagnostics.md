# Task 453 — Diagnose Workspace and Preview Observation Failures

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 452. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make failed workspace/preview observation diagnosable without changing readiness or waking compute. Scope is the existing observation/probe/proxy path; no UI redesign. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Workspace status and human-preview service → non-waking runtime observation/readiness → HTTP/WebSocket proxy. Reuse `preview-app.ts` terminal capture and existing typed observations.

**State, trust and configuration:** Active workspace and application readiness are separate state. Unknown observation is not cold-state proof. Preview status/start must never create, wake or hydrate compute; start remains explicit human action on an active Project. Existing readiness deadlines/poll policy keep their canonical owners.

**Applicable rule → owner → proof:** Observation and error fidelity → workspace/readiness/proxy owners → infrastructure failures have protected cause/phase/correlation while expected unavailable/not-ready state stays quiet. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make failed workspace/preview observation diagnosable without changing readiness or waking compute. Returning unknown or an error Response bypasses thrown-error handlers and can make infrastructure failure look like ordinary unavailability. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`agent-interface.md`](../docs/agent-interface.md), [`configuration.md`](../docs/configuration.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/sandbox/workspace.ts` — inspect catch and observation_failed result.
- `apps/platform/src/ide/preview-readiness.ts` and `apps/platform/src/sandbox/preview-readiness.ts` — discarded probe/fetch errors.
- `apps/platform/src/sandbox/ide-runtime.ts` — caller interpretation of failed inspection.
- `apps/platform/src/sandbox/project-sandbox.ts` — native proxy transport catch returns a generic 503 before outer capture.
- `apps/platform/src/sandbox/proxy.ts` — HTTP/WebSocket fetch catches returning restError directly.
- `apps/platform/src/sandbox/preview-app.ts` — existing top-level capture.

**Confirmed gap at the planning baseline:** Workspace inspection converts exceptions to cold/observation_failed; readiness catches return unknown without the cause. Proxy catches synthesize generic errors and return them without invoking capture, so onError does not see them. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not turn observation failure into a successful empty process list, definitive stopped state or wake request.
- Preserve active-only human preview and automatic preparation only for normal source operations that already own it.
- Expected app-not-listening/cold/missing-process observations are not platform defects; infrastructure exceptions are.

**Expected to change:** workspace.ts, both preview-readiness owners, proxy.ts and the native ProjectSandbox proxy catch. **May change:** ide-runtime.ts/preview-app.ts and existing typed observation metadata only where needed for correlation. **Do not change:** MCP preview/browser restoration, readiness timeout increase, auto-start/wake, credential forwarding or iframe permission changes. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify installed Sandbox status/readiness APIs and Cloudflare fetch/WebSocket failure behavior. Hono onError handles thrown failures, not returned problem Responses; use the actual proxy owner. Preserve origin-only preview trust and do not log request URLs/cookies/customer response bodies. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Preserve observation evidence before returning state

1. Classify explicit inactive/not-ready observations separately from failed transport/runtime observation.
2. Attach or emit the existing protected diagnostic reference before returning unknown, preserving original cause and observation phase.
3. Define bounded capture ownership for one poll/request failure: no per-probe Sentry storm, but no silent catch or arbitrary sampling to hide persistent failure.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Capture proxy failures at their actual response owner

1. Preserve the original fetch/upgrade exception as cause when public meaning changes, and capture before returning the canonical HTTP error.
2. Carry correlation through existing response/observation contracts where permitted; keep provider detail private and account/Project authorization first.
3. Exercise active/cold/unknown races and explicit human start with instrumentation proving no prepare call from observation/proxy.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 453-A | Runtime inspect throws | Unknown observation with retrievable protected cause; no confirmed cold inference or wake. |
| 453-B | Probe returns normal not-ready versus fetch rejection | Normal state quiet; infrastructure rejection retains cause/status/phase within bounds. |
| 453-C | HTTP proxy throws; WebSocket upgrade throws | Canonical error plus usable reference; actual origin failure captured once. |
| 453-D | Workspace stops between availability and human click | Start fails truthfully without waking or starting replacement compute. |
| 453-E | Repeated probe/poll within one readiness operation | One accountable terminal capture with useful final/partial evidence; no report per internal iteration. |
| 453-F | Native ProjectSandbox transport catches and returns 503 | Original exception is captured before becoming a Response; outer proxy preserves reference without duplicating the defect. |
| 453-G | Unauthorized/forged preview request and ordinary success | No provider access or secret forwarding before authorization; success remains unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/workspace.test.ts src/sandbox/preview-readiness.test.ts src/sandbox/preview-security.test.ts src/sandbox/preview-websocket.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/ide-preview.integration.test.ts
```

Preserve existing tests that prove human-start and no-wake behavior. Query/UI presentation is 465; do not add a second status schema or wake endpoint. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves a synthetic observation/proxy failure; Task 434 retains independent rendered human-preview acceptance. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/architecture.md`, `docs/agent-interface.md` if safe observation metadata changes, and `docs/beta-defect-runbook.md` for failure lookup. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Infrastructure observation failures retain useful original cause and phase before returning unknown.
- [ ] HTTP and WebSocket response-returning failures have an accountable capture/reference.
- [ ] Cold/not-ready expected states remain quiet; polling does not duplicate terminal defects.
- [ ] Observation and preview start cannot wake, create or hydrate a workspace.
- [ ] Current preview authorization, credential stripping and readiness semantics remain intact.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

