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

- [ ] Workspace observations expose state and applicable preview information, not ownership workspace identity.
- [ ] One shared contract/service projection serves REST, MCP and browser consumers.
- [ ] Explicit Project selection, authorization, no-wake status and existing ensure behavior remain proven.
- [ ] Consumer-first compatibility/rollout prevents a missing-field dashboard failure; stale host discovery is handled honestly.
- [ ] Focused/full checks and actual rollout evidence or limitations are recorded.

Stop after this result migration. Report removed public fields, preserved internal owners, concrete consumer compatibility, checked releases, tests and cleanup. This task does not establish new durability/SSO or filesystem guarantees.
