# VibeEasy architecture

## Runtime boundaries

```text
agent / future console
        │
        ▼
apps/platform (Hono REST + MCP + Better Auth)
        ├── packages/db → Hyperdrive → PostgreSQL
        ├── GitHub App → private managed source repositories
        ├── headless IDE → Cloudflare Sandbox runtime → isolated container
        └── future deployment workflow → Workers for Platforms

production request → apps/dispatch → dispatch namespace → app user Worker
```

The platform Worker owns the control plane. REST and MCP adapters call the same application services. Authorization is checked before provider or Sandbox access. Durable VibeEasy state lives in PostgreSQL. A request ID follows each public HTTP request. Public resource IDs use UUIDv7 with type prefixes and canonical Crockford encoding from `packages/protocol`; alternate character encodings are rejected at the shared parser.

## Observability and correlation

Platform telemetry uses structured, allowlisted console objects. Each request has a `request_id`; each attempt has a `trace_id`; one logical operation has an `operation_id` that can continue across retries; each concrete error occurrence has an `error_id`. A client may supply a UUID `Operation-Id` header to correlate retries, and the platform returns the selected ID in that header. The ID is correlation metadata, not authorization or durable idempotency. Services receive context explicitly, so nested work retains authorized actor and app identifiers without isolate-global request state. Spans record duration and outcome for work such as workspace ensure and checkpoint; events mark meaningful state changes. Errors are captured once at the HTTP or MCP boundary, while lower layers enrich context and rethrow.

Events carry platform service, environment, and immutable release identifier. Deploy configuration stamps the Git commit SHA; local development uses `local`. Telemetry excludes request bodies, secrets, source, command output, and customer application logs. The latter remain a separate trust domain. Exporters and external error reporting are separate release work.

## Public errors and retries

`packages/protocol` defines each stable error code once with a safe title and detail, HTTP status, retry class, and reporting class. REST exposes these as RFC 9457 `application/problem+json` responses with `code`, `retry`, and `error_id`; MCP tool failures expose the same code and retry class in tool result content. Domain/tool errors are not MCP protocol errors. Messages are for people and may change; agents should branch on codes and retry classes. Unknown failures use `internal.unexpected`, and provider response bodies and causes never enter public error payloads.

Retry classes are `never`, `safe`, `backoff`, `inspect_first`, and `after_user_action`. A timed-out workspace command returns `execution_outcome: "unknown"` with `timed_out: true`: it may have started before the timeout, so inspect the workspace before retrying side-effectful work. Commands with known outcomes return `execution_outcome: "completed"` even if their exit code is nonzero. The canonical `execution.outcome_unknown` error remains available for failures where no command result can be returned.

## Source and execution

A managed private GitHub repository is the only durable source of an app. Its name is `vibeeasy/app-<full app UUID>`. `vibeeasy/dev` backs the mutable Sandbox checkout at `/workspace/app`; `main` backs immutable production builds. `workspace.checkpoint` commits and pushes development changes. The physical Sandbox may be recreated from GitHub; uncheckpointed edits are ephemeral.

```text
Headless IDE ──checkpoint──> durable source revision
                                  │
                                  ▼
                              Deployment
```

The headless IDE and deployment are separately usable domains inside the platform Worker. Deployment accepts an exact production source SHA and trusted repository identity from PostgreSQL. Its build port receives that immutable source, never a live IDE checkout. A future `production.deploy` source transition from `vibeeasy/dev` to `main` belongs to deployment orchestration and must resolve the resulting exact SHA before creating a build. Deployment builds use clean, deployment-scoped compute. The current deployment service records idempotent intent and coordinates build, staging, health verification, and activation through provider ports; concrete production adapters and public deployment transports remain future work.

The headless IDE application service under `apps/platform/src/ide` owns authorization, repository lookup, workspace semantics, telemetry, and per-app serialization. REST and MCP call this service. Its narrow workspace runtime interface is implemented under `apps/platform/src/sandbox` using Cloudflare's Sandbox SDK. Hydration, frozen pnpm installation, process and file operations, preview proxying, and GitHub outbound policy remain in that runtime implementation. Customer code executes only inside the Sandbox container. The trusted platform configures the exact managed repository path and its persisted numeric GitHub repository ID before Sandbox Git access. The outbound handler checks the exact smart-HTTP path and uses that ID to mint a one-repository GitHub App token outside the container. Missing or invalid repository IDs deny the request.

Each app also has an `AppCoordinator` Durable Object addressed by its internal app UUID. It owns a persistent FIFO lease queue for workspace mutation and hydration serialization; the IDE service acquires the lease after authorization, then calls the runtime. `ensure`, `readFile`, `listFiles`, `writeFile`, `exec`, and `checkpoint` hold the lease for their full hydration and operation sequence, including keepalive changes. `state`, `logs`, and `processes` remain observational and do not acquire a lease. Callers use a UUID ticket to poll for acquisition and receive an opaque lease token, which is released after the operation settles. A lost release is recovered when the 15-minute lease expires; abandoned queued tickets expire after 30 minutes. Operations must remain bounded within the lease lifetime to prevent overlapping work after expiry.

The pre-beta REST workspace resource is `/v1/apps/:appId/workspace`. It provides status, `POST /ensure` for a live preview, `POST /exec`, `POST /checkpoint`, file read/write/list routes, and observational logs/process routes. File reads and writes are bounded to 1 MiB. Exec accepts an argv array and runs in the workspace checkout; the REST contract does not accept an alternate working directory. Ensure returns a signed `preview_url` and a public workspace ID. Workspace, checkpoint, logs, and process responses omit repository revisions and runtime process identifiers.

Preview traffic uses the dedicated `sandbox.vibeeasy.dev` origin; API, auth, and MCP use `api.vibeeasy.dev`. A signed, expiring `/s/<token>/` URL establishes a secure routing cookie on the preview origin. That cookie routes absolute Vite assets, HMR requests, and application paths to the same Sandbox. Requests without valid preview credentials do not reach a Sandbox. The API origin never serves preview traffic. Platform authorization headers, session cookies, provider credentials, and internal headers must never be forwarded into generated application code, and generated code cannot overwrite the routing cookie.

## Production routing

Deployment rows record execution history with `queued`, `building`, `deploying`, `succeeded`, `failed`, or `cancelled` status and an exact source SHA. `apps.active_deployment_id` identifies the version currently serving an app; the database requires that pointer to refer to a deployment of the same app. Staged production code is health-checked before activation. A failed later deployment does not replace the previous active pointer. Provider activation and database activation are separate steps, so a future concrete publisher needs reconciliation for an uncertain activation outcome.

`apps/dispatch` has only a dispatch namespace binding and apps-domain setting. `packages/protocol` maps `app_<canonical Crockford ID>.<apps domain>` to the exact script name `app-<canonical Crockford ID>`. The deployment workflow must use that same helper. The dispatch Worker forwards the original request to the selected user Worker and has no database, GitHub, auth, or Sandbox binding.

## Infrastructure ownership

OpenTofu owns long-lived Neon, Hyperdrive, and dispatch namespace resources. Worker code deploys with Wrangler/CI. Application services and workflows use provider APIs for app-specific repositories, Sandboxes, production Workers, and future D1/R2 resources. See [platform infrastructure](platform-infrastructure.md).

## Current work vs architecture

This document describes durable architecture, not migration progress. The current implementation queue and remaining acceptance work live in [`../tasks/README.md`](../tasks/README.md). Historical migration logs and design decisions are non-authoritative; see the [documentation contract](README.md).
