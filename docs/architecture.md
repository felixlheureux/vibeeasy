# VibeEasy architecture

## Runtime boundaries

```text
agent / future console
        │
        ├── OAuth 2.0 / Session Auth
        ▼
apps/auth (Better Auth issuer, sign-in, consent, JWKS)
        │
        ├── packages/db → Hyperdrive → PostgreSQL
        │
        ▼ (tokens / RFC 9470 / session verification)
apps/platform (Hono REST + MCP Resource Server)
        ├── packages/db → Hyperdrive → PostgreSQL
        ├── GitHub App → private managed source repositories
        ├── headless IDE → Cloudflare Sandbox runtime → isolated container
        └── future deployment workflow → Workers for Platforms

production request → apps/dispatch → dispatch namespace → app user Worker
```

The control plane is composed of two cooperating Workers: `apps/auth` (the authentication and OAuth authorization server) and `apps/platform` (the core resource server and headless IDE). REST and MCP adapters on `apps/platform` call the same application services. Token verification on MCP requests is performed locally against the Auth Worker's cached JWKS; authenticated REST calls validate sessions against the Auth Worker via Service Binding or internal HTTP fetch. Authorization is checked before provider or Sandbox access. Durable VibeEasy state lives in PostgreSQL. A request ID follows each public HTTP request. Public resource IDs use UUIDv7 with type prefixes and canonical Crockford encoding from `packages/protocol`; alternate character encodings are rejected at the shared parser.

### Truthful readiness and contract versioning

Unlike `/health` (which only verifies local Worker runtime execution), the `/ready` endpoint on both `apps/auth` and `apps/platform` performs a truthful readiness handshake. It executes an active database ping (`SELECT 1`) using a request-scoped Hyperdrive client and returns structured service identity:

```json
{
  "status": "ready",
  "service": "auth" | "platform",
  "environment": "development" | "test" | "production" | "local",
  "release": "<git commit sha>",
  "contract_version": 1
}
```

Preflight gates and acceptance harnesses query `/ready` on both services before routing traffic. Both services must report `status: "ready"`, the expected service name, and matching `CONTROL_PLANE_CONTRACT_VERSION` (`1`). If releases drift or database connectivity fails, preflight fails closed with HTTP 503 before any side-effectful or destructive operations can begin.

## Transport and composition boundaries

REST and MCP are transport adapters over the same domain/application services. They do not own workspace, project, deployment, Git, or provider semantics.

The current platform code is organized vertically by domain:

```text
apps/platform/src/
├── index.ts                 # Worker entrypoint + host routing only
├── http/
│   ├── api.ts               # API composition, middleware, transport wiring
│   └── context.ts           # authenticated request/DB lifetime helper
├── projects/
│   ├── service.ts           # Projects application semantics
│   ├── http.ts              # Projects REST adapter
│   └── mcp.ts               # Projects MCP adapter
├── ide/
│   ├── service.ts           # Headless IDE application semantics
│   ├── runtime.ts           # IDE-owned workspace runtime port
│   ├── http.ts              # Workspace REST adapter
│   └── mcp.ts               # Workspace MCP adapter
├── mcp/
│   ├── server.ts            # OAuth/auth + MCP server composition
│   └── runner.ts            # shared scope/error/result transport helper
└── sandbox/
    ├── ide-runtime.ts       # Cloudflare implementation of WorkspaceRuntime
    ├── preview-app.ts       # preview-origin HTTP application
    └── ...                  # Sandbox/provider implementation details
```

Keep `index.ts` intentionally small. It exports the required Durable Object classes, creates the API and preview applications, and routes by hostname. Do not append product REST routes, MCP tools, request validation, provider orchestration, or preview implementation logic directly to the Worker entrypoint.

Transport adapters live beside the domain they expose. `projects/http.ts` and `projects/mcp.ts` adapt `ProjectsService`; `ide/http.ts` and `ide/mcp.ts` adapt `HeadlessIdeService`. Shared HTTP/MCP modules contain only cross-domain transport composition and mechanics. Do not replace this with a generic `controllers/`, `routes/`, or `services/` layer that mixes domains.

Provider construction belongs at a composition boundary. Domain HTTP/MCP adapters must not instantiate Cloudflare Sandbox SDK objects or call provider APIs directly. Both REST and MCP reach Cloudflare development compute only through `HeadlessIdeService` and its IDE-owned `WorkspaceRuntime` port.

The preview origin is a separate Hono application under `sandbox/preview-app.ts` because proxying is currently a Sandbox-specific infrastructure concern. The top-level Worker chooses API vs preview by hostname; ordinary API routes never fall through into preview routing.

## MCP surface

