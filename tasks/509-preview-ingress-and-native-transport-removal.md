# Task 509 — Remove hosted preview ingress and native proxy transport

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 508. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Remove every externally reachable hosted-preview transport into Project compute.

## Why now / dependency

508 removes capability issuance and human APIs. The dedicated host handler, native HTTP/WebSocket forwarding and lifetime allocations must now disappear before the runtime is redesigned. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/architecture.md; docs/code-architecture.md; docs/configuration.md; docs/agent-interface.md; docs/external-dependency-research.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- apps/platform/src/{index,routing}.ts — preview host dispatch.
- apps/platform/src/sandbox/{preview-app,proxy,preview-embedding,preview-websocket,preview-lifetime}.ts — hosted transport and control cookies.
- apps/platform/src/sandbox/project-sandbox.ts — fetch/fetchPreviewObservation, socket handling and preview activity accounting.
- apps/platform/src/ide/preview-token.ts and packages/contracts/src/preview.ts — remaining verifier/host contracts after last ingress caller.
- apps/preview/src/index.ts — retire forwarding in concert with deletion of this deployment unit in 511.

**Known-good pattern:** Preserve private semantic/local role health access and existing owned process cancellation. ProjectSandbox remains the runtime boundary; do not expose a replacement generic port proxy.

## Engineering-quality gate and proof obligations

- Reachability → host dispatch and fixed-port native entry → no former preview request can read/wake/touch a Project after cutover.
- Shared native methods → enumerate semantic health, local verification and internal caller reachability before deleting any method named fetch.
- Runtime lifecycle → inspect actual websocket close/observer ownership; outstanding work is not settled by deleting a TypeScript type.
- Config → remove only preview connection/frame allocations and runtime timers whose consumers are gone; keep shared execution budgets and diagnostic redaction.
- Trust → customer code remains untrusted; removing a preview-specific header filter must not remove a shared control-plane/generated-app credential boundary.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete preview host dispatch, bootstrap token/cookie routes, HTTP/WebSocket transport, embedding response code, bridge/lifetime objects and preview-only activity bookkeeping. No localhost tunnel, public dev port, replacement URL or dormant proxy.
- Old hosts and HTTP upgrades must never fall through to another Project/API/production route. Keep canonical production dispatch routing unchanged.
- Do not remove semantic/internal health calls or agent-local browser access because they share low-level native transport. Trace each call and separate only genuinely shared retained functionality.
- Remove preview connection/frame quotas once no consumer remains; do not turn those limits into a new generic execution framework.
- No forced compute destruction or source overwrite for cleanup. A coherent worker rollout may close old preview sessions; explicit existing source preservation remains required for any runtime replacement.
- 511 deletes apps/preview and its deployment projection once Platform no longer forwards it. Intermediate commits are not separately deployed; no compatibility endpoint is introduced to make them deployable.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Hosted ingress and its native transport only, plus directly coupled exports/tests. File/exec/checkpoint coordination, private semantic transport, production Dispatch and source integrity are excluded.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Check pinned Cloudflare native Container fetch and WebSocket ownership/termination APIs and DO deployment behavior. Distinguish request cancellation, socket closure and process settlement; do not promise old in-flight requests are retroactively canceled. Start with https://developers.cloudflare.com/containers/api/durable-object-container/ and installed native types.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Delete hosted ingress and native preview callers

**Deliverable / implementation:** Trace platform host handling through preview app/proxy/native calls; remove the full path and its token verifier/host helpers once unused. Preserve private consumers explicitly. Adjust routers so stale hosts cannot select other paths.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run routing/private-boundary tests and real native internal/local callers; deleted-route absence must be observed before runtime work. Fix a red boundary before the next milestone.

### Milestone 2 — Remove socket/lifetime and policy residues

**Deliverable / implementation:** Remove native preview websocket admission, event handlers, lifetime/activity updates and dead quotas/config consumers. Migrate retained native assertions out of preview-only tests and delete obsolete fixtures.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Exercise native role/semantic/local-browser paths plus stale host/upgrade refusal; record remaining live-resource cleanup for 513. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Old signed URL/cookie or HMR reconnect arrives | No generated-app forwarding or workspace wake; no redirect to Live. |
| Deleted host resembles a valid production/API host | Strict host classification; never broaden fallback routing. |
| Shared native transport is used by semantic/local health | Retain the real private caller, without retaining hosted preview. |
| Old runtime/socket exists during rollout | Inventory and settle through supported ownership; no source-destructive blanket restart. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/preview-security.test.ts src/sandbox/preview-websocket.test.ts src/sandbox/preview-lifetime.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts
~~~

The preview tests are current assertion sources, not files that must survive removal. Keep route-absence and shared trust/native assertions at their retained owners; delete exclusive preview behavior tests. Record renamed selectors and prove genuine native retained calls.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] No Platform preview host/bootstrap/proxy/upgrade path reaches Project compute.
- [ ] Preview-only native socket/lifetime/activity/policy code is deleted without a replacement tunnel.
- [ ] Private semantic/health and local app/browser execution still work through owned boundaries.
- [ ] Stale hosts/tokens/cookies/upgrades cannot cross into another Project, API or Live route.
- [ ] Focused native/routing checks and fresh deterministic validation pass, with accurate docs and 513 cleanup handoff.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.
