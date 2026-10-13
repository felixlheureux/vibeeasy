# Task 439 — Expose Human Preview Startup Without Workspace Wake Authority

**Status:** Complete locally — 2026-10-13; no rollout. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [438](438-active-only-preview-runtime.md). **Next:** [440](440-dashboard-preview-start-flow.md).

## Task-size gate

One outcome: one human-authorized preview-start request uses the active-only runtime and returns navigation only after readiness. Two milestones across shared contract/HTTP boundary and the existing application service.438 owns native implementation;440 owns UI.

Target one reviewable PR of roughly 30–90 minutes of focused human-equivalent implementation, normally a few hundred changed implementation lines. If the actual native/consumer work exceeds that boundary, split before coding; do not enlarge this task or alter in-flight scope.

## Engineering-quality gate

**A/B — authoritative path:** proposed POST /projects/:projectId/workspace/preview-start → existing human cookie admission + shared input → HeadlessIdeService/AdmittedIdeOperations → Project lease/revalidation →438 runtime port → current preview readiness/issuer. Reuse preview-url's independent human session verification and existing same-origin BFF forwarding.

**C — state/races:** UI eligibility is advisory. Reauthorize after waiting for admission and inspect current generation/source state before effects. One serialized managed role is the authority, not an in-memory pending button. Lost responses never authorize automatic restart/replay. Cancellation after admission does not mean rollback.

**D — trust:** OAuth/MCP authorization alone cannot call this human action; reject before runtime access. Preserve same-origin/CSRF requirements, Project ownership, exact scoped capability/CSP/cookies, no-store and safe errors. No capability in Query cache, telemetry or long-lived storage.

**E/F — limits:** reuse current runtime readiness observation, token lifetime and operation deadline owners. No generic long-running job table, fabricated operation handle, timeout increase or new environment configuration.438 is the only startup path.

**G — owner/proof:** contracts/workspace.ts owns schema-derived input/result used by server and client; actual HTTP decoder and output parse prove it. Human session + ProjectsService → cross-user/Project/OAuth denial; service/lease → concurrent and stale eligibility; existing BFF → real same-origin framing. No form/UI task.

## Goal / context / current behavior

Read root AGENTS.md, docs/README.md, architecture.md, agent-interface.md, code-architecture.md, control-panel-frontend.md preview trust sections, testing.md, debugging.md, parent 435,438 result and TEMPLATE.md. Inspect contracts/workspace.ts, ide/{http,service,admitted-operations,preview-token,preview-readiness}.ts, existing dashboard BFF forwarding and ide HTTP/preview integration tests.

Current preview-url is observation/navigation-only and cannot start a missing dev process. Do not silently turn it into a mutation while older clients automatically POST it on readiness. Introduce the explicit preview-start route; keep the old route navigation-only during cutover.440 migrates/removes its viewer consumer; remove any unused endpoint only after actual consumer inventory.

## Locked behavior / scope

The input selects one Project and grants no wake override, process command, port or recovery option. Successful output is the existing kind of private navigation capability, issued only after the active-only start/reuse and real app/preview readiness. Keep actual state versus failure/unknown results explicit and bounded.

Use the existing admission pattern without recording a false new-workspace activation for rejected inactive attempts. No SQL transaction across lease wait/provider work. The action may extend normal activity of already-active compute under existing policy; it never creates a workspace. Ordinary GET status remains observation-only.

Inactive before/after admission → safe unavailable; source fence → existing inspect-first error; app startup failure → bounded safe error and normal status/log inspection; uncertain completion → outcome_unknown with inspect_first, no client/server automatic retry. Do not reset fences, use ordinary ensure as fallback or issue a URL to mask failed readiness.

Existing authenticated preview ingress/HEAD/HMR forwarding must remain non-waking, including stale capabilities after compute stops. The public action remains human-only and is absent from MCP discovery. Agent-local start from437 is independent and receives no navigation authority.

## Implementation playbook

### Milestone 1 — shared schema and central admitted operation

Add canonical input/result and the human route, independently verify session and Project authority, and delegate to the existing application service. Revalidate under Project coordination, invoke438, check readiness and return parsed private capability. Preserve the old navigation route's non-mutating semantics during migration.

### Milestone 2 — actual auth/concurrency/error proof