MCP uses the same Projects and Headless IDE services as REST. `mcp/server.ts` is limited to OAuth/authentication, database lifetime, application-service composition, and MCP handler construction; domain tool registration lives in `projects/mcp.ts` and `ide/mcp.ts`.

The current headless-IDE tool surface is:

```text
projects.list
projects.inspect
projects.create

workspace.status
workspace.ensure
workspace.read
workspace.write
workspace.list
workspace.exec
workspace.logs
workspace.processes
workspace.checkpoint
```

Workspace MCP tools do not duplicate authorization, hydration, coordinator locking, repository lookup, Git behavior, or retry/outcome rules. Those remain in `HeadlessIdeService` and its runtime implementation.

Normal successful tool results expose structured JSON through MCP `structuredContent` while retaining text content for compatibility/human inspection. Tool definitions declare read-only/destructive/idempotency/open-world hints where those semantics are known. Those annotations are descriptive hints, not substitutes for authorization, durable idempotency, or the canonical VibeEasy retry contract.

Tool descriptions must state retry-sensitive behavior explicitly. In particular, `workspace.exec` is not exactly once: `execution_outcome: "unknown"` means execution may have begun and the agent must inspect state before retrying side-effectful work. Whole-file `workspace.write` is desired-state replacement and is safe to retry only when the same content remains intended. `workspace.ensure` is convergent. Repeating `workspace.checkpoint` on an unchanged tree has no additional semantic effect.

MCP scopes remain enforced at the adapter boundary before invoking the application service. Domain/service errors use the same canonical VibeEasy error definitions as REST and are returned as safe MCP tool failures; authentication/protocol failures remain transport-level MCP/OAuth concerns.

The auth domain is implemented by the dedicated Auth Worker (`apps/auth`) and serves `/sign-in` and `/consent` as server-rendered human authorization pages. Email/password sign-in uses the existing Better Auth session and passes its signed OAuth query through Better Auth's sign-in hook. Consent displays the registered client's public name and the requested canonical agent scopes, then sends approve or deny to Better Auth's OAuth consent endpoint. The resulting resource-bound token authorizes the Platform Worker's `/mcp` handler; no separate MCP identity or session exists. The Platform Worker (`apps/platform`) acts as an RFC 9470/9728 protected resource server with remote JWKS verification against the Auth Worker, eliminating Cloudflare same-zone self-fetch loops and keeping `BETTER_AUTH_SECRET` isolated to `apps/auth`. Unknown CIMD clients remain strictly fail-closed on the Auth Worker (`apps/auth/src/cimd.ts`): under the pinned Cloudflare Worker runtime (`compatibility_date: 2026-09-21`), `node:dns` lacks `lookup`/`resolve` implementation, `node:https` delegates to `fetch()` ignoring custom lookup pinning, `fetch()` re-resolves dynamically at the edge without peer pinning, and `cloudflare:sockets` lacks SNI overrides when connecting to IP destinations. Because IP pinning with original-host TLS verification cannot be satisfied without unsafe approximations, CIMD document retrieval is explicitly disabled and fails closed with standard `invalid_client` responses. Dynamic Client Registration (RFC 7591) is enabled on the Auth Worker solely as a legacy compatibility path for public clients (`token_endpoint_auth_method: "none"`) using PKCE S256 with loopback or HTTPS callbacks. It is strictly compatibility-only, bounded by PostgreSQL-backed distributed rate limiting (via Hyperdrive), and cannot assign confidential secrets, user grants, trusted fields, platform scopes, or arbitrary resources. Modern MCP client identity continues to evolve toward verified Client ID Metadata Documents (RFC 9470 / CIMD).

### Human session façade and cookie isolation

To prevent cross-subdomain cookie leakage and ensure browser credentials never reach untrusted preview origins (such as `sandbox.vibeeasy.dev`), Better Auth session cookies are strictly host-only on the Auth Worker origin. No parent-domain wildcard cookies (`.vibeeasy.dev` or `.vibeeasy.com`) are issued.

The Auth Worker is the sole authorization server issuing OAuth 2.0 tokens and publishing JWKS (`/.well-known/jwks.json`, `/oauth2/*`). The Platform Worker strictly refuses blanket proxying of `/api/auth/*` and returns 404 for OAuth endpoints. Instead, the Platform Worker exposes a narrow, explicit session façade:

- `POST /session/sign-in`: forwards email credentials to Auth Worker `/api/auth/sign-in/email` and mirrors `Set-Cookie` response headers.
- `POST /session/sign-out`: forwards session cookie to Auth Worker `/api/auth/sign-out` and mirrors `Set-Cookie` clearing headers.
- `GET /session/current`: forwards session cookie to Auth Worker `/api/auth/get-session` to resolve the current session.

