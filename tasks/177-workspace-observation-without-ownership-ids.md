# Task 177 — Workspace Observations Without Ownership IDs

**Priority:** P1 — after [176](176-project-create-automatic-workspace.md), before final MCP usability verification.
**Branch:** `fix-gemini-mcp-auth`.

## Goal / size gate

`workspace.status` and `workspace.ensure` describe the selected Project's development state without exposing a second ownership selector that the caller does not use.

One response-contract migration across shared schemas, the IDE service and existing consumers. Two milestones. Follow [TEMPLATE.md](TEMPLATE.md), root AGENTS, the documentation contract, [agent interface](../docs/agent-interface.md), [code architecture](../docs/code-architecture.md) and [testing](../docs/testing.md). Preserve Auth work, Task 175 and completed task records.

## Reviewed evidence / current owners

At `7d8c4ee01b337def55c0318e83a3cc57b2f99e85`:

- `packages/contracts/src/workspace.ts` requires `workspace.workspace_id` in both state and ensure results.
- `HeadlessIdeService.state/ensure` in `apps/platform/src/ide/service.ts` populate it with `formatWorkspaceId(project.workspaceId)`: it is the account's ownership workspace, not a new per-Project browser/compute handle.
- All registered workspace/code/browser inputs select by `project_id`; none needs that result identifier. Multiple Projects can return the same ownership ID under a field labelled development workspace.
- The control-panel parses shared workspace results; old deployed consumers may still require the field. Source sharing alone does not synchronize deployments.

This is unnecessary, potentially confusing public data, not evidence of a credential leak. Task 176 removes the creation override independently; it must not wait for this response migration.

## Intended public shape

Retain the existing nesting/status vocabulary and preview semantics:

```json
{ "workspace": { "status": "cold" } }
```

```json
{ "workspace": { "status": "ready" }, "preview_url": "<fresh validated preview capability>" }
```

No replacement `sandbox_id`, runtime ID, browser session ID, account selector or redundant new Project handle. The caller already supplies `project_id`. Keep internal workspace IDs and private permitted diagnostics where they serve ownership/quotas; no database migration or broad search-and-replace.

## Scope / owner-proof map

| Boundary | Owner / evidence |
| --- | --- |
| Public result semantics | Shared `WorkspaceStateSchema` / `WorkspaceEnsureResultSchema`; no ownership ID in actual REST/MCP output or outputSchema |
| Authorized runtime observation | IDE service and existing runtime adapter; status remains read-only/no wake |
| Preview preparation | Existing ensure/preview issuer; correct Project capability, no startup or D1 changes |
| Consumer compatibility | Control-panel shared-schema consumers and fixtures; old/new server result compatibility during consumer-first rollout |

Expected changes: shared workspace schema/type, IDE public result mapping, focused IDE/HTTP/MCP tests and affected control-panel fixtures. May change directly affected documented examples/type consumers. Do not change statuses, cookies, preview issuance, checkpoint/runtime lifecycle, ownership persistence or canonical error codes.

## Milestone 1 — Consumer-compatible result simplification

Search all actual consumers of these shared results first. Change the canonical contract to stop requiring or advertising the ownership field, then update consumers to derive selection from their existing Project context. Keep compatible parsing of an older server that still sends the extra field during rollout; do not break the dashboard merely to make output schemas strict. Use one canonical next contract, not a permanent family of almost-identical DTOs.

Document the rollout: compatible control-panel/client consumers first, then Platform public projection/schema removal, then refresh hosted tool discovery. A bundled source change is insufficient evidence of a safe deployment order. Record compatibility/version implications using existing repository mechanisms; do not invent a contract-version system.

**Gate:** new consumers accept old and new response shapes without using ownership IDs, and source/client types no longer require the field.

## Milestone 2 — Remove server emission and prove semantics

Remove `workspace_id` from the two public service results and thereby their shared REST/MCP surface. Do not remove internal `workspaceId` needed by repository resolution, coordinator diagnostics or quota logic. Avoid duplicating result shaping inside the MCP adapter.

Prove through existing integration and actual SDK handler tests:

- status/ensure output schemas and wire results omit ownership/provider/runtime identifiers;
- two Projects under one account remain distinct through explicit Project selection and preview hosts;
- status observes without starting compute; ensure still invokes the same preparation path and returns a fresh authorized preview;
- another account's Project still fails authorization before provider access;
- control-panel status/preview journeys remain valid with simplified results and tolerate older extra fields only during compatibility rollout;
- error results retain canonical safe code/retry/next-action behavior.

Reuse fixtures/real DB/runtime tiers where they prove ownership; mocks of the MCP adapter are not deployment proof. Test unknown fields in observations separately from Task 176's deliberately rejected creation selectors—input and output compatibility have different consequences.

## Verification / documentation

Run focused affected contracts/IDE/MCP/control-panel tests, package typechecks and builds, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, and normal `corepack pnpm check`. Use existing browser/backend proof when changing the consumer. An authorized deployed smoke must record consumer/producer releases and tool discovery; unavailable cloud access remains explicitly unverified, not a pass.

Update active agent/API/frontend guidance only where the implemented response contract changes. Keep statuses and public tool names stable. No new UI/framework/configuration package.

## Acceptance / stop

- [x] Workspace observations expose state and applicable preview information, not ownership workspace identity.
- [x] One shared contract/service projection serves REST, MCP and browser consumers.
- [x] Explicit Project selection, authorization, no-wake status and existing ensure behavior remain proven.
- [x] Consumer-first compatibility/rollout prevents a missing-field dashboard failure; stale host discovery is handled honestly.
- [x] Focused/full checks and actual rollout evidence or limitations are recorded.

