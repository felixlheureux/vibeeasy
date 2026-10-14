# Task 508 — Remove preview APIs and public readiness contracts

**Status:** Complete locally, 2026-10-14; coherent hosted rollout remains 513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 507. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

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

- [x] Preview startup/navigation operations are absent from REST/BFF/discovery with no shim or fallback.
- [x] Status/ensure schemas and actual responses contain no preview capability/readiness/eligibility fields.
- [x] Status is non-waking, non-probing and preserves truthful source/compute/local role evidence.
- [x] Explicit local application startup and surviving Project authorization remain correct.
- [x] All actual clients/composition/docs are migrated, obsolete operations are deleted, and focused/fresh validation passes.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Implementation record — 2026-10-14

507 is complete locally; HEAD 6d405136 and its preserved working diff include fresh 32/32 acceptance. This task changes one coordinated API contract across shared schemas, IDE service/composition and REST/MCP/BFF adapters. Splitting these tightly coupled consumers would leave deleted fields/routes wired into supported clients; no compatibility mode is introduced.

Authoritative path: WorkspaceState/Ensure schemas → createIdeHttp/registerIdeMcpTools/dashboard worker → HeadlessIdeService/AdmittedIdeOperations → WorkspaceRuntime.inspect/ensure. Preserve authorization before runtime, lease-admitted mutations, default no-start, source/compute distinction and original observation errors. Passive status maps existing source/process evidence synchronously; no issuance, fetch, lease or activity mutation. PostgreSQL/source/coordination remain existing authorities. No new state/clock/config/retry; unknown mutation outcomes remain inspect-first. Returned source/browser/process data stays untrusted and bounded.

Caller inventory: 13 admitted-operation compositions (including the scripted AX harness) plus actual routes, MCP model text/manifest/instructions and dashboard BFF. Remove domain/Cloudflare human-start wrapper. Native receiver/startup implementation and its active-generation restriction have separate native proof callers; 509 owns their removal with native transport and migration of those assertions, avoiding a partial native/supervisor change here. 507's managed local browser test will use ordinary explicit ensure for the new role; source/auth assertions remain. Only verifier and ingress observation-marker helpers remain in production until 509; signing needed by those ingress tests becomes test-owned fixture data.