The façade reaches the Auth Worker via Cloudflare Service Binding (`c.env.AUTH`) or direct internal fetch, keeping human authentication logic, session tables, and `BETTER_AUTH_SECRET` isolated to `apps/auth`.

## Observability and correlation

Platform telemetry uses structured, allowlisted console objects backed by a typed internal event catalog with event-specific schemas. Each request has a `request_id`; each attempt has a `trace_id`; one logical operation has an `operation_id` that can continue across retries; each concrete error occurrence has an `error_id`. A client may supply a UUID `Operation-Id` header to correlate retries, and the platform returns the selected ID in that header. The ID is correlation metadata, not authorization or durable idempotency. Services receive context explicitly, so nested work retains authorized actor and app identifiers without isolate-global request state. Spans record duration and outcome for work such as workspace ensure and checkpoint; events mark meaningful state changes with compile-time checked and schema-validated fields. Invalid telemetry fails deterministically in test/local environments and degrades safely in production without throwing into product flows or leaking rejected values. Errors are captured once at the HTTP or MCP boundary, while lower layers enrich context and rethrow.

Events carry platform service, environment, and immutable release identifier. Deploy configuration stamps the Git commit SHA; local development uses `local`. Telemetry excludes request bodies, secrets, source, command output, and customer application logs. The latter remain a separate trust domain. Exporters and external error reporting are separate release work.

## Public errors and retries

`packages/protocol` defines each stable error code once with a safe title and detail, HTTP status, retry class, and reporting class. REST exposes these as RFC 9457 `application/problem+json` responses with `code`, `retry`, and `error_id`; MCP tool failures expose the same code and retry class in tool result content. Domain/tool errors are not MCP protocol errors. Messages are for people and may change; agents should branch on codes and retry classes. Unknown failures use `internal.unexpected`, and provider response bodies and causes never enter public error payloads.

Retry classes are `never`, `safe`, `backoff`, `inspect_first`, and `after_user_action`. A timed-out workspace command returns `execution_outcome: "unknown"` with `timed_out: true`: it may have started before the timeout, so inspect the workspace before retrying side-effectful work. Commands with known outcomes return `execution_outcome: "completed"` even if their exit code is nonzero. The canonical `execution.outcome_unknown` error remains available for failures where no command result can be returned.

## Source and execution

A managed private GitHub repository is the only durable source of an app. Its name is `vibeeasy/app-<full app UUID>`. `vibeeasy/dev` backs the mutable Sandbox checkout at `/workspace/app`; `main` backs immutable production builds. `workspace.checkpoint` commits and pushes development changes. The physical Sandbox may be recreated from GitHub; uncheckpointed edits are ephemeral.

### Remote checkpoint durability and ancestry verification

`workspace.checkpoint` guarantees that development changes are durably pushed to GitHub without risk of silent divergence or phantom checkpoints:

- **Ancestry verification**: Before pushing to `vibeeasy/dev`, `GitManager.checkpoint` fetches `origin vibeeasy/dev` and verifies commit ancestry using `git merge-base --is-ancestor origin/vibeeasy/dev HEAD`.
- **Fast-forward only**: Checkpoint pushes are strictly fast-forward (`git push origin HEAD:vibeeasy/dev`); force push is strictly prohibited. If divergence is detected, checkpointing aborts with `workspace.checkpoint_conflict`.
- **Post-push durability verification**: After pushing, the runtime queries `git ls-remote origin vibeeasy/dev` to verify that the remote ref SHA exactly matches the local `HEAD`.
- **Idempotent checkpointing**: Invoking checkpoint on an unchanged tree verifies remote branch durability and returns the current HEAD without creating empty commits or spurious pushes.

```text
Headless IDE ──checkpoint──> durable source revision
                                  │
                                  ▼
                              Deployment
```

The headless IDE and deployment are separately usable domains inside the platform Worker. Deployment accepts an exact production source SHA and trusted repository identity from PostgreSQL. Its build port receives that immutable source, never a live IDE checkout. A future `production.deploy` source transition from `vibeeasy/dev` to `main` belongs to deployment orchestration and must resolve the resulting exact SHA before creating a build. Deployment builds use clean, deployment-scoped compute. The current deployment service records idempotent intent and coordinates build, staging, health verification, and activation through provider ports; concrete production adapters and public deployment transports remain future work.

The headless IDE application service under `apps/platform/src/ide` owns authorization, repository lookup, workspace semantics, telemetry, and per-project serialization. REST and MCP call this service. Its narrow workspace runtime interface is implemented under `apps/platform/src/sandbox` using Cloudflare's Sandbox SDK. Hydration, frozen pnpm installation, process and file operations, preview proxying, and GitHub outbound policy remain in that runtime implementation. Customer code executes only inside the Sandbox container. The trusted platform configures the exact managed repository path and its persisted numeric GitHub repository ID before Sandbox Git access. The outbound handler checks the exact smart-HTTP path and uses that ID to mint a one-repository GitHub App token outside the container. Missing or invalid repository IDs deny the request.

