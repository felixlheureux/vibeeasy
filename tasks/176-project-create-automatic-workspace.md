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

- [x] Name-only MCP and REST creation works and workspace selection is absent from discovery.
- [x] Retired selectors are rejected, never silently honored/ignored to change the requested destination; no provider side effect on rejected calls.
- [x] Ownership derives only from verified actor/default policy; admission, missing-workspace and two-account isolation proofs hold.
- [x] Existing convergence, quotas, optional idempotency and template behavior remain intact.
- [x] Focused/normal-gate checks and discovery/rollout evidence are recorded accurately.

Stop after automatic Project ownership is complete. Report exact schema/service changes, consumed shared exports, actual tests and deployment/host limitations. No organization-management UI, new workspace tools or speculative multi-workspace API.


## Implementation evidence — 2026-10-02

Implemented:
- `CreateProjectInputSchema` is a strict Zod object with only `name`, optional `template` and optional `idempotency_key`; its inferred type is consumed by `ProjectsService.create` and its schema by REST/MCP. Discovery advertises only those fields, requires only `name`, and disallows additional properties.
- Creation always calls `resolveUserWorkspace` with the verified actor. The existing earliest-membership policy is unchanged; raw internal extra fields cannot redirect placement. Missing membership fails with `workspace.not_found` without provisioning another Workspace.
- REST flags the retired selector through the existing safe validation-details contract; MCP's schema error tells stale clients to omit it without echoing selector values. Tool description and manifest describe automatic ownership within the existing context budget.
- Existing service and cloud creation fixtures omit ownership selectors. Cloud fixtures inspect the admitted account's existing default Workspace rather than inserting a competing ownership Workspace. Workspace observation outputs remain unchanged for Task 177.

Engineering evidence:
- Authoritative path reused: shared contract → existing REST/MCP adapters → `ProjectsService` → PostgreSQL durable admission/intent → narrow repository provisioner → canonical public Project.
- Invariants/atomicity/concurrency model: unchanged Workspace admission lock, Workspace/slug uniqueness, per-actor idempotency and immutable selected template version; provider calls remain outside transactions. No new database schema or admission policy.
- Config/constant ownership: no new runtime values, limits or environment variables; existing quota and contract owners retained.
- Applicable contract/developer rules and proof: actual SDK HTTP discovery and calls exercise both protocol eras, REST boundary validation executes the shared schema, and real PostgreSQL rows prove actor-derived ownership. Ordinary tests use isolated Testcontainers and replace only the external repository provisioning port.
- Shortcuts avoided: no workspace lookup tool, current-Project session state, handwritten schema, default-owner provisioning, DB mock, provider reset, weakened quota/convergence test or relaxed context budget.

Research:
- Checked the [Zod object API](https://zod.dev/api#zstrictobject) and [Zod 4 migration guide](https://zod.dev/v4/changelog): ordinary objects strip unknown keys; `z.strictObject` rejects them. Repository resolution is Zod 4.6.5. Used strict objects and a static root error to prevent stale selector acceptance or value echoing.
- Checked the [MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) and installed `@modelcontextprotocol/server`/client 2.0.0 source/types: tool input validation uses Standard Schema before handler invocation and discovery converts the input schema. Verified rather than assumed the emitted `additionalProperties: false` and both HTTP protocol handlers.
- Inspected the pinned SDK's legacy stateless fallback: streaming responses return before the action completes, with transport teardown tied to body completion/cancellation. This exposed an existing premature database close in VibeEasy composition.
- Checked [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and current Workers types 5.20261002.1: stream `pull`/`cancel` support asynchronous lifecycle work. The fix streams bytes directly, closes the request DB exactly once at EOF/failure/cancel and waits for already-started tool actions to settle. No response buffering or protocol-mode change.

Tests:
- Shared contracts: 42 tests passed.
- Focused Project admission/service, real HTTP MCP regression and OAuth/scope tests: 31 tests passed before adding the final cancellation case; final admission/MCP focused run: 20 tests passed.
- Database lifecycle unit tests: 7 passed, including EOF, cancellation and stream-failure cleanup.
- `corepack pnpm eval:ax`: 13/13 scenarios passed; 41 calls, three recovered conflicts, zero unsafe retries.
- `corepack pnpm check:architecture` and `corepack pnpm docs:check`: passed.
- Final default `corepack pnpm check`: passed (780 tests across all ordinary tiers, frontend production build, live starter D1, conventions, architecture, lint, docs, config scan and Sandbox parity). Existing non-fatal lint/provider sourcemap warnings remain.
- Docker Desktop was initially stopped; tests could not initialize PostgreSQL. Started Docker with approved execution permission and reran real integration tests. The first broad run passed its test/build/runtime tiers but failed formatting in an edited test; fixed formatting and reran the full default gate.

Failure/recovery evidence:
- Real REST and modern/legacy HTTP MCP reject own, persisted foreign, fabricated, empty and null selectors before Project/repository side effects. Shared-schema tests also reject an explicitly present undefined selector and unrelated unknown keys.
- Real PostgreSQL proves two actors remain isolated, a raw foreign override cannot bypass capacity, a later accessible membership does not replace the default, and missing/uninitialized actors fail before provider work.
- Existing real-DB duplicate, quota-race, lost-provider-response, persistence rollback/recovery, template-version and optional-key tests remain green. REST header replay and body-over-header precedence are exercised directly.
- Real legacy HTTP cancellation while repository provisioning is paused still allows the started action to persist its repository record; cancellation is not rollback. Unit stream tests prove database cleanup once on EOF, failure and cancellation.

Provider/cloud/AX evidence:
- Local SDK HTTP and deterministic AX passed. Repository provisioning is a narrow fixture; this is not real GitHub/cloud acceptance.
- No deployment was requested or performed. Actual served development release/schema, fresh hosted client discovery/create and cached-host reconnection remain unverified. They require an explicitly authorized Platform deployment and owned disposable Project acceptance; no Auth redeployment is required by this change.

Docs impact:
- Updated `docs/agent-interface.md` for automatic ownership, strict retired-selector rejection, account initialization, idempotency and stale-client refresh guidance.
- Updated `docs/architecture.md` for streamed MCP request-owned DB lifetime and cancellation semantics.

Deviations from task:
- Added a narrow MCP database-lifetime fix because the required real legacy name-only creation proof exposed premature connection cleanup. Preserved SDK streaming and the existing services; regression proves delayed provider completion after cancellation.

Follow-ups intentionally not done:
- Tasks 177/179/183/178/184, organization selection/management, Workspace output cleanup, unrelated Auth/UI changes and cloud rollout.
