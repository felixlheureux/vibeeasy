# Task 508 — Remove preview APIs and public readiness contracts

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 507. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Remove hosted-preview operations and readiness fields from the authoritative API/service contracts.

## Why now / dependency

After 506 removes human callers and 507 removes auth dependence, preview-start/preview-url, capability issuance and external status probing can be deleted rather than adapted to the new runtime owner. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/agent-interface.md; docs/code-architecture.md; docs/control-panel-frontend.md; docs/configuration.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- packages/contracts/src/{workspace,preview,index}.ts — shared preview DTOs, readiness fields and exports; retain host helpers until 509 removes ingress.
- apps/platform/src/ide/{http,service,admitted-operations,runtime,preview-token,preview-readiness}.ts — actual routes, issuer injection and status service.
- apps/platform/src/sandbox/{ide-service,ide-runtime,preview-readiness,workspace}.ts — producer/composition and active-only startup port.
- apps/control-panel/src/worker.ts and features/projects/{api,queries,readiness}.ts — human BFF and shared-schema consumers.
- Actual MCP registration/model-text/discovery and REST rendering owners — enumerate before editing.

**Known-good pattern:** Retain ordinary Project authorization, non-waking workspace inspection, explicit agent-local ensure/start and canonical shared schema parsing.

## Engineering-quality gate and proof obligations

- Contract → workspace schema, every producer/consumer and actual route registration → removed fields absent on wire and removed endpoints reach normal not-found before compute access.
- Authority → HeadlessIdeService/admitted operations → keep ownership/auth for surviving source/process/image operations; no alternate transport logic.
- Observation → workspace/source/process evidence → no external fetch, capability generation or activity touch from status.
- BFF/state → canonical parsed result and scoped queries → no optional old-server preview fields, fallback decoder or cached URL path.
- No new configuration value; remove preview-specific schemas/config consumers only when their last caller is gone.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete preview-start and preview-url REST/BFF routes and their service methods; no deprecated alias, redirect, no-op success, 410 compatibility handler or flag. Normal router not-found is sufficient.
- Remove preview and preview_start output fields, preview navigation schemas and capability issuance from workspace status/ensure and public client types. Do not retain optional legacy fields or fallback parsers.
- Keep truthful compute/source/development-process observations. Missing dev process does not mean missing source; observation error must not be rewritten as cold. Preserve 452 and existing diagnostic work.
- Keep workspace.ensure start_development_process:false by default and explicit local startup support. Remove only active-only human-preview startup ports after actual caller enumeration.
- Delete preview token issuance and external readiness owners after ingress verification dependencies have been transferred to 509; if verifier code is still used by ingress, leave only that real consumer until 509. No dead compatibility code at the end of the series.
- Update actual MCP instructions/examples now to return source/process evidence and confirmed Live links, never external preview state.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

One coordinated public contract removal across contracts, IDE service/transport and dashboard BFF consumers. Native ingress is 509; no command admission redesign or autosave implementation here. Re-run task sizing against actual caller count; split an unexpectedly broad migration before coding instead of weakening validation.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Inspect pinned Hono not-found/method dispatch and Zod result parsing where removal changes wire behavior; use installed definitions and official docs. This is an intentional breaking feature removal, not a negotiated old-client mode.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Remove public operations and callers

**Deliverable / implementation:** Inventory actual routes and schema exports; remove BFF/REST startup/navigation routes, service operations and now-unused human authorization helpers without touching shared session guards. Migrate all source/status consumers atomically in the same diff.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Exercise actual registered routes with normal/foreign/mixed credentials; prove no deleted path invokes runtime even when stale requests arrive. Fix a red boundary before the next milestone.

### Milestone 2 — Remove preview observations and composition

**Deliverable / implementation:** Delete status probing, issuer dependencies and old-server compatibility fields. Retain source/compute/local role observations and update discovery/models/client decoding. Reconcile the current runtime interface and dead human-start port.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run shared contract plus real REST/MCP/BFF status tests and no-wake/no-external-probe assertions; preserve meaningful source/auth failure cases. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Stale preview route call, with any credentials | Ordinary absent-route result; no issuance, launch, hydration or forwarding. |
| Workspace cold or role stopped | Truthful retained observation with no preview field, fetch or mutation. |
| Runtime observation fails | Existing safe unknown/error evidence, never fabricated cold. |
| Old dashboard/client expects preview metadata | No compatibility output; coordinated release updates supported clients. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/ide-preview.integration.test.ts
corepack pnpm --filter @vibeeasy/control-panel test
~~~

The existing ide-preview integration file is a migration starting owner: move surviving status/auth assertions to their real owner and delete the obsolete file when empty. Record the actual replacement selector and nonzero discovery. Boundary tests must execute route/service/schema behavior, not merely search imports.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] Preview startup/navigation operations are absent from REST/BFF/discovery with no shim or fallback.
- [ ] Status/ensure schemas and actual responses contain no preview capability/readiness/eligibility fields.
- [ ] Status is non-waking, non-probing and preserves truthful source/compute/local role evidence.
- [ ] Explicit local application startup and surviving Project authorization remain correct.
- [ ] All actual clients/composition/docs are migrated, obsolete operations are deleted, and focused/fresh validation passes.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.