Each project also has a `ProjectCoordinator` Durable Object addressed by its internal project UUID. It owns a persistent FIFO lease queue for workspace mutation and hydration serialization; the IDE service acquires the lease after authorization, then calls the runtime. `ensure`, `readFile`, `listFiles`, `writeFile`, `editFile`, `exec`, and `checkpoint` hold the lease for their full hydration and operation sequence, including keepalive changes. `state`, `logs`, and `processes` remain observational and do not acquire a lease. Callers use a UUID ticket to poll for acquisition and receive an opaque lease token, which is released after the operation settles.

### Coordinator monotonic epochs and overrun recycling

In distributed execution, wall-clock lease expiration alone is not fencing. To prevent overlapping mutations when an operation outlives its lease or crashes:

- **Monotonic epochs**: The coordinator maintains an authoritative `currentEpoch` incremented on every newly granted lease.
- **Overrun detection & quarantine**: If an active lease expires before a clean release (a 15-minute lease overrun), the coordinator marks `needsRecycle: true` and transitions the queue into `recycle_pending`. Waiters cannot acquire a lease while physical compute is in an uncertain state.
- **Authoritative microVM recycling**: When `recycle_pending` is encountered, the coordinator invokes `sandbox.destroy()` on the physical container. This forcefully terminates any lingering processes, hung commands, or stale mutations inside the microVM.
- **Clean recovery**: Once destruction succeeds, `needsRecycle` is cleared, and the next queued waiter is safely granted the lease with an incremented epoch.
- **Storage lifecycle**: When the coordinator is completely idle (no active lease, empty waiter queue, and no pending recycling), it deletes its persistent state (`delete("lease-queue")`) to avoid leaking permanent Durable Object storage. Abandoned queued tickets expire after 30 minutes.

The pre-beta REST workspace resource is `/v1/projects/:projectId/workspace`. It provides status, `POST /ensure` for a live preview, `POST /exec`, `POST /checkpoint`, file read/write/edit/list routes (`GET /files`, `PUT /files`, `PATCH /files`, `GET /files/list`), and observational logs/process routes. File reads, writes, and edits are bounded to 1 MiB. Exec accepts an argv array and runs in the workspace checkout; the REST contract does not accept an alternate working directory. Ensure returns a signed `preview_url` and a public workspace ID. Workspace, checkpoint, logs, and process responses omit repository revisions and runtime process identifiers.

Preview traffic uses the dedicated `sandbox.vibeeasy.dev` origin; auth uses `auth.vibeeasy.dev`; and API and MCP use `api.vibeeasy.dev`. A signed, expiring `/s/<token>/` URL establishes a secure routing cookie on the preview origin. That cookie routes absolute Vite assets, HMR requests, and application paths to the same Sandbox. Requests without valid preview credentials do not reach a Sandbox. The API origin never serves preview traffic. Platform authorization headers, session cookies, provider credentials, and internal headers must never be forwarded into generated application code, and generated code cannot overwrite the routing cookie.

## Production routing

Deployment rows record execution history with `queued`, `building`, `deploying`, `succeeded`, `failed`, or `cancelled` status and an exact source SHA. `projects.active_deployment_id` identifies the version currently serving a project; the database requires that pointer to refer to a deployment of the same project. Staged production code is health-checked before activation. A failed later deployment does not replace the previous active pointer. Provider activation and database activation are separate steps, so a future concrete publisher needs reconciliation for an uncertain activation outcome.

`apps/dispatch` has only a dispatch namespace binding and apps-domain setting. `packages/protocol` maps `prj_<canonical Crockford ID>.<apps domain>` to the exact script name `project-<canonical Crockford ID>`. The deployment workflow must use that same helper. The dispatch Worker forwards the original request to the selected user Worker and has no database, GitHub, auth, or Sandbox binding.

## Infrastructure ownership

OpenTofu owns long-lived Neon, Hyperdrive, and dispatch namespace resources. Worker code deploys with Wrangler/CI. Application services and workflows use provider APIs for app-specific repositories, Sandboxes, production Workers, and future D1/R2 resources. See [platform infrastructure](platform-infrastructure.md).

## Current work vs architecture

This document describes durable architecture, not migration progress. The current implementation queue and remaining acceptance work live in [`../tasks/README.md`](../tasks/README.md). Historical migration logs and design decisions are non-authoritative; see the [documentation contract](README.md).
