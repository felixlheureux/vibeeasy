Fix All Review Findings — Corrected Plan
All corrections from user review incorporated. Execute phase by phase, commit and verify each before proceeding.

Locked Decisions
Question	Decision
Preview hostname	Dedicated sandbox.vibeeasy.dev for previews, api.vibeeasy.dev for platform. Same Worker, host-based routing. Remove catch-all.
OAuth pages	Minimal server-rendered Hono HTML in the platform Worker. Real working authorization pages following Better Auth's actual flow, not stubs.
Cloud E2E	Environment-gated with skipIf. Dedicated pnpm test:cloud command that fails if required credentials are missing. True external test: deployed Worker → real GitHub → real Sandbox → Playwright.
app-standard.md	Rewrite to current reality (React + Vite + Hono + Drizzle + D1 + Workers). Future aspirations go to a design discussion, not the active contract.
Mutation serialization	Durable Object coordinator, NOT Worker-isolate Map. One DO instance per app ID, explicit promise queue inside the DO.
repository_id	Required in WorkspaceSpec. Every managed repo has one. Outbound handler always uses numeric ID directly.
workspace.exec retry	No fake idempotency. Explicit EXECUTION_OUTCOME_UNKNOWN when timeout occurs after side effects.
Phase 1: Cold Workspace Correctness
The most critical bug. checkpoint, exec, readFile, writeFile skip hydration and break on cold/recycled Sandboxes.

Changes
[MODIFY] 
service.ts
Add private async authorizedWorkspace(actor, appPublicId) that:
Calls this.apps.get(actor, appPublicId) for authorization
Parses the app ID
Gets the sandbox instance
Loads repository metadata from DB: fullName, branch, providerRepositoryNumber (required)
Returns { appId, sandbox, spec: WorkspaceSpec } where spec includes repository_id
checkpoint(): hydrate then checkpoint, wrapped in withKeepAlive
exec(): hydrate then run command, wrapped in withKeepAlive
readFile(): hydrate then read (hydrate configures Git outbound policy too)
writeFile(): hydrate then write
state(): remains observation-only — no hydration, no waking compute
ensure(): refactor to share authorizedWorkspace(), already hydrates correctly
Update the injected Pick<WorkspaceManager, ...> to include "hydrate" in the DI surface
[MODIFY] 
git.ts
WorkspaceSpec: add repository_id: number (required, not optional)
[MODIFY] 
workspace.ts
configureGitAccess(): pass both repository (full name) and repositoryId (numeric) to outbound policy params
hydrate(): pass repository_id through to configureGitAccess
[MODIFY] 
container.ts
authenticatedGithubHandler: when ctx.params.repositoryId is provided, call getScopedInstallationToken(repositoryId) directly instead of getScopedInstallationTokenForRepository(fullName) which re-queries GitHub to discover the numeric ID
[NEW] apps/platform/test/sandbox-hydration.test.ts
Test that readFile, writeFile, exec, checkpoint call hydrate() before the operation
Test that state() does NOT call hydrate
Test that missing repository metadata throws APP_PROVISIONING error
Phase 2: Dedicated Preview Origin + Proxy Hardening
Separate preview traffic from platform traffic at the origin level.

