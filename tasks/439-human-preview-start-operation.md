# Task 439 — Expose Human Preview Startup Without Workspace Wake Authority

**Status:** Queued — 2026-10-12. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [438](438-active-only-preview-runtime.md). **Next:** [440](440-dashboard-preview-start-flow.md).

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

- [ ] One canonical human-only preview-start action starts/reuses the app exclusively through 438.
- [ ] Missing/wrong human authority and Project access are denied before runtime effects, including OAuth-only callers.
- [ ] Inactive/stale/racing requests cannot wake, hydrate or recover a workspace.
- [ ] Success requires real readiness and returns only a private validated navigation result; status remains non-mutating.
- [ ] Concurrent/unknown/canceled requests preserve one role and existing inspect-first/source/lease rules.
- [ ] Actual HTTP/service/integration proof, safe output/privacy, fresh deterministic gate and docs match the new contract.

## Stop / report

Stop at the authorized operation. No dashboard UI, new MCP preview tool, recovery workflow or job framework. Report TEMPLATE fields, exact route/service/runtime ownership, auth/duplicate/uncertain cases, config ownership, old-consumer migration inventory, unrun hosted proof and debug residues.