Stop after this result migration. Report removed public fields, preserved internal owners, concrete consumer compatibility, checked releases, tests and cleanup. This task does not establish new durability/SSO or filesystem guarantees.

## Completion evidence — 2026-10-02

Implemented the result migration in the current `main` checkout at base `b31a18e` as an uncommitted workspace change. The task's original branch label predates the current checkout; no branch switch or commit was performed. Both canonical observation schemas and the IDE service omit `workspace.workspace_id`; REST, MCP output discovery and the dashboard consume the same contract. Internal `workspaceId` and private telemetry ownership fields remain in place. No DB migration, runtime lifecycle, status vocabulary, preview policy, input selector or error taxonomy changed.

Engineering model: the existing explicit Project → authorized IDE service → narrow runtime → public projection path remains authoritative. PostgreSQL owns membership/repository state; existing Project leases serialize ensure, while status observes without a lease or hydration. Ensure retains the existing retry/unknown-outcome semantics and fresh signed preview issuance. Results contain fixed state metadata and the existing capability; provider metadata stays behind the service. No new bounds, cleanup model, protocol adapters or schema family were introduced.

Compatibility and rollout:

1. Deploy this compatible control-panel/client build first. New consumers accept both old field-bearing and new field-free results and strip unknown fields before caching/use. Types no longer require ownership identity. UI HTTP fixtures exercise both shapes for status and preview; invalid statuses still fail validation.
2. Reload existing dashboard tabs using the old required-field parser before deploying Platform's service/output-schema removal. Old-client/new-server parsing is intentionally incompatible; shared source and a simultaneous deployment do not prove safe ordering. Keep Platform's old producer until compatible consumers are in use.
3. Deploy Platform, record dashboard/Platform release identities using existing deployment evidence and `/ready` release metadata, then reconnect hosted MCP clients and rediscover tools. Verify field-free wire output and schema from the hosted endpoint.

`CONTROL_PLANE_CONTRACT_VERSION` remains 1: this coordinated pre-beta field cleanup uses existing release evidence and actual discovery, without introducing a second version registry or forcing an unrelated Auth protocol change. No hosted consumer/producer releases were checked or deployed in this task. Hosted cached discovery and rollout order remain **unverified**, not a pass.

Research: checked repository-resolved Zod 4.6.5 and MCP client/server 2.0.0, the [official Zod object parsing contract](https://zod.dev/api#objects), [MCP output schema requirements](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#output-schema), pinned Zod JSON-schema generation and MCP tool registration/output source. Zod documents unknown-key stripping; actual pinned schema/consumer tests prove compatibility. MCP requires successful structured results to conform to declared output schemas; modern and legacy SDK HTTP discovery/calls verify this locally. Existing provider/lifecycle behavior is unchanged. Checked [Wrangler local development guidance](https://developers.cloudflare.com/workers/wrangler/commands/) and used the repository's local runner without changing configuration or dependencies.

Verification:

- Contracts: 46 tests passed, including current/older responses, unknown-field stripping and invalid/missing status/preview rejection.
- Focused dashboard Projects/overview: 26 tests passed, including older/new response parsing, no implicit ensure, preview validation/isolation, session expiry and lost-response inspection.
- Real PostgreSQL + actual SDK HTTP/REST integration: 31 tests passed. Runtime compute alone is substituted at the narrow adapter boundary for the SDK response test; real service authorization, DB queries, transport/discovery, projection and signed preview issuance are exercised. Two Projects in one ownership Workspace route to distinct preview hosts; repeated ensure issues fresh valid Project-bound tokens. Foreign Projects return canonical `workspace.not_found`/`never` without runtime access. Existing hydration tests prove unchanged ensure preparation, observation without compute wake/lease and retained private ownership telemetry.
- Deterministic AX: 13/13 scenarios passed, 41 calls, zero unsafe retries. Discovery now requires the status-only workspace shape.
- Existing local browser/backend smoke passed: Chromium at 1280×720 and 375×812, real dashboard Vite/Worker → Platform → Auth → PostgreSQL, owned read fixtures without provider provisioning. Added exact status response keys; existing Project overview/account-isolation/auth flows passed. Browser contexts and owned DB fixtures were cleaned, and the task-started local Worker runner was stopped. This run uses the local development browser bundle; production build validation is separate.
- Full default parallel `corepack pnpm check`: passed, 787 tests total. Includes all package/tooling/cloud-fixture typechecks, unit/runtime/PostgreSQL/root/starter suites, production dashboard build, live local D1 starter proof, test conventions, architecture, lint, docs, configuration scan and Sandbox parity. Biome reported 32 existing warnings; no errors. Separate `docs:check` and `check:architecture` also passed.
- Cloud/provider acceptance: not run; no deployment requested. Updated the golden cloud assertion to the new shape; this is prepared coverage, not cloud evidence. CI was not executed.

Initial test attempts found sandbox-denied Docker access and then incorrect new test assumptions about REST session credentials, MCP error framing and the existing workspace authorization code. The fixtures/assertions were corrected to the authoritative existing paths; no product behavior or test fidelity was weakened. An overlapping local browser stack caused the full check's existing fixed-port MCP Auth fixture to fail with `EADDRINUSE` on 8788; the browser stack was stopped before rerunning the normal check.

Docs impact: updated `docs/agent-interface.md`, `docs/architecture.md` and `docs/control-panel-frontend.md` for the status-only contract, retained internal identity and consumer-first rollout. Updated this task and the queue. No follow-up filesystem, SSO, durability or onboarding work is bundled here.
