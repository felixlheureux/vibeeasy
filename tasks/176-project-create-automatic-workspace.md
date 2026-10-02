# Task 176 — Automatic Workspace Ownership for Project Creation

**Priority:** P0 — after the current 173 → 175 sequence, before unrelated product work.
**Branch:** `fix-gemini-mcp-auth`. Preserve completed/in-flight Tasks 172–175 and concurrent changes.

## Goal / size gate

An authenticated caller creates a Project with `{ "name": "My app" }`; VibeEasy resolves ownership without advertising, asking for or accepting a caller-selected `workspace_id`.

One public creation-contract correction: shared input → ProjectsService ownership → existing MCP/REST proof. Two milestones, no workspace-model rewrite. Follow [TEMPLATE.md](TEMPLATE.md), root AGENTS, [agent interface](../docs/agent-interface.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), and the documentation contract. [177](177-workspace-observation-without-ownership-ids.md) separately removes unnecessary workspace identity from observations.

## Review evidence / starting map

Source review at `7d8c4ee01b337def55c0318e83a3cc57b2f99e85` found:

- `packages/contracts/src/projects.ts`: `CreateProjectInputSchema` advertises optional `workspace_id` and optional `idempotency_key`; only `name` is intrinsically required. The field is not required in this source, but its presence invites agents to choose/invent it.
- `apps/platform/src/projects/mcp.ts`: `projects.create` publishes that shared schema directly.
- `apps/platform/src/projects/http.ts`: REST uses the same schema, then calls the same service.
- `apps/platform/src/projects/service.ts`: a supplied workspace is parsed and membership-checked; otherwise `resolveUserWorkspace(db, actor.userId)` already selects the default. This is unnecessary public choice, not evidence of a membership bypass.
- `packages/db/src/workspaces.ts`: the current resolver selects the user's earliest membership. Reuse that existing default policy; do not describe it as a newly proven multi-organization/personal-workspace selector.

The reported agent attempt/deployed schema was not captured in this review. Verify deployment/client discovery separately from source. Do not preserve the user's live credentials or OAuth URLs as fixtures.

## Locked decisions / owner-proof map

| Rule | Owner / proof |
| --- | --- |
| One semantic creation input | Shared contracts, consumed by MCP and REST; actual advertised schema and boundary rejection |
| Ownership derived from authenticated principal | `ProjectsService.create` + existing resolver; inspect persisted ownership for two actors |
| Authorization/admission | Existing principal/membership/lifecycle boundaries; denied or uninitialized callers cannot pick an owner |
| Convergent creation | Existing `claimProjectIntent`, workspace lock, unique workspace/slug and template-version selection; duplicate/recovery tests stay meaningful |
| Backward compatibility | Explicit rejection of retired selector and host schema refresh; no silent destination change |

Keep `project_id` explicit for operations on existing Projects. Do not add a current-Project session variable, a workspace lookup/create MCP tool or a user/account selector. Workspace IDs still belong in internal ownership, quotas, membership and persistence.

Keep template omission selecting `starter`. Preserve existing optional idempotency compatibility and the REST header path; this task does not redesign idempotency. Normal agents need neither a workspace ID nor an idempotency key. Missing default ownership is an account-initialization failure, not a request for the agent to guess an ID or automatically provision another ownership workspace.

## Scope

Expected: shared Project schema/type, Project service and MCP description; existing contract, MCP/HTTP and PostgreSQL Project tests. May change: directly affected AX fixtures and active docs. No DB migration, quota/admission algorithm change, Auth/UI work, frontend styling, provider resource renaming or broad `workspace_id` replacement.

## Milestone 1 — Remove the public selector and caller-controlled branch

1. Remove `workspace_id` from the shared public creation schema/type. Explicitly reject retired/unknown input keys rather than relying on Zod's default stripping: otherwise a stale caller can request one destination and silently create in another. Use the repository's supported strict-object mechanism; keep existing name/template/idempotency validation and header/body precedence intact.
2. Have `ProjectsService.create` always resolve ownership from the authenticated actor using the existing resolver. Reuse schema-derived types where appropriate; remove only the obsolete override and now-unused parsing code. Keep membership helpers needed by other operations. A raw JavaScript/internal call with extra fields must not redirect ownership even if transport validation is bypassed.
3. Preserve durable intent, duplicate recovery, capacity accounting and provider call ordering. No provider operation should happen for a boundary-rejected workspace selector. Do not make a missing workspace recovery path bypass admission.
4. Update the tool description with one concise rule: ownership is automatic; supply name and optional template. Keep exact-build intent and no accidental creation on connection/exploration.

**Gate:** name-only input reaches existing creation with server-derived ownership; any supplied `workspace_id` is rejected at both public boundaries without provisioning.

## Milestone 2 — Prove the real contract and rollout

Extend existing tests, not a new harness:

- Obtain `projects.create` through the real SDK HTTP `tools/list` path and assert no workspace selector is advertised and a name-only call succeeds. Exercise the supported modern and legacy handlers; fake `registerTool` capture alone is insufficient.
- Through real REST/MCP validation, reject own/foreign/fabricated/empty/null workspace selectors before Project/repository side effects. Rejection must be understandable without echoing raw credentials or changing ownership. Supported user-facing recovery is to omit the retired selector, not locate another ID.
- With real PostgreSQL and the existing narrow repository provisioner fixture, create for two principals and inspect ownership rows. Do not replace DB semantics with a mock. A supplied foreign identifier never determines placement. Missing ownership/unauthorized actors fail safely.
- Reuse duplicate and lost-provider-response tests: same normalized intent recovers the same Project/template without extra capacity or resetting source; separate actors remain isolated. Exercise optional idempotency/header compatibility without making it required.
- Update existing fixtures that manually passed ownership IDs to use admitted actors/default-workspace setup. Do not weaken cross-account tests to accommodate the simpler input.

After an explicitly authorized deployment, verify the actual served schema/release and create a disposable owned Project from a fresh client discovery/session. Cached host schemas may need refresh/reconnection; a source commit is not deployed proof. Preserve cleanup ownership and report blocked cloud/host evidence honestly. Do not force unrelated Auth redeployment.

## Research / verification

Inspect pinned Zod/SDK input parsing, strict-object and JSON Schema behavior; use official [Zod API](https://zod.dev/api) and [MCP tool specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) where needed. No handwritten replacement JSON Schema or new schema framework.

Use existing focused contract/Project/PostgreSQL/MCP tests and actual script names, then `corepack pnpm check:architecture`, `corepack pnpm eval:ax`, `corepack pnpm docs:check`, and the normal unprefixed `corepack pnpm check`. Preserve Task 175's separate parallel-test diagnosis; a serialized workaround is not normal-gate acceptance.

## Documentation / acceptance / stop

Update `docs/agent-interface.md` and relevant API examples when implemented. Record the retired input, unchanged default ownership policy, expected stale-client rejection and actual deployed evidence. Do not rewrite completed task history.

- [ ] Name-only MCP and REST creation works and workspace selection is absent from discovery.
- [ ] Retired selectors are rejected, never silently honored/ignored to change the requested destination; no provider side effect on rejected calls.
- [ ] Ownership derives only from verified actor/default policy; admission, missing-workspace and two-account isolation proofs hold.
- [ ] Existing convergence, quotas, optional idempotency and template behavior remain intact.
- [ ] Focused/normal-gate checks and discovery/rollout evidence are recorded accurately.

Stop after automatic Project ownership is complete. Report exact schema/service changes, consumed shared exports, actual tests and deployment/host limitations. No organization-management UI, new workspace tools or speculative multi-workspace API.