Use existing HTTP and PostgreSQL/service fixtures for wrong/missing human session, OAuth-only request, wrong Project, active/no-server success, inactive refusal and a workspace stopping while admission waits. Prove concurrent calls reuse one role and uncertain responses do not automatically replay. Confirm BFF routes/schema consumers and safe no-store error shaping. Update implemented architecture/agent-interface human boundary docs.

## Failure/recovery / verification

A returned unknown result has no implied pending operation unless a real handle exists. Inspect the ordinary status/process/log evidence. A later explicit user attempt may only converge after existing settlement rules admit it. Stale preview navigation/HTTP/WebSocket traffic must not wake compute.

From repository root, run corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/ide/http.test.ts and actual affected auth/preview tests; then corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/ide-preview.integration.test.ts with documented local PostgreSQL prerequisites. Confirm selectors, preserve existing trust negatives, run affected contract/type/architecture/docs checks and fresh corepack pnpm check.434 owns hosted human startup.

## Acceptance criteria

- [x] One canonical human-only preview-start action starts/reuses the app exclusively through 438.
- [x] Missing/wrong human authority and Project access are denied before runtime effects, including OAuth-only callers.
- [x] Inactive/stale/racing requests cannot wake, hydrate or recover a workspace.
- [x] Success requires real readiness and returns only a private validated navigation result; status remains non-mutating.
- [x] Concurrent/unknown/canceled requests preserve one role and existing inspect-first/source/lease rules.
- [x] Actual HTTP/service/integration proof, safe output/privacy, fresh deterministic gate and docs match the new contract.

## Stop / report

Stop at the authorized operation. No dashboard UI, new MCP preview tool, recovery workflow or job framework. Report TEMPLATE fields, exact route/service/runtime ownership, auth/duplicate/uncertain cases, config ownership, old-consumer migration inventory, unrun hosted proof and debug residues.

## Execution notes — 2026-10-13

Docs impact: architecture.md + agent-interface.md + code-architecture.md + control-panel-frontend.md + testing.md. Configuration ownership reviewed: no new timing, retry, token or environment coordinate; native startup and preview observation retain their existing owners. HTTP/BFF reuse the existing whole-file byte ceiling for bounded JSON framing; strict schemas reject runtime overrides.

Expected: human-only startup through the active-only port, with navigation after readiness and no false activation. Candidate base: main `7ffc7ee4` (Task438); initial checkout clean. Authoritative path: preview-start HTTP/BFF → HeadlessIdeService admission (no development marking) → AdmittedIdeOperations → existing active-only runtime → preview observer/issuer. PostgreSQL remains business truth; one Project lease and native physical-generation restriction own concurrency. Caller/guest input cannot grant runtime authority. No transaction spans provider calls; no mutation retry or new operation identity.

