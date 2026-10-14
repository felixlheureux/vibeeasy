# Task 455 — Preserve Native Build Failure and Cleanup Evidence

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 454. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Retain the originating build failure when inspection or cleanup also fails. One native build execution/settlement boundary and its deployment adapter. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** DeploymentBuilder → DeploymentBuildRunner → native process/build diagnostic → deployment capture. Reuse `sandbox/build-diagnostic.ts` bounded output and Task 443 native-origin reporting.

**State, trust and configuration:** Deployment builds use exact saved source in deployment-owned compute. A lost execution/cleanup response stays unknown; cleanup does not authorize reuse or destruction of another operation's compute. Restricted build output remains separate from public problems and general telemetry.

**Applicable rule → owner → proof:** Native cause fidelity → build runner/composition → actual native/adapter result and private envelope retain primary, inspection and cleanup phases without publishing source. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Retain the originating build failure when inspection or cleanup also fails. The runner can overwrite the build error with a generic cleanup-unknown error, making the original build impossible to diagnose. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`configuration.md`](../docs/configuration.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/sandbox/deployment-build-runner.ts` — inspect, stderr read, run/final cleanup.
- `apps/platform/src/sandbox/build-diagnostic.ts` — existing bounded protected build evidence.
- `apps/platform/src/deployments/build-composition.ts` — RPC classification restoration.
- `apps/platform/tests/runtime/native/deployment-build.runtime.test.ts` and `tests/deployment-build-tooling.test.ts` — native/tooling proof.

**Confirmed gap at the planning baseline:** Inspection exceptions become status unknown, stderr-read failures disappear, and cleanup can replace primary failure with a new generic error. The caller may retain classification without the source exception graph. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not dump arbitrary build stdout/source/package environment into Sentry or public error text.
- Preserve exact-source build ownership, publication gating and uncertain compute fence.
- Failure to read a diagnostic tail is secondary evidence, not proof that the tail was empty.

**Expected to change:** deployment-build-runner.ts and build-composition.ts. **May change:** existing build-diagnostic/narrow native-origin types if needed. **Do not change:** builder redesign, dependency upgrades, new build retries or relaxed cleanup/source validation. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Revalidate pinned Sandbox/container native execution and RPC serialization. Which stdout/stderr streams and process exit observations are available before cleanup? Preserve bounded origin evidence before RPC and prove it with the actual image; reconstructed caller stacks cannot substitute. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain execution, inspection and cleanup causes

1. Keep original exceptions through build inspection and execution; attach phase/classification only where the result meaning changes.
2. Aggregate the original failure and independent cleanup failure without changing unknown execution status or releasing unsafe compute.
3. Read diagnostic streams within existing bounds; record missing/partial/read-failed evidence explicitly rather than returning an unexplained empty tail.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove the native-to-deployment diagnostic handoff

1. Retain origin projection/reference before RPC; validate the existing selected field contract at build-composition.
2. Exercise native command failure plus cleanup failure and inspection failure through actual runner fixtures, then the deployment adapter.
3. Assert one terminal capture, origin reference and stable product status alongside positive useful message and negative source/credential canaries.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 455-A | Build command exits nonzero | Useful bounded build reason/exit/phase survives; candidate is not published. |
| 455-B | Build fails; destroy/cleanup also fails | Both causes retained with roles; primary not overwritten; compute remains uncertain. |
| 455-C | Inspection RPC rejects | Unknown observation carries retrievable cause, not a success-shaped absence. |
| 455-D | stderr/tail read rejects or truncates | Primary survives; evidence explicitly partial; no unbounded buffering. |
| 455-E | Real native/RPC crossing and ordinary success | Source occurrence/caller reference work without custom prototype dependence; success/cleanup unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/deployment-build-tooling.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/build-diagnostic.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.builds-native.config.ts tests/runtime/native/deployment-build.runtime.test.ts
```

Native proof uses the documented pinned Docker image; build it only when source/image changes require it. The integration owner `apps/platform/tests/integration/deployment-builder.integration.test.ts` covers affected persistence handoff. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves an owned build-origin failure and terminal deployment record with the same correlation and both causes where injected. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` for locating build evidence; architecture/testing only if the handoff or proof owner changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Build, inspection and cleanup causes remain available at their actual owner and caller.
- [ ] Cleanup cannot overwrite the primary error or falsely free uncertain compute.
- [ ] Restricted output remains bounded/private with explicit partial or unavailable evidence.
- [ ] Real native/RPC proof retains source identity and one correlated terminal capture.
- [ ] Success, exact-source publication gating and current retry outcomes are unchanged.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

