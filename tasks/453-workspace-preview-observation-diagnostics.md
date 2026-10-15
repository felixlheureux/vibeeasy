# Task 453 — Diagnose Workspace Observation Failures

**Status:** Planned, revised 2026-10-14. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md).
**Predecessor:** 452 and 513's completed development preview-resource retirement. **Next by explicit human direction, 2026-10-14:** 513's retained-product acceptance is suspended; its [handoff](513-preview-removal-development-acceptance.md#suspended-handoff--2026-10-14) remains incomplete and requires explicit resume. Proceeding with 453 does not certify 513. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md).

## Task-size and engineering-quality gate

One outcome, two milestones: preserve useful failure evidence in non-waking workspace/source/local-role observation. [505](505-hosted-preview-removal-plan.md) removes hosted preview first; no proxy, iframe, external readiness or preview-start diagnostics belong here. Do not edit 452 or reopen completed 448/451. Follow TEMPLATE.md and docs/task-authoring.md.

**Authority/pattern:** actual status service → non-waking runtime observation → native result/cause → canonical public state and protected capture. Reuse capture-once evidence and safe error contracts.
**State/trust:** unknown observation is not cold/missing-source proof. Customer logs/argv remain untrusted and secret-redacted. A returned observation value can bypass thrown-error handlers; preserve evidence at the first loss point.
**Configuration/rules:** current operation bounds and public workspace contracts retain their owners. Actual REST/MCP schemas, consumer handling and native cause propagation require observable proof, not import checks. No UI redesign or new telemetry system.

## Goal and dependency

Make failed workspace/source/local-process observation diagnosable without waking compute or pretending observation failure means a stopped workspace. Preserve current known-good code from 452 and 508; 498 later owns the broader independent-observation redesign.

## Required context and current implementation

Read AGENTS.md, docs/README.md, docs/{debugging,testing,architecture,agent-interface,configuration,external-dependency-research}.md, parent 449, 505/508 evidence and TEMPLATE.md. Inspect current:
- apps/platform/src/sandbox/workspace.ts — inspect catches and state shaping.
- apps/platform/src/sandbox/ide-runtime.ts — observation interpretation.
- apps/platform/src/sandbox/project-sandbox.ts and native process identity/role inspection.
- apps/platform/src/ide/admitted-operations.ts and actual REST/MCP status renderers.

Paths are starting owners. Deleted preview-readiness/proxy files are not dependencies to restore.

## Locked decisions, open choices and scope

Preserve original cause/type/phase at the owning native/observation boundary, with one correlated capture and bounded useful public explanation. Expected inactive/missing-role/application-not-listening states stay quiet. A genuine native/provider inspection exception stays unknown/error and cannot trigger hydration/restart or saved-source overwrite. Shared consumers must not invent stopped/cold success.

Choose exact small helper/extraction and focused test placement after inspecting 508. Only these observation owners and directly coupled schemas/tests/docs may change. No execution/recovery redesign, new status service, timeout change, preview transport or optional-role startup.

## External research

Inspect the exact installed Sandbox/Container observation types and native RPC error transport. Verify whether each observation is non-waking and what process evidence establishes state; no method-name assumption. Record pin, official source/type, guarantee versus observation and implementation consequence. Follow docs/debugging.md before any expensive reproduction.

## Implementation playbook

### Milestone 1 — Preserve evidence at the observation loss point

Trace failed native transport, process identity reads and catches returning observation values. Retain the original useful cause/phase and diagnostic reference before lossy result mapping. Distinguish ordinary not-running from unavailable evidence. Use existing capture/redaction, not a wrapper per layer.

**Validate:** focused injected native/provider failure retains distinctive nonsecret cause plus phase; inert secret canaries are excluded; ordinary inactive observation is not a defect.

### Milestone 2 — Reconcile service and consumer truth

Carry unknown/error through actual status service/schema/REST/MCP consumers. Retain source/process distinctions delivered by 508, and remove cold-shaped failure fallback only at this owner. Verify no observation issues external HTTP requests, touches user activity, acquires a preview capability or starts compute/roles.

**Validate:** actual status routes/serializers plus the existing native harness cover cold, active-without-role and failed-inspection cases. Keep source operations repairable under current semantics; do not claim 496/498 are already implemented.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Native/provider observation rejects | Useful protected cause/phase and safe unknown/error; no automatic recovery mutation. |
| Process identity read/parse fails | Distinct evidence; not fabricated stopped state or empty-success logs. |
| Compute legitimately cold / role absent | Truthful expected state; no defect spam or wake. |
| Diagnostic sink fails | Preserve primary observation failure and existing alternate capture policy. |

## Tests and verification ladder

Inspect current package selectors and use:
~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/runtime.test.ts src/sandbox/native-error.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
~~~
Focused proof during debugging; fresh full gate on final clean candidate. Confirm nonzero discovery. 470 retrieves matching hosted observation failure evidence; 513's removal proof is separate. No cloud customer replay or artificial OOM/CPU outage.

## Documentation impact

Update docs/architecture.md and docs/agent-interface.md only for implemented observation semantics; docs/debugging.md if its failure guidance changes. Do not describe 498's future model as deployed.

## Acceptance criteria

- [ ] Failed observations retain useful cause/phase/correlation at the actual loss point with targeted redaction.
- [ ] Unknown/error never becomes cold/stopped/empty success; expected inactive state stays quiet.
- [ ] Status remains non-waking/non-mutating, without external preview probes or removed metadata.
- [ ] Actual service/schema/native boundaries and sink-failure handling have focused evidence.
- [ ] Fresh required checks, current docs and exact 470 hosted handoff are recorded.

## Stop condition and completion report

Stop at observation diagnostic fidelity; no preview work, command recovery redesign or unrelated refactor. Use TEMPLATE.md completion fields, actual pins/commands/results and debug-residue report. Unavailable hosted evidence is pending, never passed.