Research: checked [Cloudflare Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and [direct Durable Object Container API](https://developers.cloudflare.com/containers/api/durable-object-container/); native exec does not start stopped compute, and request data must stay invocation-local. Pinned existing Sandbox1.0.0/Wrangler4.147.0 and the implemented438 port remain unchanged. The native provider graph is reused, not reimplemented.

First focused evidence: HTTP33/33, BFF60/60 and typechecks passed. The first PostgreSQL attempt failed before tests because sandbox access to the local Docker socket was denied; actual `docker info` confirmed permission denial. Retrying with approved local Docker access passed preview35/35. No timeout or fixture change was made to address that environment failure; no customer/provider resource touched.

Acceptance run question: does the complete clean candidate preserve the repository's deterministic architecture/auth/preview/database/contracts gates? New evidence is focused HTTP/BFF/real PostgreSQL correctness, including startup/refusal/readiness and admission completion. Cheaper focused proof cannot establish unaffected aggregate checks. Target is local repository `corepack pnpm check` (fresh uncached graph); no deploy/cloud/reset. Existing harnesses own exact local container/DB/workerd cleanup; temporary task logs are removed after redacted result recording. Hosted rollout and UI remain434/440.

Debug record: final diff inspection found a mechanical edit had added two startup-schema arguments to the retained requestPreviewUrl call (first failing boundary: client call framing, before deployment). The first broad gate was deliberately interrupted at16/20 tasks, zero cached; it is not acceptance evidence. Hypothesis: restoring the old five-argument call preserves old navigation and type safety. Correction is limited to that call. Next experiment: both preview API client functions, BFF and control-panel typecheck; then fresh full acceptance. No runtime/provider/auth/cookie clock changes. Existing local fixture owners settled on interruption; no admitted cloud work exists.

## Completion report — 2026-10-13

Implemented: `POST /projects/:projectId/workspace/preview-start` (under the existing `/v1` REST prefix), matching same-origin dashboard BFF and uncached feature-local client. Shared strict input/HTTPS result schemas are used by actual decoders/parsers. The old preview-url viewer is retained, navigation-only; no UI was changed.

Engineering evidence:
- Authoritative path reused: independent human session → HeadlessIdeService pre/post-lease Project authorization and fresh DB scopes → AdmittedIdeOperations →438 active-only startup → existing readiness/issuer → normal lease-completion gate.
- Invariants/atomicity/concurrency: one Project lease spans source metadata selection/start/readiness; native generation admission owns physical no-wake and role convergence. No SQL transaction spans provider work. Rejected inactive attempts do not mark development history, mutable activity or PostgreSQL last activity; success may touch normal activity.
- Config/constant ownership: existing operation/readiness/token budgets and shared JSON byte ceiling, no new timeout/environment/retention setting.
- Contract/frontend/developer proof: HTTP/shared schema parsing, cookie-only BFF framing, one uncached client request and preserved legacy preview call; canonical safe errors/private output; type/architecture/docs gates.
- Shortcuts avoided: no wake-capable ensure fallback, hydration, source reset, new coordinator/job framework, fabricated handle, mutation replay or new MCP tool.

Research: official Cloudflare direct Container exec/running/readiness and Workers best-practices references linked above, plus pinned repository438 startup implementation and Sandbox1.0.0/Wrangler4.147.0 configuration/types. Documented exec does not start stopped compute and running does not establish app readiness; implementation preserves the existing native aggregate/generation guard and both local/external readiness. No provider mechanism changed.

Tests: focused Platform HTTP/lease/preview125/125; BFF and both preview client paths64/64; real PostgreSQL preview/admission60/60. Control-panel/Platform typechecks, architecture and docs checks passed. Fresh final `corepack pnpm check`:32/32 tasks, zero cached,5m46.77s; Platform unit647/647, PostgreSQL524/524 and Worker85/85 passed within that gate. Earlier Docker sandbox preflight failure and interrupted16/20 gate remain recorded above, not passes.

Failure/recovery evidence: actual human HTTP negatives (anonymous, OAuth/mixed/empty Authorization, revoked session, origin/fetch metadata), wrong membership, inactive refusal and unchanged history/activity; service/real PostgreSQL stop/revocation/archival after wait, concurrent serialized startup, source fences and readiness unavailable/unknown without replay. Independent DB scopes plus actual coordinator client prove cancellation after grant and refused lease completion without startup replay. Actual BFF/client lost responses require inspect-first. Physical role/generation/source/D1 proof is retained438 evidence; port doubles are not new native/cloud proof.

Provider/cloud/AX evidence: no rollout or new hosted/assistant-host claim.434 owns matching hosted startup, native verification/image use, iframe/HMR and drain acceptance. MCP inventory and agent paths are unchanged; existing scripted AX/contract regressions passed within the full gate.

Docs impact: updated architecture.md, agent-interface.md, code-architecture.md, control-panel-frontend.md and testing.md for implemented human admission/client/verification ownership; reviewed configuration.md with no new runtime settings.

Deviations from task: none in product scope. Initial sandbox-only Docker denial required approved local runtime access. One mechanical retained-client edit was corrected before fresh acceptance; no test/trust/timeout weakening.

Follow-ups intentionally not done:440 click-driven viewer migration;434 hosted rollout/acceptance. Consumer inventory: `features/projects/api.ts::requestPreviewUrl` remains used by the existing preview-open viewer; retain preview-url until440 migrates it and inventories other test/cloud consumers. No endpoint retirement, UI, customer Project experiment or protected incident mutation.

Debug-residue cleanup: no temporary product probes, logs, bypasses or debug configuration added. Exact local PostgreSQL/workerd fixture cleanup passed; six task-owned temporary logs are removed after this redacted evidence record. Final tracked/untracked diff review retains only intended implementation/tests/docs/task records. Clean focused regression and final docs/diff checks are recorded below.

Clean-candidate verification after debug-log removal: BFF/client64/64 and actual HTTP33/33 passed; final docs check and git diff whitespace check passed. The two clean-run logs were then removed by exact path. No intentionally retained or unresolved debug residue; only intended source/tests/docs/task changes remain.