Changes
[MODIFY] 
env.ts
Add SANDBOX_HOSTNAME?: string (e.g. sandbox.vibeeasy.dev)
[MODIFY] 
index.ts
Add host-based routing at the top of the Worker:
If Host matches SANDBOX_HOSTNAME → sandbox preview app (only /s/:token/* routes)
Otherwise → platform API app (REST, MCP, auth, health)
Remove the broad app.all("*") catch-all that proxies unknown paths via ve_sandbox_token cookie
Sandbox preview app only exposes /s/:token/* routes, nothing else
[MODIFY] 
proxy.ts
Before proxying, sanitize request headers:
Remove Authorization header
Remove all Cookie headers (platform cookies are on a different origin now, so no filtering needed — just strip everything)
Remove inbound x-vibeeasy-* headers before adding our own
Remove Cloudflare identity headers (cf-connecting-ip, etc.)
Sanitize upstream response:
Strip Set-Cookie headers from Sandbox response that set ve_sandbox_token
[MODIFY] 
wrangler.jsonc
Document that deployment needs Cloudflare Custom Domain for sandbox.vibeeasy.dev pointing to the same Worker
[NEW] apps/platform/test/preview-security.test.ts
Test that Authorization header is stripped before proxying
Test that cookies are stripped before proxying
Test that upstream Set-Cookie for ve_sandbox_token is blocked
Test that sandbox hostname only serves /s/:token/* routes
Test that platform hostname does not serve /s/:token/* routes
Phase 3: Deployment Schema + Canonical IDs + GitHub Token Optimization
Deployment Schema Redesign
[MODIFY] 
deployments.ts
Change enum: ["queued", "building", "deploying", "active", "failed"] → ["queued", "building", "deploying", "succeeded", "failed", "cancelled"]
Add unique index on (app_id, id) — needed for composite FK target
Add index on (app_id, created_at)
Add unique conditional index on workflow_instance_id WHERE workflow_instance_id IS NOT NULL
[MODIFY] 
apps.ts
Add composite FK: apps(id, active_deployment_id) → deployments(app_id, id)
This enforces the invariant: the active deployment must belong to the same app
Requires the unique index on deployments(app_id, id) from above
In Drizzle: use raw SQL in the migration since Drizzle doesn't natively support composite FKs with column reordering
[NEW] packages/db/migrations/0003_*.sql
Migration generated by Drizzle Kit + manual composite FK addition
Review the generated SQL before committing
Public ID Canonical Enforcement
[MODIFY] 
ids.ts
parseId(): after decoding, re-encode and compare — reject non-canonical aliases (o→0, i/l→1)
[MODIFY] 
ids.test.ts
Add alias rejection tests: IDs containing o, i, l are rejected by parseId()
Verify round-trip canonical enforcement
Phase 4: Durable Per-App Mutation Serialization
Why NOT a Worker-isolate Map
A module-level Map<string, Promise<void>> only serializes requests within one isolate. Cloudflare can run multiple isolates concurrently. Two mutations for the same app can reach different isolates and bypass each other completely. Additionally, Cloudflare explicitly documents that even within a Durable Object, requests may interleave when execution awaits async operations.

Design
[NEW] apps/platform/src/sandbox/coordinator.ts
AppCoordinator Durable Object class
One instance per app ID (same naming: app UUID → DO instance)
Implements an explicit promise-queue/lock inside the DO
Exposes fetch() API with:
POST /acquire → waits for lock, returns a lock token
POST /release → releases the lock for the given token
Internal queue: incoming requests wait on a chained promise; each request resolves the next in line
Handles keepAlive coordination: sets keepAlive(true) when lock is held, keepAlive(false) when released and queue is empty
[MODIFY] 
env.ts
Add AppCoordinator: DurableObjectNamespace<AppCoordinator>
[MODIFY] 
wrangler.jsonc
Add AppCoordinator durable object binding and migration
[MODIFY] 
service.ts
Mutating methods (write, exec, checkpoint, ensure) acquire lock from AppCoordinator before proceeding
Read methods (state, readFile, listFiles, logs, processes) do not acquire lock
[NEW] apps/platform/test/sandbox-coordinator.test.ts
Test that concurrent mutations are serialized through the coordinator
Test that reads proceed without locking
Phase 5: Complete REST/MCP Headless-IDE Surface + Retry Semantics
workspace.exec Retry Semantics
workspace.exec does NOT claim exactly-once execution. When a timeout occurs after side effects have begun, the response includes:

json

{
  "exit_code": -1,
  "timed_out": true,
  "execution_outcome": "unknown"
}
The caller must inspect workspace state before retrying. This is explicitly documented in the tool description.

For naturally convergent operations (write, ensure, checkpoint), retry is safe — they produce the same result.

MCP Tools
[MODIFY] 
server.ts
Tool	Scope	Serialized	Notes
workspace.ensure	workspace:write	Yes	Full hydrate + deps + dev server
workspace.write	workspace:write	Yes	Naturally convergent (whole-file replace)
workspace.list	workspace:read	No	Observation only
workspace.exec	workspace:exec	Yes	Explicit EXECUTION_OUTCOME_UNKNOWN on timeout
workspace.logs	workspace:read	No	Observation only
workspace.processes	workspace:read	No	Observation only
workspace.checkpoint	workspace:write	Yes	Naturally convergent (clean second checkpoint = same HEAD)
Tool descriptions explicitly document retry safety.

REST Routes
[MODIFY] 
index.ts
POST /v1/apps/:appId/sandbox/exec — { argv: string[], cwd?: string }
POST /v1/apps/:appId/sandbox/checkpoint — { message?: string }
GET /v1/apps/:appId/sandbox/files?path=... — read file
PUT /v1/apps/:appId/sandbox/files?path=... — write file
GET /v1/apps/:appId/sandbox/files/list?path=... — list files
GET /v1/apps/:appId/sandbox/logs — dev server logs
GET /v1/apps/:appId/sandbox/processes — list processes
Sandbox Service
[MODIFY] 
service.ts
Add listFiles(), logs(), processes() methods
All mutating methods acquire coordinator lock
Phase 6: Docs/CI + Real Cloud Golden E2E + Working OAuth Pages
Documentation
[NEW] docs/archive/typescript-rebuild-2026-09.md — archived migration log
[DELETE] docs/rebuild-progress.md
[NEW] docs/status.md — working / not-implemented / blockers / next milestone
[MODIFY] docs/app-standard.md — rewrite to current reality only
CI
[MODIFY] 
ci.yml
Add tofu fmt -check -recursive infra and tofu validate (check-only, never apply)
OAuth Pages
[NEW] apps/platform/src/auth/pages.ts
renderSignInPage(request, env) — real working sign-in page following Better Auth's email/password flow
renderConsentPage(request, env) — real working consent page following Better Auth's OAuth authorization/consent transaction flow
Not stubs — actually complete the OAuth handshake
[MODIFY] 
index.ts
GET /sign-in → sign-in page
GET /consent → consent page
Cloud E2E
[NEW] apps/platform/test/cloud-e2e.test.ts
describe.skipIf(!process.env.VIBEEASY_CLOUD_TESTS)("golden cloud E2E", ...)
True external test against deployed platform Worker:
Authenticated POST /v1/apps → real GitHub repo
POST /v1/apps/:id/sandbox/ensure → real Sandbox
GET /v1/apps/:id/sandbox/files?path=... → verify starter content
PUT /v1/apps/:id/sandbox/files?path=... → write modified source
Playwright: verify preview renders updated content AND dev process didn't restart (HMR, not full reload)
POST /v1/apps/:id/sandbox/checkpoint → verify push to vibeeasy/dev
Physically destroy Sandbox
Fresh ensure → verify recovered checkpoint
Playwright: verify preview renders checkpointed version
Root package.json
Add "test:cloud" script that fails with a clear error if VIBEEASY_CLOUD_TESTS, VIBEEASY_PLATFORM_URL, or other required env vars are missing, then runs the cloud E2E suite
Execution Order

Phase 1 → commit → pnpm check ✓
Phase 2 → commit → pnpm check ✓
Phase 3 → commit → pnpm db:generate → review SQL → pnpm check ✓
Phase 4 → commit → pnpm check ✓
Phase 5 → commit → pnpm check ✓
Phase 6 → commit → pnpm check ✓