Research: installed Hono 4.13.8 / Zod 4.6.5, Node 24.19.0, pnpm 12.5.1. Official [Hono notFound](https://hono.dev/docs/api/hono#not-found) documents top-level fallback; installed hono-base.js confirms matching-method dispatch/HEAD handling and fallback. Current official docs also describe later APIs, so retain pinned 4.x behavior. [Zod objects](https://zod.dev/api#objects) documents unknown-key stripping and required keys; installed runtime schemas provide actual parsing proof. Use ordinary absent routes and required development-process evidence; delete preview schemas entirely. No old-server decoder. [Workers guidance](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) reviewed; no provider binding/API change, broad credential forwarding or new runtime configuration.

Validation plan: contracts and focused actual REST/BFF/MCP tests, real PostgreSQL authorization/state integration, affected types, then isolated native local auth after its direct caller migration and fresh full acceptance. Preserve mixed source/DB/lease/auth assertions while retiring preview-only capability/readiness behavior; record exact ownership/count changes. Heavy runners remain sequential. No hosted publication before 513.

Focused evidence: contracts 64/64; runtime/workspace/verifier/MCP 140/140; BFF 60/60; dashboard scoped summary/query 25/25; real PostgreSQL status/admission/hydration/edit/bounded-read 91/91. Platform/dashboard/Cloud tooling types pass. Removed three wrapper-exclusive unit cases, two issuer-only unit cases and ten external-probe cases; mixed ingress verifier/security cases remain. Existing workspace inspection tests now positively assert original cause propagation and incomplete-generation rejection. An initial expectation still described swallowed/cold behavior, and one nested Error matcher required objectContaining; these focused failures were test migration gaps, not runtime fixes or relaxed assertions.

Native acceptance question: does existing immutable App auth still retire/reuse roles through explicit ordinary ensure after deleting the human-start runtime wrapper, and does passive Basic source observation remain non-mutating across DO restart? Mocks cannot establish real process/native/D1 behavior. Target only the two named native cases using the unchanged cached image; existing deadlines and exact owned Project/container/browser cleanup. No native image/source authoring changes, no parallel heavy runner. Before the final full gate, validate these real boundaries and remove scratch logs after preserving evidence.

Remaining test-only cloud preview fixture retains one private wire expectation after the public schema deletion; it cannot make the removed API work. Task 512 owns its deletion and migration of mixed source/auth/recovery assertions. Production retains only actual ingress verifier/marker consumers for 509, with no token signer or status issuer/probe.

Native targeted acceptance passed 2/2 (3 unrelated Basic cases intentionally unselected), 124.23s suite/117.31s tests; 5 owned creations, zero residue, unchanged cached image sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a. The selected real paths prove ordinary ensure local auth and passive prepared-source/continuity observations across DO eviction; no new image or hosted acceptance is claimed.

Additional actual caller inventory found the scripted AX harness composition and project-discovery status assumptions. Remove its issuer/observer parameters and unused human-only runtime fixture method; discovery now checks local process evidence with no preview fields. Preserve content-only useful guidance and all unrelated source/ownership/continuation scenarios. HTTP framing tests retain ensure/exec/checkpoint/files; human preview-only cases retire in favor of registered-route absence. PostgreSQL modern/legacy MCP regression keeps exact selectors, ownership-ID hiding, explicit/default startup and denial-before-runtime, with a global fetch trap proving zero external status probes.

Final focused/affected acceptance before the fresh gate:

- All Platform unit tests: 63 files, 670/670, 8.96s. Baseline 694 → 670: 3 deleted human-runtime wrapper cases, 2 issuer-only cases, 10 external-probe cases, 8 human-start REST-only cases and 1 net preview-model case. Workspace inspection stays 58 cases with stronger original-cause/incomplete-generation assertions.
- REST framing 25/25; scripted AX + exact lane ownership 33/33; real PostgreSQL REST/modern/legacy MCP plus state 37/37 (25 + 12). The earlier 91-case focused integration selection preceded adding the fresh membership-revocation case, which passes in the 12-case state owner.
- Existing ide-preview owner declared 35 cases at HEAD; 12 state/auth/local-start/absence cases now live in ide-state.integration.test.ts. Exclusive capability/readiness/human-start assertions retire. Real reauthorization for surviving ensure/exec/checkpoint remains; two exclusive human-start admission cases and its extra matrix row retire.
- Fresh dashboard build and `corepack pnpm --filter @vibeeasy/control-panel test:workspace-ui`: four compiled 1280/320 light/dark contexts pass, zero mutations/iframes. No provider requests.
- Platform/dashboard/cloud type checks, docs, architecture and owned formatting pass. The AX guard initially required the old preview/saved/published wording; it now requires local checks/saved/published and forbids preview output keys while preserving its remaining guard/drift assertions. All 26 AX cases pass.

Observation correction required by this task: WorkspaceManager.inspect no longer swallows provider/JSON failures into cold state. It propagates the exact original cause; incomplete generation evidence fails through the one IDE state projection. No source repair, wake, lease, mutation or new state/config is introduced.

Fresh full-gate question: do all remaining package/build/type/integration consumers accept the coordinated breaking schema removal? Focused actual transports, PostgreSQL, native paths and compiled dashboard are green; none alone proves every caller. Run `corepack pnpm check` alone after all owned native/browser cleanup; required uncached repository acceptance owns its ordinary temporary fixtures. CI remains workflow_dispatch-only; no hosted claim. Exact scratch evidence is summarized here and removed before final acceptance.

First fresh gate: 31/32 tasks passed in 3m47.873s; all behavioral/build/type tasks were green (670 Platform unit, 512 PostgreSQL integration, 97 ordinary worker + 13 managed App worker, 360 dashboard and 363 root cases). Final static lint found only a shortened native App type line requiring reformatting and the native network fixture's moved signing-helper import ordering. Corrected exactly those two formatting-only diffs. Full `corepack pnpm check:static` now passes, including conventions, architecture, lint, docs, config scan and Sandbox parity; existing warnings unchanged. No runtime/test assertions changed and native proof remains applicable. Fresh acceptance repeats only because the required clean candidate must pass the whole gate; no unexplained expensive retry or provider replay.

## Completion report — 2026-10-14

**Implemented:** Deleted preview-start/preview-url REST/BFF routes and service methods, navigation/eligibility/readiness schemas and exports, capability signer/issuer/composition, external status observer, and the IDE/Cloudflare human-start runtime wrapper. State and ensure share required source/process contracts and one synchronous projection. Native inspection preserves original failures; incomplete generation observations fail unavailable instead of becoming cold. MCP manifest/discovery/model content/instructions, supported dashboard clients and scripted AX use local source/process evidence and confirmed Live guidance.

**Engineering evidence:** Existing Projects authorization, fresh post-admission database scopes, Project leases, source/checkpoint/DB recovery, bounded exec/image/process operations and default no-start remain authoritative. Passive state never takes a lease, writes activity, issues credentials, probes externally, hydrates or starts roles. Actual registered API and BFF return ordinary 404 for both removed operations with GET/POST and anonymous/cookie/bearer/mixed/foreign framing, without auth/provider/compute forwarding. No aliases, 410 handlers, runtime knobs, older-server preview parser or mutation fallback. Native retained transport/verifier consumers stay with 509, not a public compatibility path.

**Research:** Hono 4.13.8 / Zod 4.6.5 official and installed dispatch/parser behavior recorded above; actual registered routes and real SDK/schema tests prove the relied-on behavior. Workers guidance reviewed. No external provider protocol change or hosted observation was invented.

**Tests:** HEAD 6d405136 plus preserved working diff, Node24.19.0/pnpm12.5.1. Selectors from repository root:

- `corepack pnpm --filter @vibeeasy/contracts test`: 64/64.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/runtime.test.ts src/sandbox/workspace.test.ts src/ide/preview-token.test.ts src/sandbox/preview-security.test.ts src/mcp/tools.test.ts`: 140/140; modern/legacy actual HTTP discovery/calls included.
- Same unit runner, `src/ide/http.test.ts`: 25/25. Full Platform unit package: 63 files/670 tests.
- `corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/worker.test.ts`: 60/60; overview/query selectors 25/25.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/ide-state.integration.test.ts tests/integration/ide-admission.integration.test.ts tests/integration/sandbox-hydration.integration.test.ts tests/integration/ide-edit.integration.test.ts tests/integration/ide-bounded-reads.integration.test.ts`: initial 91/91; added membership revocation then passed in the final 12-case state owner.
- Same integration runner, `tests/integration/mcp-contract-regression.integration.test.ts tests/integration/ide-state.integration.test.ts`: 37/37; real PostgreSQL/REST/modern+legacy SDK parity and authorization.
- `corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts tests/test-lanes.test.ts`: 33/33, including complete deterministic AX corpus and strict drift guard.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/local-app-auth.runtime.test.ts tests/runtime/native/basic-template.runtime.test.ts -t 'replaces a prior-origin|observes prepared source without a dev role'`: 2/2 selected; 3 unrelated Basic cases skipped by explicit selector, not claimed passed. 124.23s, five owned creations, zero residue.
- Fresh dashboard build + `corepack pnpm --filter @vibeeasy/control-panel test:workspace-ui`: desktop/mobile light/dark four contexts passed with no mutations/iframes. Browser/server cleanup settled.
- Complete static gate and affected Platform/dashboard/cloud/tooling type checks pass. Final fresh **`corepack pnpm check`: 32/32 successful, zero cache, 3m48.132s**. Includes 670 Platform unit, 512 PostgreSQL integration, 97 Platform worker + 13 real App auth, 360 dashboard, 363 root cases and required build/static/type checks. No heavy native/browser/full gates overlapped.

**Failure/recovery evidence:** Original native exceptions survive by identity, and incomplete-generation evidence cannot become a successful cold response. Real membership revocation denies the next read before runtime. Focused migration failures were stale swallowed-error expectations, one nested Error matcher and an old AX required concept; all corrected to the new contract with stronger cause/removed-field assertions. First full gate passed 31/32 tasks and found only formatting/import-order errors in two native fixtures; exact formatting fixes and the full static gate preceded fresh 32/32 acceptance. No assertion weakening, changed timeout, retry/cap adjustment, source overwrite or unknown-effect replay.

**Provider/cloud/AX evidence:** Actual local PostgreSQL, workerd, unchanged immutable App/D1, cached native image and Chromium. All scripted AX cases pass. No cloud/hosted rollout or provider resource deletion; CI remains manual-only.

**Docs impact:** Agent interface owns the new required source/process result and local/Live workflow; architecture/code architecture describe removed API/composition and failure propagation; configuration removes the external status probe; frontend/testing describe actual supported callers and assertion owners.

**Deviations from task:** Native-only receiver/active-generation machinery remains until 509 removes it with native transport; the domain/Cloudflare runtime wrapper is gone now, and 507's local browser fixture uses ordinary explicit ensure. Old ingress verification uses test-owned signing fixtures, with no production token signer. The old cloud DashboardPreview fixture keeps a private test-only wire expectation until 512 deletes/migrates its mixed suite; no public schema, supported caller or compatibility output remains. These handoffs are explicit in 509/parent505.

**Follow-ups intentionally not done:** 509 native ingress/verifier/marker/active-start removal; 510 immutable template simplification; 511 deployment/config retirement; 512 cloud/local mixed-suite migration; 513 matched coherent hosted publication. Production routing and source redesign are untouched.

**Debug residues:** Exact task508 scratch logs removed after recording bounded failure/result evidence. Native/browser resources are settled; no screenshots, temporary code/probes, bypasses, widened clocks or debug configuration remain. Permanent state tests/projection and temporary-to-509 signing fixture are intentional regression owners. Legacy test-only preview fixture is assigned to 512, not an unresolved debug resource. Unrelated 452/506/507 work remains preserved.
