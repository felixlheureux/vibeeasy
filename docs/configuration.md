# Configuration and policy ownership

Deployment observation uses the existing committed `VIBEEASY_APPS_DOMAIN` for
canonical public production URLs; it is projected to Platform and Dispatch. Development/test Live hosts are `prj-<payload>.apps.vibeeasy.dev`; production configuration reserves `apps.vibeeasy.com`, and local uses `apps.localhost`. Public Project IDs remain `prj_<payload>`. The fixed DNS separator mapping belongs to contracts; `appsDomain` belongs to EnvironmentConfig and projects to Platform, Dispatch and development OpenTofu. Preview ingress receives no application-domain variable or Dispatch binding.
It adds no provider coordinates or secrets. The public history
allocation lives in contracts: default 20, maximum 100 releases, cursor maximum
512 characters, and exactly six steps per release. SQL bounds the page and step
collection before serialization. Provider/output quotas do not govern a database
history page. Discovery context ceilings track the three added observation
decisions, not an operator-tunable runtime budget.

This document owns the repository rule for **where configurable values, product safety limits, runtime tuning, public contract bounds, and hard security/correctness invariants belong**.

`PUBLIC_ERROR_EXPLANATION_LIMITS` in contracts owns public error explanation
bounds: escaped JSON UTF-8 messages 512 bytes, labels 96 bytes, four causes and
4096 bytes total. Traversal is bounded to eight levels, sixteen nodes and four
aggregate children. These are wire/privacy safeguards shared by REST/MCP,
independent of private diagnostic graph limits and runtime quotas. They have no
environment override. Optional explanation and request correlation fields retain
parsing compatibility with older responses; strict older clients must refresh
their error contracts to consume new fields.

The objective is not to make every number configurable. The objective is to prevent operational/product behavior from being scattered across unrelated hard-coded literals while also preventing security and protocol invariants from becoming casually operator-tunable.

`@vibeeasy/config` is the typed owner of environment coordinates, the projection inventory, resource quotas, and runtime tuning. Public hostnames are committed; provider IDs (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`, `NEON_REGION_ID`) come from the selected Doppler config and are validated before projection. The package contains no public wire schemas or provider implementations.

The dashboard's developer profile is separate from deployment environment selection. `dashboardDevelopmentProfile` owns loopback origin/port and the sole allowed local or deployed-development Platform service target. `LOCAL_POSTGRES.connectionUrl` owns the fixed local launcher database URL matching the committed Compose service; an explicit override is validated against the same local target. `VIBEEASY_DASHBOARD_CONFIG` selects the Vite input explicitly; the cloud profile requires a development account coordinate and Cloudflare developer token and emits only a remote Platform service binding. Launcher readiness and owned-child shutdown budgets belong to `scripts/dashboard-dev.ts` as local tooling constants; local log tail, line, file, and run-retention limits belong to `scripts/local-dev-services.ts`. Type generation, local development, cloud-backed development and deployment use separate generated Wrangler outputs so ordinary checks cannot inherit a remote binding.

`DASHBOARD_URL` is the single human origin (`dash.vibeeasy.dev`) in deployed environments. Dashboard Wrangler generation projects it and the selected Platform URL as server-side Worker variables. The current deployment selects development upstreams; later cutover selects production upstreams without changing `DASHBOARD_URL`.

`DASHBOARD_URL` is projected to the dashboard and Platform Workers (Platform uses it for its retained dashboard authorization boundary); `BETTER_AUTH_URL` belongs to Auth and Platform. Dashboard credentials travel through the same-origin BFF and Platform service binding, so cloud-backed loopback development does not require an Auth browser callback coordinate.

The browser imports only `@vibeeasy/config/browser`. Its committed dashboard query policy uses zero identity freshness so each mount/focus can verify the session, 30-second product freshness, five-minute inactive retention, and at most one transient read retry. These are typed product defaults, not browser environment variables. Dashboard routing uses same-origin `/api/` and Worker bindings. Vite projects only the public, copy-only assistant connection URL from `getDerivedCoordinates(getEnvironmentConfig(...))` for the selected local/cloud/deploy profile through `lib/env.ts`. This URL is not a browser fetch target or credential; no secret-bearing `VITE_*` input is added. Cloud and deployed dashboard builds use development coordinates, matching the enforced Worker deployment selection. Neither browser nor Worker configuration projects hosted preview coordinates. Task 513 records development retirement and its provider receipts.

`dashboardQueryPolicy.activeReleaseRefreshMs` owns the five-second visible-tab
deployment refresh interval. Only observed unstable releases enable it;
terminal/empty views and failed reads stop polling. It has no environment override.
`dashboardQueryPolicy.workingAppReadinessRefreshMs` independently owns the
five-second visible-tab startup observation cadence. It follows the existing
conservative active-release cadence. Provider convergence has no assumed
two-second guarantee. Only starting/connecting views enable it; cold/stopped, available,
settled application failure, failed reads and loaded frames disable it. It bounds
observation frequency, not provider convergence latency, and has no environment
override. Read retries retain the common bounded policy; capability POSTs never
poll or retry on a timer.


Project template source descriptors are immutable PostgreSQL catalog metadata backed by retained platform build artifacts. They are not Worker environment coordinates or R2 publication secrets. Initial Git identity/date, artifact digest and reserved staging path are correctness constants owned by the registry/bootstrap, not runtime tuning. Bootstrap reuses the existing Git operation deadline and headroom. No legacy source-repository metadata remains. The Worker environment-read scan checks executable JS/TS source; retained template JSON is customer application data, whose embedded build scripts may read Node environment variables. The tracked-secret-file scan still covers every file.

OpenTofu provisions the private durability bucket (`snapshots-dev`/`snapshots-prd`). The Platform Worker has separate typed bindings `DEVELOPMENT_DB_SNAPSHOTS` for logical D1 artifacts and `DEVELOPMENT_SOURCE_BACKUPS` for the internal DirectoryBackup capability; local development projects both to `snapshots-local`. Source objects use the adapter-owned correctness prefix `development-source/v1/` and format `tar+zstd/1`. Neither the Sandbox nor generated application receives R2 credentials. The source capability supplies checkpoint durability; normal cold hydration restores the exact current internal backup without GitHub configuration. Platform secret projection accepts only retained optional diagnostics, App-auth and production-provider secrets; the preview signing secret is removed. No GitHub coordinates, keys or Octokit packages have a runtime owner. The repository release SHA remains independently derived from the platform checkout.

Auth's OAuth provider foundation binds `OAUTH_KV` from OpenTofu's `oauth_kv_id` output through the Auth-only derived coordinate `VIBEEASY_OAUTH_KV_ID`. Deploy configuration rejects missing/placeholder IDs; local/type generation uses a local KV binding and never inherits a deployed ID. Issuer/resource reuse `BETTER_AUTH_URL` and `MCP_RESOURCE_URL`, and scopes reuse `agentScopes` plus `offline_access`. No provider secret or OAuth timing environment variable is added. The pinned provider owns its default lifetimes (one-hour access tokens, thirty-day grants/refresh tokens, ninety-day dynamic registrations, ten-minute authorization codes); application policy overrides require an explicit later decision. Auth commits `global_fetch_strictly_public`; its compatibility date also supports the provider's fetch cache option. Public MCP OAuth routing uses this provider exclusively. Better Auth configuration contains only human identity/session behavior and PostgreSQL-backed session rate limiting; no MCP resource, issuer-path or JWKS configuration belongs in its options.

The provider's `onError` hook suppresses default wire-error warnings and forwards
only selected CIMD infrastructure evidence to the existing request-local protected
Auth capture. Pinned HTTP429/5xx and timeout/network explanations retain finite
`oauth_category`, `reason`, phase and optional status; malformed/unsupported metadata
and ordinary invalid client/token/scope remain quiet. No metadata URL, Request,
headers, token or protocol body is copied. Unknown metadata detail is not evidence
of infrastructure failure. Pinned1.2.1 also emits CIMD/client-renewal/revocation
warnings outside that hook, so Auth observability/raw log collection stays disabled.
Do not enable raw provider logs without reviewing those warnings/upstream boundary.

Auth token-validation RPC uses the existing provider and existing method. With both
Workers'2026-09-21 compatibility dates, enhanced error serialization carries a
small `authOrigin` delivery receipt on a bounded, exact-token-redacted error.
The original source stack is captured in Auth; a scheduled receipt links the
Platform caller's `oauth.token_validation_failed` status record without a second
Sentry occurrence. Missing/not-scheduled receipt leaves Platform responsible for
one RPC failure capture. Scheduling is not ingestion or proof of delivery; existing
SDK delivery-failure reporting remains. No retry, new public error/schema,
configuration knob, token validation mechanism or compatibility-date change is
introduced. Task470 owns matching hosted/source/caller retrieval after rollout.

`QuotaPolicy.deployments` owns build allocations: 8 MiB total decoded source/artifact
bytes, 4 MiB per regular file and 1,024 files/entries. Encoded artifact transport is
bounded separately for base64/JSON expansion. The command kill policy reuses the workspace
output allocation, and build lifetime reuses the deployment timeout. Private failed-build
diagnostics retain two fixed 8 KiB tails in `build-tooling/runner.mjs`; the native
reader/event ceiling is 112 KiB for JSON escaping. These local diagnostic bounds
are independent of the unchanged command kill quota and have no environment override.
The [operator runbook](beta-defect-runbook.md) owns access/privacy instructions. The existing
native group-cleanup budget is reserved within that absolute deadline. These defaults
have no environment-variable overrides. Package manager, build command, user isolation,
regular-file policy, format and cryptographic provenance are correctness contracts.

The Platform-only `DEPLOYMENT_ARTIFACTS` R2 binding uses the existing OpenTofu-owned
snapshots bucket with a distinct deployment artifact prefix. It is not forwarded to
customer compute. `DeploymentBuildRunner` owns separate credential-free compute/image;
it never reuses `ProductionMigrationRunner` or the mutable Project Sandbox.

Native supervisor stderr and combined managed-startup evidence keep their existing fixed 4 KiB bounds and original absolute deadlines. Restricted startup records reuse build-tail sanitization with that smaller allocation, including known transient auth-secret masking. There is no new diagnostic timeout, environment variable or provider resource. Platform and its native test provider/consumer use compatibility date `2026-09-21`, enabling enhanced error serialization without a new flag; original stacks still need source capture.

## Central rule

Server defect capture uses separate optional runtime secrets `SENTRY_AUTH_DSN`
and `SENTRY_PLATFORM_DSN`. Local/test runs may omit them; explicit server
deployments require valid, distinct projects and DSNs. Each secret projection
contains only its owning DSN. `SENTRY_AUTH_TOKEN` is a Doppler tooling-only
credential. Optional `SENTRY_VERIFICATION_TOKEN` is a separate tooling-only
verification credential for hosted event and symbolication acceptance; deployment
does not require it. `SENTRY_ORG`, `SENTRY_AUTH_PROJECT` and `SENTRY_PLATFORM_PROJECT` are
tooling-only Doppler coordinates. The upload projection translates the selected
project into the CLI's `SENTRY_PROJECT`; it never reaches Worker vars, secret
bulk, containers or browser code. Existing `VIBEEASY_RELEASE` is also the Sentry
release, without a service suffix.

Beta alert configuration reuses the existing Sentry projects and notification
integration. Task 113 used the operator's explicitly updated verification token
for alert writes and owned synthetic-issue regression tests; tooling must never
broaden scopes automatically or forward this credential to runtime/browser code.
The [beta defect runbook](beta-defect-runbook.md) owns the configured rules,
channel and issue diagnosis; alert throttling is Sentry policy, not runtime config.

Deployment fails before publication when Sentry configuration is missing.
It builds once with maps, injects debug IDs, uploads to the selected project
and deploys those same bytes without another bundle/minify step. Upload
credentials are isolated from Wrangler's environment. Private temporary
artifact directories are removed on success/failure. An uncertain Worker
publication requires serving-version inspection before replay.

Dashboard deployment adds `SENTRY_CONTROL_PANEL_DSN`, an intentionally public Doppler ingestion coordinate, and tooling-only `SENTRY_CONTROL_PANEL_PROJECT`. `buildDashboardSentryConfig` projects only DSN, exact existing Git release, development environment and the validated Sentry envelope endpoint through Vite defines and `lib/env.ts`; local/cloud-backed development omits browser ingestion. No `VITE_*` or dotenv input exists. The same build defines the Worker CSP's single additional `connect-src` endpoint. Upload/read tokens never reach Vite or dashboard Worker vars. The existing pinned Sentry CLI injects/uploads the completed `dist/client` bytes, validates debug IDs, removes all client maps even on failure, and publication proceeds only after successful upload, without rebuilding the client. Ordinary deterministic builds require no Sentry access. `scripts/deploy-platform.ts development --dashboard-only` limits rollout/probe cleanup to the dashboard, without touching Auth, Platform or customer resources.

The browser reporter owns local serializer safeguards: 32 exception nodes, eight
levels and eight aggregate children, 16 KiB input text/stack inspection, escaped
UTF-8 messages bounded to 512 bytes and types to 128 bytes, and 60 retained frames
shared across the outbound graph. Asset URLs are capped at512 characters. The
whole event has a64KiB JSON byte budget; overflow retains causal text, the
originating frame and its matching debug ID, with an incomplete marker.
These privacy/allocation limits have no
environment override. Incomplete graphs/text are marked explicitly.

The browser event policy preserves an explicitly empty `user.geo` to prevent Relay from adding connection-derived location; [frontend architecture](control-panel-frontend.md#errors-recovery-and-sentry) owns that privacy boundary and its hosted proof.

Sentry collection is a code-owned privacy invariant, not operator tuning.
Request/header/cookie/body/query/user/SQL/source/locals collection is disabled;
default integrations, tracing, logs, metrics and client reports are disabled or
dropped. Outbound events contain only safe operational correlation and compiled
stack coordinates, useful redacted messages/types, linked causes/aggregates and
selected operational evidence. Exception traversal/text/UTF-8 and event frame
bounds are private code-owned serializer safeguards, aligned with the private
Platform projection; they add no deploy-time option. Native private logs retain
their redacted exception detail. The adapter uses the SDK's bounded two-second
flush in `waitUntil`; it introduces no product timeout or retry.

Auth/Platform reconstruct events with constant `sdk.settings.infer_ip = never`
and an empty `user.geo` marker, matching browser inference suppression. These
markers prevent Relay from adding the SDK delivery connection's IP/location;
they copy no incoming user identity or geo fields. They are code-owned safeguards,
not environment tuning. Explicit trusted original-client context for attack
investigation remains separate work; these events cannot attribute an attacker IP.

`deploymentWorkflowConfig` in `@vibeeasy/config` owns the Platform Workflow
projection shared by base/local/type/deploy configuration. Wrangler deploys the
domain class and Workflow resource together; no OpenTofu Workflow or Queue is
introduced. Names use `deployment-local`, `deployment-dev`, `deployment-prd`,
and `deployment-test`. `QuotaPolicy.deployments.maxConcurrentDeployments` projects
into native Workflow `concurrency.limit` and the same Worker variable. The beta
default remains one; the validated range is 1–100, within the current Free account
ceiling (Paid accounts have a larger ceiling). Generation validates the canonical
policy before emitting configuration; type generation always uses the default.
One active deployment and one latest desired queued release per Project are fixed
correctness invariants, enforced by Project-row locking and a PostgreSQL partial
unique index, not tunable quotas. The old per-Project/per-user deployment queue
variables are rejected as obsolete.

`RuntimeConfig.deployments` owns contention-only admission retries: a 30-second
constant delay and 10,000 retries. Exhaustion leaves durable queued truth and
requires a Workflow restart at admission after the blocking claim settles.
Uncertain provider work keeps its claim; no expiry releases it. Admission DB errors
stop for inspection instead of entering the contention retry path. Phase retry and
cancellation semantics remain independent. Success/termination and error retention
are explicitly three days; PostgreSQL history outlives this execution evidence.

Before adding or changing a meaningful timeout, size, count, TTL, retry interval, concurrency limit, provider coordinate, hostname, feature/runtime knob, or other operational constant, classify it first:

```text
Does changing it alter the public wire/API contract?
→ @vibeeasy/contracts

Is it a security/correctness invariant operators must not casually tune?
→ owning code/contracts, usually a named constant + tests

Is it a product resource/safety allocation?
→ QuotaPolicy in @vibeeasy/config

Is it operational/runtime tuning that may reasonably vary by environment or deployment?
→ RuntimeConfig in @vibeeasy/config

Is it an environment coordinate, provider ID, hostname, secret ownership rule, or deployment projection?
→ EnvironmentConfig / CONFIG_CONTRACT in @vibeeasy/config

Is it merely a local implementation detail with no product/operational meaning?
→ named local constant in the owning module
```

Do **not** leave a meaningful product/runtime value as an unexplained numeric/string literal merely because only one caller currently uses it.

Do **not** create an environment variable merely because a value is named. Configuration ownership and deploy-time overrideability are separate decisions.

## Canonical configuration model

Hosted preview host contracts, environment fields, signing-secret projection and
Wrangler deployment unit are removed. The obsolete `preview` environment
alias is rejected. Task 513 records development publication and retirement,
including the staged shared-certificate rotation described by the infrastructure owner. Local
auth uses the fixed LOCAL_APP_ORIGIN; production URLs keep their separate
appsDomain/contracts owner. Dashboard asset CSP forbids frames and preserves
same-origin auth, Sentry ingestion and query redaction.

After Task 118, `@vibeeasy/config` owns these categories:

```text
EnvironmentConfig
= environment-specific committed hostnames and flags
= service URLs, hostnames, provider/account coordinates, sleep policy, etc.

CONFIG_CONTRACT
= source/owner/destination/forbidden-destination inventory
= secrets, operator credentials, public config, derived values

QuotaPolicy
= VibeEasy product resource/safety allocations
= counts/bytes/items/concurrency limits that protect users/platform resources

RuntimeConfig
= operational timing/behavior tuning
= timeouts, TTLs, heartbeat/lease intervals, provider-runtime timing knobs
```

`@vibeeasy/config` is **not** a generic `common` package. It must not absorb domain logic, provider implementations, arbitrary constants, DTOs, or utility helpers.

## QuotaPolicy naming

`QuotaPolicy.workspace.maxSourceArchiveBytes` bounds compressed checkpoint source
downloads before R2 acquisition. The shared default is 16 MiB, a conservative
initial product allocation above the observed 181,320-byte Project archive in
Task 386, not a measured browser expansion/memory guarantee or provider limit.
The stream also enforces the exact recorded byte count. Browser conversion must
reuse this compressed-byte policy and separately bound expansion and retained
output. Capture/restore limits are unaffected. No environment flag or read timeout
was introduced.

Do not use beta/release-stage names for durable safety concepts.

Preferred:

```text
QuotaPolicy
ProjectQuota
DeploymentQuota
WorkspaceQuota
ObservationQuota
SnapshotQuota

DEFAULT_QUOTA_POLICY
resolveQuotaPolicy(...)
getQuotaPolicy(...)
```

Deploy-time quota variables, when genuinely required, use the durable VibeEasy namespace:

```text
VIBEEASY_QUOTA_*
```

Do not introduce new `BETA_QUOTA_*`, `BetaPolicy`, `BetaBrowserPolicy`, or similar names. The former beta naming has been removed from active configuration.

Quotas are product safety policy, not billing plans, pricing entitlements, or provider maximums.

Starter/capability inclusion belongs to the Projects domain's internal entitlement
policy, separate from `QuotaPolicy.projects`. Current code includes the four beta
starters and supported Database/App accounts; unknown future rights fail closed
for new grants. These authorization defaults have no environment override, price,
plan name, provider ID or billing secret. Future durable rights must be read from
the mutation's PostgreSQL scope under the existing Workspace lock. Public catalog
availability and canonical entitlement errors belong to contracts, not RuntimeConfig.

## RuntimeConfig ownership

Runtime tuning belongs in one typed object instead of repeated literals across adapters/services.

Typical examples:

```text
workspace command/install/Git/dev-server timeouts
operation deadline/headroom
coordinator lease/heartbeat/waiter timing
snapshot export/import/transfer timing
```

A runtime value does not automatically need a Worker variable. Prefer a typed committed default when all environments should use the same value.

`QuotaPolicy.snapshots.maxSnapshotBytes` bounds logical development-D1 SQL artifacts. `RuntimeConfig.snapshots` owns export, import, and transfer deadlines. SQL format version and SHA-256 content identity are fixed correctness invariants; the bucket name is an environment coordinate following `docs/resource-naming.md`.

Promote a runtime value to `EnvironmentConfig` / `CONFIG_CONTRACT` only when there is a real operational reason to vary it by environment/deployment without a code release.

## Public contract bounds stay in contracts

Values that define what callers may send/receive are part of the public contract, not runtime configuration.

Examples:

```text
maximum verification image width/height
maximum public cursor length
maximum tool input string length
maximum array size encoded directly in a public schema
allowed enum values
public ID grammar
```

If the application/runtime also needs a stricter internal resource bound, that separate bound belongs to QuotaPolicy or owning implementation policy. Do not make a public Zod/schema contract depend on mutable deploy-time environment configuration.

## Security and correctness invariants are not knobs

Auth's native OAuth form ingress owns a fixed 64 KiB encoded-body safety cap in `apps/auth/src/pages.ts`, applied before form parsing. The same cap bounds authorization continuation query bytes before provider parsing; continuation can exceed the shared 8 KiB credential-only ingress cap and preserves long state/repeated parameters without trimming. Consent carries only the provider handle and decision. Provider consent transactions expire after ten minutes and use Secure HttpOnly host-only binding cookies; no consent-remembering secret or timing override is configured. Credential fields still use the shared sign-in schema, independent of signup password policy. The form Origin check, strict-origin referrer policy and CSP are fixed security behavior, with no environment override. The CSP permits only same-origin stylesheet/font/brand assets for the shared Vega UI; scripts remain disallowed. Signup uses the same encoded form cap and the canonical signup schema.

Dashboard credential requests use the canonical encoded byte cap and credential schemas in `packages/contracts/src/auth.ts` at both BFF and facade ingress. Host-only HttpOnly Path=/ cookie projection, Secure on HTTPS, same-origin mutation checks and bodyless browser success are fixed security invariants, not runtime toggles. No dashboard continuation nonce, TTL or token policy exists.

Security requests reuse the same encoded credential-body cap. `ControlPanelChangePasswordSchema` bounds current/new strings to 128 characters, matching pinned Better Auth's default ceiling, and composes the canonical signup minimum for the new password. Password bytes are not normalized. The strict fieldless revocation schema rejects caller-supplied session selectors. These are public/security bounds, with no new runtime settings or environment projection.

Auth/dashboard Wrangler configuration disables automatic invocation logs because their messages include request URLs with continuation correlations. Dashboard deployment retains custom logs; Platform's query-free structured telemetry remains unchanged. Operator tails must strip queries/cookies/bodies before reporting or recording. Do not enable raw URL invocation logs as a troubleshooting shortcut.

Keep these fixed unless a deliberate architecture/security task changes them:

```text
no customer browser recording in platform telemetry
preview-origin/domain confinement
one-page/session trust assumptions
cryptographic algorithm/version rules
provider/internal IDs remaining server-side
source-root confinement
required authorization checks
atomicity/concurrency correctness rules
```

Use named constants/types/tests where helpful, but do not move them into runtime configuration merely to eliminate a literal.

## Local implementation constants are allowed

Not every number belongs in config.

A local named constant is appropriate when the value is an implementation detail and changing it does not represent a product, operator, environment, contract, quota, or security decision.

Examples may include an internal scan batch size or encoding detail. The owning module should name it when the meaning is otherwise unclear.

The smell is not "a number exists in code". The smell is "the same operational/product concept has multiple independent values or no clear owner."

## Single-owner rule

One semantic knob has one authoritative owner.

Bad:

```text
QuotaPolicy.workspace.maxOutputBytes = 1 MiB
IDE service hard-codes 512 KiB
Runtime producer hard-codes 512 KiB
```

Good:

```text
QuotaPolicy.workspace.maxOutputBytes
  ↓
application/runtime composition
  ↓
IDE service / WorkspaceRuntime
```

If a provider has a lower hard ceiling, enforce the provider ceiling separately and validate that VibeEasy config cannot exceed it where appropriate.

`QuotaPolicy.observation` owns bounded code outline count/depth/text bytes,
references and diagnostics. Native image raster/file limits are fixed in
`@vibeeasy/contracts` and enforced by the descriptor reader from Task430; they do
not depend on the retired remote screenshot policy. Browser Run session quotas,
event/DOM/screenshot allocations and runtime timers have no remaining consumer
and are removed. Retired `VIBEEASY_QUOTA_BROWSER_*` and
`VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_*` overrides fail closed.

The Project coordinator retains one latest clean-completion token/epoch receipt as internal correctness state, atomically with release. The next clean release replaces it; acquisition and eviction retain it. This is a fixed bounded evidence policy, not a tunable request-history quota or TTL. Missing/superseded evidence never proves success. Completion reconciliation makes one release attempt and at most one read; coordinator clocks and product quotas are unchanged.

`RuntimeConfig.workspace` owns command, Git clone/operation, dependency install, and dev-server readiness timing. `RuntimeConfig.operations` owns the overall operation deadline and minimum headroom. `RuntimeConfig.coordinator` owns lease duration, heartbeat extension and client interval, waiter lifetime, retry interval, and the distinct admission-wait budget for workspace clients using the ProjectCoordinator. Preview token timing is removed with hosted ingress. These are sibling groups with explicit units. The coordinator schema requires at least two heartbeat intervals within the lease and extension durations, and rejects retry intervals that reach waiter expiry. These committed defaults have no new environment-variable projection. Admission consumes one fixed `admissionWaitMs` deadline (60 seconds by default), including epoch lookup, polling and recycle waits. It must exceed `retryAfterMs` and is independent of the active lease, native operation, checkpoint and test clocks. The epoch lookup returns the coordinator clock; the client translates only its remaining local budget onto that clock once. Durable admission validation, waiter expiry and cancellation tombstones use the coordinator deadline; the original local deadline and timer still bound lookup and polling. Cross-isolate wall clocks need not agree. Polling never extends either deadline. Cancellation confirmation uses at most one retry interval; a missing confirmation stops the caller without replay, with waiter expiry and the original admission deadline as durable fallback. Cancellation tombstones expire at that deadline; delayed acquisitions must carry the same deadline and cannot revive the ticket after pruning. Platform enables `enable_request_signal` without changing its compatibility date. HTTP/MCP composition passes the request signal and a narrow `waitUntil` cleanup capability; only the bounded cancellation cleanup is retained on disconnect.

Platform's committed Wrangler config explicitly enables `durable_object_io_tasks_prevent_eviction` at compatibility date `2026-09-21`. Pending DO RPC/fetch, Service Binding calls, container monitors, `waitUntil` promises and timers can protect post-disconnect DO lifetime for up to 15 minutes per operation. This provider safety net does not establish settlement, exactly-once delivery or durable execution; ProjectCoordinator effects and recycle/reconciliation remain authoritative. Local Platform Wrangler/Miniflare/workerd tooling must support the October 1 behavior independently of the pinned Worker compatibility date.

The Platform Wrangler deployment generator owns development Workers Logs and tracing settings: invocation logs and `observability.traces` are explicitly enabled with full development sampling. Cloudflare automatically records RPC session/method spans across Workers and Durable Objects; `observability.enabled` alone does not enable tracing. The same projection sets `redact_query_string: true` to keep signed URL credentials and customer query values out of request URLs in logs/traces. No custom tracing SDK or customer arguments/results are added to spans. The operator's `CLOUDFLARE_API_TOKEN` for `pnpm diagnose` requires account-level Workers Observability Write; it is not projected into Worker runtime configuration.

Runtime timeouts received another 30 seconds of headroom at the human's explicit request during Tasks 310/319. The shared operation deadline is 210 seconds; checkpoint is 330 seconds; command, dependency install and dev readiness are each 120 seconds. Semantic readiness is 90 seconds; Git operation/clone budgets are 60/55 seconds. Snapshot export/import/transfer are 90/90/60 seconds. Deployment total/health/health-request budgets are 630/60/35 seconds. These remain nested absolute deadlines, not additive extensions after expiry. Lease, heartbeat, idle lifetime, cleanup reserve, retry cadence and unknown-outcome inspection semantics remain unchanged. The retained App cache correction reduced isolated frozen install from 114.5 seconds to 15.4 seconds; exact App startup on the prior 0.5-vCPU instance took 44.9 seconds to health in the cloud and 55 seconds in an offline CPU-constrained reproduction.

`RuntimeConfig.operations.checkpointTimeoutMs` owns one absolute 300-second budget across checkpoint quiescence, source preparation, DirectoryBackup capture and streaming source-object verification, DB export/transfer, PostgreSQL staging/finalization, and runtime restart. Each provider phase retains its smaller ceiling within that budget. Expiry after an ambiguous external side effect requires inspection rather than automatic replay.

`RuntimeConfig.workspace.semanticReadyTimeoutMs` bounds language-server initialization, project-load progress, and project-info synchronization. Its default is 90 seconds: an isolated native standard-1 cold starter query took 26.6 seconds during development acceptance, leaving insufficient margin under the former 30-second budget. This remains a bounded product deadline; acceptance assertions and retry/unknown-outcome handling are unchanged. The resolved runtime config reaches workspace preparation and the image bridge at launch; public symbol count/name/file limits remain in `@vibeeasy/contracts` and are passed to the bridge as launch arguments.

The same semantic timeout also bounds definition and reference requests. `@vibeeasy/contracts` owns their public 200-location result cap; the bridge receives it at launch. A result past that cap is marked truncated rather than presented as a complete set.

The semantic timeout also bounds each diagnostics operation. Public diagnostic count (200), message length (400 characters), and scanned source file count (100) belong to `@vibeeasy/contracts`; the bridge receives these bounds at launch. The source generation and freshness barrier are correctness invariants, not operator settings.

Dev-server readiness failure capture uses small fixed byte and observation-time caps in the Sandbox process adapter. These bound best-effort private evidence collection before cleanup; they do not change the configured generated-application readiness timeout or become deploy-time tuning knobs.

Each internal readiness probe permits up to ten seconds for native admission, supervision and output settlement, clipped by the original role-readiness deadline. Curl's HTTP request remains limited to one second. A completed application response is still required; an uncertain probe cannot certify readiness or trigger automatic replay.
Dev-server quiescence verifies that the supervised pnpm process leads its own Linux process group, then sends SIGTERM to that group so Vite and workerd stop with it. After five seconds it escalates to SIGKILL if needed. Local D1 migration or checkpoint export proceeds only after the group has exited and runtime inspection finds no canonical dev process.

Do not duplicate defaults in several constructors/modules/tests. Tests should import/build the canonical typed config or intentionally supply explicit overrides.

## Provider limits versus VibeEasy policy

Provider limits are external constraints, not automatically VibeEasy defaults.

For a value influenced by Cloudflare/GitHub/Neon/etc.:

```text
1. verify current official provider limit/behavior when material;
2. choose the VibeEasy product/runtime value deliberately;
3. keep the provider ceiling and VibeEasy policy conceptually separate;
4. validate cross-field/provider-safe relationships where necessary.
```

Never name a VibeEasy product quota after a provider merely because the current implementation uses that provider.

## Raw environment access

Application/domain/provider code must consume typed configuration objects/capabilities. Do not scatter raw Worker Env or `process.env` parsing through business modules.

Raw environment/config parsing belongs at established composition/loading seams. Parse units and numeric types once, fail closed for invalid required values, then pass typed values downward.

## Adding a new configurable value

Before coding, answer:

```text
What semantic category is this value?
Who owns it?
Is it already represented by an existing config/policy field?
Does it need deploy-time overrideability, or only a canonical typed default?
What unit is encoded in its name/type?
What valid range/cross-field relationship must be checked?
Which consumers must receive the same canonical value?
Does changing it alter a public contract or security invariant instead?
```

If the answer implies a new `@vibeeasy/config` field, update the typed schema/defaults/tests and `CONFIG_CONTRACT` only when the value is actually projected to deployment/runtime environment variables.

## Review checklist

For every material change, reviewers/agents should ask:

```text
Did this change introduce a meaningful timeout/limit/TTL/retry/count/size/hostname/provider coordinate?
Is that concept already owned by QuotaPolicy, RuntimeConfig, EnvironmentConfig, contracts, or a security invariant?
Did the implementation duplicate an existing semantic value with a new hard-coded literal?
Did we accidentally make a security/public-contract invariant operator-configurable?
Did we create an env var without a real environment-specific need?
Are units explicit (`Ms`, `Bytes`, counts, seconds) and validated once?
Do all consumers receive the same typed canonical value?
Would changing this value later require hunting through unrelated modules?
```

When the last answer is yes, the ownership is probably wrong.

Directory-list entry and UTF-8 JSON byte budgets are public wire guarantees (`MAX_LIST_ENTRIES`, `MAX_LIST_BYTES` in `@vibeeasy/contracts`), with 200 entries and 32 KiB chosen for a compact navigation view. They are not environment variables. Listing reuses the existing workspace command lifetime and operation deadline, including preparation and cleanup headroom.

## Native Project Sandbox policy

`packages/config/src/project-sandbox.ts` owns the named image key `project`, native `standard-2` instance, startup PATH/HOME and generated Containers application `vibeeasy-<environment>-project-sandbox`. The human-authorized size is one vCPU, 6 GiB memory and 12 GB disk, up from the prior half-vCPU standard-1. Clean build and production-migration compute use the same standard-2 size. The native schema has no equivalent per-application `max_instances` field; a start option is not an enforced Project quota. Wrangler owns the application projection; OpenTofu does not manage this dynamically generated application. Local/types/deploy modes share the Dockerfile and repository-root build context.

Development Playwright's package/browser pin belongs to
`apps/platform/image-tooling/playwright/package-lock.json` and its Dockerfile
installation. `PROJECT_SANDBOX_POLICY.startupEnv.PLAYWRIGHT_BROWSERS_PATH` supplies
the image-owned browser path to explicit native execution environments; the
Dockerfile sets the same path for image installation. `sandbox/native-io.ts` owns
the absolute ESM entry and ephemeral verification root, separate from Project
source/local D1. These are fixed image/filesystem coordinates, with no operator
override or new timeout/quota/instance policy. Production build/migration images
do not install Playwright or Chromium.

The existing git-owned `SANDBOX_SLEEP_AFTER` is the sole provider-fallback inactivity coordinate, parsed as a positive integer seconds/minutes/hours duration up to the native six-hour maximum. `ProjectSandbox` reapplies it after DO restart. Finite owned-work holds persist one correlation token and its original deadline, bounded by `RuntimeConfig.operations.checkpointTimeoutMs`. Retrying cannot extend that deadline. One DO alarm refreshes inactivity halfway through the configured duration until expiry; it neither wakes cold compute nor destroys compute nor grants a coordination lease. Readiness abort timers are cleared after completion so they do not keep an idle DO active.

Native execution uses one provider-local environment owner for PATH/HOME, Git's noninteractive setting, pnpm's store and the canonical development D1 path; callers add only their intended tool variables. Worker bindings/secrets are never copied into container environment. Commands and file I/O carry an absolute deadline into the DO. The existing command budget includes group shutdown and pipe draining; the ten-second TERM/KILL cleanup ceiling is a correctness detail inherited from checkpoint quiescence, capped to one quarter of a foreground command's remaining budget. Foreground namespace shutdown reserves part of that cleanup budget for pinned-kernel observation and reply transport; guest-home cache ownership is established in the image, while runtime source preparation changes only root-owned entries. Readiness reserves cleanup within its existing budget. No new environment knob or independent full timeout is introduced.

Image-owned native helpers use a fixed unprivileged Project UID (10001) for customer entry paths. Its home and Corepack cache are separate from the protected root command receipts and immutable image tooling. This identity and the receipt directory are local image coordinates, not runtime configuration or public resource names.

Managed dev/semantic roles retain bounded rolling tails, split equally between stdout and stderr within the existing output policy. Runtime records and pin handshakes have small fixed internal wire caps; these are protocol validation details, not product quotas. File reads use an explicit owning byte cap before accumulation. Finite Files reads also apply that same cap while pre-draining native stdout concurrently with SDK control metadata; this is buffer ownership, not an additional limit or timeout. Source uses the public file cap; internal snapshot consumers must supply their separate snapshot policy when integrated.

Private native HTTP uses only the canonical development/semantic ports owned by
sandbox/native-io.ts for local readiness and semantic operations. No visitor port
selector, preview HTTP/WebSocket proxy or token lifetime remains. Header waits reuse
the existing operation deadline; owning semantic JSON consumption remains bounded
by its existing readiness/byte budgets. Shared native response/request fences
remain until body completion/cancellation/failure and prevent premature retirement.
No new timeout, retry, connection knob or public transport is introduced.

Preview connection/frame allocations and their configuration fields are removed.
Native operation, source, output, semantic and finite-work limits are unchanged.

The native workspace integration uses internal version-2 prepared/runtime compatibility markers; this is filesystem provenance, not a configurable public knob or PostgreSQL schema version. No control-plane database migration/reset is required by this SDK migration. `workspace.compute_destroy` telemetry accepts owned test reset, cleanup, operator retirement or checkpoint-covered idle retirement with validated operation correlation; direct lease-recovery destruction is refused. It records no provider payloads or source. Task 193 owns deployed namespace/container retirement and exact resource inventory.

The Platform migration history preserves v1–v5 and appends v6 to delete the retired `Sandbox` class. This is a prepared lifecycle change; Task 193 must preserve retained data and inventory/retire the old application before shared-development deployment. Removing its exported code while leaving the class live in migration history breaks pinned Miniflare startup. No deployed namespace was changed by local integration validation.

The MCP tool text wire cap is public-contract-owned: `MAX_MCP_MODEL_TEXT_BYTES` in `@vibeeasy/contracts` limits each rendered text result to 32 KiB UTF-8. This is a compact model-context guarantee, not an environment variable or a replacement for source/output/list producer limits. The MCP renderer reserves truncation guidance and retains canonical structured results; presentation truncation never changes domain truth.

Local D1 CLI acceptance harnesses own `WRANGLER_SEND_METRICS=false` in their child-process environments. It is a fixed test isolation policy for pinned Wrangler, not a product/runtime knob or deployed Worker variable.

## MCP OAuth coordinates

`EnvironmentConfig.authUrl` is the canonical Cloudflare authorization-server issuer. `getDerivedCoordinates` projects it to Platform's `AUTH_ISSUER_URL` and derives the exact `MCP_RESOURCE_URL` from `platformUrl`. `AUTH_JWKS_URL` and the derived JWKS coordinate are retired. The existing `AUTH` Service Binding supplies both Better Auth human-session HTTP and private Cloudflare token-validation RPC. No introspection URL, secret or token-verification timing knob is added. Auth's `OAUTH_KV` remains Auth-only; Platform never reads OAuth storage directly.

## Generated App auth secret configuration

`VIBEEASY_APP_AUTH_ROOT_SECRET` is a Doppler-owned, Platform-only secret in
`CONFIG_CONTRACT`. The existing Platform secret loader projects it when present;
an absent root does not block environments without generated App auth support.
An App auth runtime must require it before use. A configured value must contain
at least 32 UTF-8 bytes of securely generated high-entropy material. Validation
preserves exact bytes and rejects empty/whitespace-only values; length validation
cannot establish entropy. Auth, dashboard/browser, MCP, Dispatch, OpenTofu and
cloud-test projections receive no root.

The Projects-owned internal derivation primitive uses Web Crypto HKDF-SHA-256,
UTF-8 root IKM, salt `vibeeasy-app-auth-v1`, and info
`working\0<canonical internal Project UUIDv7>` or
`live\0<canonical internal Project UUIDv7>`. It returns 32 bytes encoded as
unpadded base64url. These algorithm/version/length rules are security invariants,
not runtime knobs. No derived secret is persisted, logged or publicly exposed.
Changing the root changes every derived secret and invalidates App sessions;
beta has no rotation protocol.

For Accounts-enabled Projects, the IDE runtime requires the root before managed
dev launch and derives only the Working key. `VIBEEASY_APP_ORIGIN` is the existing fixed
`LOCAL_APP_ORIGIN` (`http://127.0.0.1:5173`), independent of preview coordinates.
No caller origin override exists.
The managed dev process receives both values without broad process-environment
import. Auth source declares `BETTER_AUTH_SECRET` in Wrangler `secrets.required`
and projects `VIBEEASY_APP_ORIGIN` through Vite Cloudflare `config.vars`.
Managed runtimes project no `VIBEEASY_INTERNAL_ACCOUNTS` verifier. Published App v1 and authoring source have no verifier/provisioning input; candidate inspection rejects the obsolete binding.
App authoring requires the origin only during Vite serve; production builds
receive no auth input and the publisher supplies Live runtime bindings. Source
owns `PUBLIC_SIGNUP_ENABLED=true` for published App v1 and authoring; it has no environment override. Better Auth
owns default password/session/rate-limit policy; database rate limiting is enabled
explicitly, including local development. App auth ingress uses a fixed 4 KiB
body cap; browser credential validation follows the provider's 128-character
password ceiling. These generated-application policies are independent of
Platform RuntimeConfig and VibeEasy human authentication.
The [retired internal protocol](archive/app-internal-accounts-v1.md) is historical. Task 350 replaced its unused App v1 artifact after authorized development Project/resource cleanup. Platform has retired signing/invocation and legacy verifier inspection. Ordinary App session derivation and root validation are
unchanged; deleting or rotating that root would still invalidate App sessions.
Platform never writes `.env`/`.dev.vars` files or enables
`CLOUDFLARE_INCLUDE_PROCESS_ENV`. Ordinary commands keep the existing explicit
environment. Auth-disabled dev roles omit both auth values.
The role stores only a SHA-256 identity of version/origin/high-entropy
Working key, never the key. Input changes force retirement before readiness;
the prepared source marker remains secret-free. Finite native launch helpers
carry the derived key transiently through bounded stdin pipes; container startup never does.

Live publication requires the same Platform-only root only for Accounts-enabled
Projects, through a narrow resolver constructed at publication composition.
`VIBEEASY_APPS_DOMAIN` and the canonical production URL helper supply the exact
Live origin; there is no new config owner or caller override. Derived Live keys
are transient WfP `secret_text` bindings, and the public origin is `plain_text`.
Build composition does not receive either auth input. Candidate settings inspection
reads secret name/type only. Root rotation remains unsupported in beta; normal
releases preserve the derived key.

## Production database configuration

`PRODUCTION_D1_API_TOKEN` is an optional Platform-only secret in `CONFIG_CONTRACT`, projected by the existing allowlisted deployment secret loader when present. The lazy deployment-only composition requires it for DB-applicable checkpoint provisioning/migration; source-only releases never construct the D1 provider and require no D1 secret; development Project/IDE operations need no D1 credential. It must have account-scoped D1 Write permission, which also permits list/get. The broader operator `CLOUDFLARE_API_TOKEN` is never projected into Platform. `CLOUDFLARE_ACCOUNT_ID` reuses the existing validated Platform variable and is retained in each durable resource claim; an account/environment change cannot adopt another database.

Unrestricted jurisdiction, omitted location hint and disabled read replication are fixed beta provisioning policy owned by the production-database domain/schema, not caller inputs or new environment knobs. `RuntimeConfig.operations.defaultOperationTimeoutMs` supplies the whole ensure provider deadline. The adapter owns fixed wire-validation bounds (64 KiB per response, ten items per page and ten search pages); incomplete inventory fails closed. The service has no automatic POST retry. Later Workflow retry must start with reconciliation of the durable claim.


Production migration limits are fixed source correctness bounds owned by the
deployment bundle module: 256 files, 256 KiB per file, 1 MiB total. They are passed
into the immutable reader rather than duplicated in image tooling. The existing
deployment timeout owns one absolute source/apply/inspection budget; child waits
and CLI requests cannot extend it. Provider output has a fixed 128 KiB CLI cap;
ledger SQL uses LIMIT before collection. The private migration diagnostic frame
has a fixed 4 KiB/four-failure cap owned by the native parser; it contains only
selected codes/status and fixed phase/reason fields, never SQL or raw CLI text.
PostgreSQL checksum observations use a bounded distinct query independent of the number of historical releases.

Cloudflare HTTP diagnostic extraction reuses the owning 64 KiB D1 and 256 KiB
publication control-response limits. It selects at most four provider reasons,
with each explanation bounded to 2 KiB through the canonical text redactor and
an explicit truncation marker. These are private diagnostic safeguards, not
runtime quota/environment knobs; the existing request deadline also bounds
response read and cancellation.


The migration image locks `cf@1.0.0-beta.12` and its dependency graph with npm ci,
and pins the same Node/shim generation as Project compute. This is control-plane
tooling, not a customer dependency. `PRODUCTION_D1_API_TOKEN` stays Platform-only
and reaches only the platform-controlled CLI process. `CF_SEND_TELEMETRY=false`
is fixed runner isolation policy. No new environment-variable knobs are added.
The non-expiring SQL fence and conservative compatibility subset are correctness
and security policy, not time-based leases or operator overrides.

## Planned workspace request budgets

Approved 2026-10-15; **partially implemented and not deployed**. Task 495 implements the private native wait and observer limits below. The remaining rows are planned for their named owners. The [queue](../tasks/README.md) owns order; [529](../tasks/529-workspace-request-budget-acceptance.md) accepts integrated local request behavior after 503, before 492/489. Task 504 owns matched hosted confirmation and 525 preserves it after shared-backend changes. No additional scheduler, queue, DO, billing system or permanent RPC session is required.

Use existing semantic owners. These are initial VibeEasy policy choices, not provider guarantees. Field names below describe required semantics; reuse an equivalent existing field rather than adding an alias. Each owner must record exact implemented names, numeric defaults, units, legal ranges, override policy, consumers and proof. Changing a selected default requires measured/pinned evidence and an updated contract in that owner's change; an unexplained timeout increase remains prohibited.

| Policy / implementation owner | Canonical config owner | Initial default and validation |
| --- | --- | --- |
| Command-start response wait / 495,499 | `RuntimeConfig.workspace.commandStartWaitMs` | Implemented private default 1,000 ms; nonnegative safe integer, no greater than `commandInspectionWaitMs`. Zero means immediate inspection, not cancellation. Public start response ownership remains 499. |
| Inspection wait / 495,499 | `RuntimeConfig.workspace.commandInspectionWaitMs` | Implemented private effective maximum 10,000 ms; positive safe integer up to 30,000 ms. The private receiver also fits the requested wait inside its absolute request deadline minus 1,000 ms transport headroom. Public optional 0–30,000 ms validation belongs to 499. No increase to command lifetime. |
| Simultaneous waiting inspections / 495 | `QuotaPolicy.observation.maxWaitingCommandInspections` | Implemented default 2 per Project; positive safe integer. Further callers receive immediate bounded current/unknown evidence with 1,000 ms retry guidance, not another waiting queue. Non-waiting inspection/cancel remains usable. |
| Retry-after guidance for unchanged running/busy observations / 496,499,502 | RuntimeConfig workspace observation timing | 1,000 ms base, 10,000 ms cap; double after unchanged observations, cap before overflow, reset on material progress. Only VibeEasy-owned polling is enforced; external agents receive guidance. No automatic mutation resubmission. |
| Visible dashboard pending-state refresh / 486 | dashboardQueryPolicy in the browser-only config entry | 5,000 ms base, 30,000 ms cap; double on unchanged pending state. Reuse the existing single transient-read retry allowance. Stop timers on settled/blocked/error/cold state, hidden document, unmount or scope change; explicit refresh/focus/reconnect can obtain fresh evidence. |
| Dirty-source scheduling / 477 | RuntimeConfig source-save timing | Preserve 2,000 ms debounce, 15,000 ms maximum postponement and 15,000 ms active-writer reconciliation. Positive safe integers; debounce cannot exceed maximum postponement. Reconciliation requires actual pending work or a known active writer, not simply warm compute. |
| Transient save/retirement failures / 477,487 | RuntimeConfig maintenance/source retry policy | Preserve 30,000 ms base, 300,000 ms cap and 5 failures per intent; positive safe integers, cap at least base. Attempts survive eviction/activity; fifth classified failure blocks automatic retry. Busy is not a failure and must not create an endless fixed-cadence alarm. |
| Idle retirement / 487 | RuntimeConfig maintenance timing | Preserve 90,000 ms. Internal saves, observation and retry traffic do not renew human activity. Existing finite native-work holds retain their own deadlines. |

Prefer validated typed committed defaults and dependency injection. No new environment variable is required by this plan. Add a deployment override only for an evidenced operational need, through the existing loader and CONFIG_CONTRACT; browser imports remain secret-free. Public wait/cursor/output bounds stay in contracts, byte/count allocations in QuotaPolicy, and ownership, authorization, exact-generation fencing and no-replay rules remain fixed correctness invariants. One foreground mutation owner is not a tunable concurrency knob. Bound waiters at their expensive owner and release them on timeout, disconnect, completion and teardown without cancelling the command.

Request-count ceilings are regression expectations, not a configurable bill cap that can stop a necessary save or reconciliation. Count calls at actual DO entry boundaries: direct stub RPC/HTTP and alarm deliveries; distinguish Worker service RPC, internal method calls, native I/O, storage writes, platform alarm redelivery and SDK-originated traffic. Record accounted SDK work rather than silently excluding it. Ordinary non-waking workspace status uses at most one application-initiated ProjectSandbox observation RPC; each mutation submission attempts admission once; retired coordinator/maintenance calls and client lease heartbeats are zero. A cold, clean Project with no pending work has no recurring application alarms/RPCs after settlement. Transient/unknown work retains bounded reconciliation and truthful blockers.

[Cloudflare pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) distinguishes requests from active duration and storage; holding waits can trade fewer requests for more duration. [Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) require duplicate-safe execution. [Namespace metrics](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/) support hosted comparison. Local counters do not establish an invoice reduction. Do not cache authorization/admission truth or hide diagnostic failures to meet a budget.

## Automatic checkpoint policy

RuntimeConfig.maintenance owns idleRetirementDelayMs (90 seconds) and alarmRetryDelayMs (30 seconds), both positive safe integer milliseconds. Explicit Project activity schedules only retirement; active development has no quiet/max-age checkpoint policy or environment override. A physical veto defers the checkpoint itself and retries retirement at a bounded rate without acknowledging durability. These committed defaults are independent of Vitest budgets.

SANDBOX_SLEEP_AFTER remains git-owned and defaults to ten minutes in every environment. Environment/container projection validates that fallback exceeds normal idle retirement plus the existing admission (60 seconds), checkpoint (300 seconds) and retry (30 seconds) budgets: 600 seconds exceeds the combined 480-second window. This leaves one complete checkpoint/retry window for ordinary maintenance, while provider fallback can still stop compute during an extended outage. It is not an exact-time or zero-loss guarantee. The checkpoint operation budget is unchanged. ProjectSandbox reapplies fallback after restart; finite work alarms keep their existing owner.

RuntimeConfig.maintenance also owns failureBackoffMaxMs (300 seconds) and transientFailureLimit (5 failures per intent). The cap must cover alarmRetryDelayMs. These are committed runtime policy, not environment variables or operation timeout changes. Proven failures before checkpoint capture retry after 30/60/120/240 seconds; the fifth failure blocks. Settled busy deferrals spend no failure budget. Activity and eviction do not reset accounting. A watchdog expiring with in-flight work, unclassified failure, source/lifecycle fence or unknown effect blocks without another RPC. Pending legacy state without admission evidence is retained and blocked for inspection.

Outstanding intents persist admission and a watchdog before RPC. Blocked state retains intent/epochs, first/last diagnostic references, phase, reason and required inspection; its alarm is removed transactionally. Alarm deletion is not the safety fence: every delivery checks durable policy. Only verified completion clears the pending intent. Resumed writers retain conservative dirty truth for a future retirement attempt; no periodic checkpoint loop is scheduled. ProjectMaintenance retains SQLite migration v7; WorkspaceMaintenance and WorkspaceOperations are private self-service bindings in every generated mode, without public routes or new migrations.

## Deployment step policy

The deployment Workflow skeleton explicitly disables automatic retries (`limit: 0`)
for every semantic phase until the owning provider tasks establish safe budgets.
The required one-second delay field is inert at zero retries. Each step uses the
existing `RuntimeConfig.deployments.deploymentTimeoutMs` ceiling. Concrete phase
adapters must bound provider I/O and cleanup inside that ceiling; elapsed time cannot
prove settlement. Safe failed steps support same-deployment restart, while running or
unknown effects require exact inspection. Fixed step order, attempt guards and
supersession/cancellation checks are correctness invariants, not environment knobs.

## Immutable candidate publication configuration

`PRODUCTION_WFP_API_TOKEN` is an optional Platform-only Doppler secret with
account-scoped Workers Scripts Write permission. The existing deployment loader
projects it only into Platform, independently of D1 credentials and the operator
`CLOUDFLARE_API_TOKEN`. Development IDE operations require neither publication
credential nor namespace. Publication fails closed when these are absent.
When the token is configured, deployment tooling resolves `dispatch_namespace`
from the selected OpenTofu environment and projects the existing derived
`VIBEEASY_DISPATCH_NAMESPACE` as a Platform variable. It creates no new namespace;
local/type generation uses an empty value unless local configuration explicitly
selects an existing namespace. Account changes cannot adopt retained candidates.

Publication reuses the deployment phase timeout for one absolute operation budget,
the existing build allocations for decoded bytes/files, and bounded encoded R2
artifact size. The adapter's 256 KiB control-response bound and per-module multipart
framing allowance are local wire-safety limits, not product quotas. Downloaded
module bodies are bounded before multipart decoding; R2 acquisition and body reads
observe cancellation and cancel late/stalled bodies. Script identity, permanent
upload fence, seven ownership tags, salted 32-hex asset hashes, exact ASSETS plus checkpoint-applicable DB
bindings and supported module MIME mapping are code-owned correctness conventions.
The beta defaults (8 MiB total, 4 MiB per file, 1,024 entries) fit current WfP asset
and script limits; custom allocations must still satisfy provider limits.

## Production serving-plane routing and health

OpenTofu owns the dedicated production routing KV namespace and exports `production_route_kv_id`. Both generators validate the derived deployment-only `VIBEEASY_PRODUCTION_ROUTE_KV_ID` coordinate and bind it as `PRODUCTION_ROUTES`. Missing/placeholder IDs fail deployment; local/types use local simulation. `PRODUCTION_ROUTE_CACHE_TTL_SECONDS = 30` in `packages/config/src/production-routing.ts` is code-owned with no environment override. KV caches positive and negative lookups. Platform and Dispatch share the existing OpenTofu dispatch namespace; Dispatch has no Hyperdrive/Platform binding. The deployment launcher publishes both Workers, including a platform-only rollout.

`RuntimeConfig.deployments` owns the initial bounded health policy: 30 seconds total including provenance, five seconds per direct request/body, and one-second condition-based retry delay. These new defaults are deliberate bounds, not timeout increases. Validation requires requests/backoff to fit the total and deployment budget. App-standard path/body/1 KiB protocol cap and exact candidate/route metadata are correctness invariants. Route activation uses the existing deployment deadline. Canonical route JSON is bounded to 512 bytes by contracts. Successful KV writes require no read-after-write; uncertain writes reconcile by reads only. Global routing convergence is eventual, without product deadline increases.

Dashboard appearance is non-sensitive browser UI state, owned by the app's
`next-themes` provider with the `vibeeasy-appearance` storage key and System default.
Light/Dark/System are presentation choices, not RuntimeConfig or environment knobs;
CSS owns browser color-scheme and no private Query/auth state is persisted.


## Workspace status observation

Status uses passive native source/process inspection only. It has no external HEAD
probe, signed capability or independent timer/configuration value. The existing
command/operation budgets retain their owning layers. Preview observation markers, issuer, verifier and transport are deleted; no status
producer issues credentials or performs application HTTP.


Hosted embedding/response security code and its cookie/header transport are removed.
Dashboard frame policy/deployment coordinate cleanup belongs to Task 511. No
replacement iframe, origin allowance or local tunnel is introduced.

## Retired App account provisioning inputs

New Working roles hash version `working-v4`, exact origin and the Working session
secret, without persisting secret bytes. Obsolete roles retire through normal
readiness fencing. Live uploads contain no `VIBEEASY_INTERNAL_ACCOUNTS` binding.
Build compute and artifacts receive no runtime auth inputs; Accounts-disabled
roles/candidates receive neither session secret nor origin.

Deployment keeps only deferred read-only inspection of an existing immutable
Live candidate's historical `plain_text` verifier. Its exact public value uses
the original independent HKDF domain and canonical Project/target/origin bytes;
no Web Crypto signing key, signed request or dispatch path exists. This temporary
observation belongs to Deployment until Task 350 inventories and settles retained
legacy candidates. It adds no flag, secret, timeout, environment projection or
relaxed binding validation. Platform credential DTOs and their allocation constants
have been deleted with the retired routes. Human Account/Security is unchanged.

## Generated-application public build origin

`VIBEEASY_PUBLIC_URL` is a derived, public-safe production build coordinate,
computed by trusted deployment composition from the authorized Project public ID
and existing `EnvironmentConfig.appsDomain` through `productionApplicationUrl`.
It is not an operator setting, RuntimeConfig field, secret or customer env API.
The narrow build identity/input projects it only into the fixed customer build
command environment. Platform bindings, credentials, provider IDs and signed
Working URLs are never inherited. Package scripts cannot supply an override;
framework .env loading respects the already-set process value. Customer code can
choose its output but cannot alter trusted provenance. Local/Working source must
handle absence by omitting public canonical metadata; no Live URL is injected there.

The exact value participates in the durable runner receipt, artifact descriptor
and fingerprint. Domain/config drift under the same admitted deployment identity
fails verification or remains unknown during receipt inspection; it never silently
relabels old bytes or permits execution replay. No schema migration or additional
build identity is introduced: the existing immutable JSON descriptor owns this
provenance. Historical descriptors without the coordinate fail closed.

## Project creation catalog bounds

`@vibeeasy/contracts` owns the fixed beta catalog wire bounds: four starters, bounded
presentation strings and at most one approved coming-later hint per starter.
The service queries only those four presentation keys with a database LIMIT before
collection. PostgreSQL owns creation eligibility and immutable database default/required
policy; these are durable product policy, not RuntimeConfig or environment settings.

## Dashboard creation request framing

`MAX_PROJECT_CREATION_REQUEST_BYTES` in contracts owns the shared 2 KiB JSON
framing ceiling at dashboard BFF and independently reachable Platform creation.
Both count streamed bytes before parsing, including requests with misleading
Content-Length. Name/starter/boolean semantic validation remains in the strict
shared dashboard schema. This is a fixed public contract bound, with no env knob.


## Browser checkpoint archive allocations

`sourceArchivePolicy` is a browser-safe projection of the default
`QuotaPolicy.workspace` archive allocations, defined once in `@vibeeasy/config`.
The human archive endpoint retains the 16 MiB compressed cap. Conversion admits
32 MiB expanded TAR/window bytes, 8 MiB per entry, 4,096 raw entries (including
PAX/recovery records) and 4,096 UTF-8 path/link bytes. Its containment trie also
caps explicit/implicit source nodes at 4,096 to avoid path-prefix memory growth.
No new environment override or conversion timeout is introduced. Browser admission
uses the conservative default even if a backend test/operator supplies a larger
quota; that does not authorize the browser to allocate more memory.

The initial allocations cover a genuine 17,738-byte synthetic checkpoint and a
28 MiB source fixture measured in compiled Chromium, including a narrow viewport
and renderer CPU throttling. The latter sampled about 97 MiB of Worker heap plus
backing storage, with conversion below one second on the measured development
host. These are local observations, not a hardware/browser memory guarantee.
Buffers remain capped even when zstd omits frame content size; declared windows
and expansion are separately admitted. Stored ZIP output avoids another
compression window and codec worker. Increasing caps requires new representative
memory/CPU proof, rather than responding to an unexplained allocation failure.
TAR block sizes, complete end markers, exact compressed SHA, relative containment
and ZIP Unix file types are correctness invariants. The decoder's 64 KiB push
chunk is a local staging detail, not a separate product limit.

## Development admission tooling coordinate

The maintainer admission launcher preserves `--import tsx` through the existing Doppler operator relaunch. When development tooling has no explicit ambient `DATABASE_URL`, it captures the selected OpenTofu environment's existing sensitive `database_url` output read-only and passes it only to the admission DB client. It never prints that output, applies infrastructure, adds a Doppler secret or projects direct database credentials into Workers/browser code. Local/test retain their existing database inputs; production mutations retain explicit confirmation and do not advertise an invitation URL.


Source-preserving lease recovery adds no timing, retry, retention or environment knob. Exact token/epoch recovery identity, conservative legacy admission classification and refusal of automatic lease-recovery destruction are correctness invariants. The coordinator retains one latest recovery record and sticky cold-continuity risk without TTL pruning; a later recovery replaces bounded classification metadata but cannot erase that risk. Task 415 owns verified continuity resolution. Native generation observation uses the existing role-operation deadline.

## Workspace verification image bounds

`WORKSPACE_IMAGE_LIMITS` in contracts owns fixed public image validation caps:
2 MiB, width1280, height720, pixels921600. These are distinct from text/source
file limits; the former Browser Run screenshot allocation is removed. The native pin
helper receives the byte cap from this owner, before file reading. Exact PNG
filtered-row lengths bound inflation before portable decode; JPEG's private
32 MiB allocation ceiling is a decoder safety invariant, not an environment knob.
The existing operation deadline includes reader/helper cleanup. Native-io owns
`VERIFICATION_DIR`; callers cannot select another filesystem root. No new env,
quota allocation, browser session, paid provider resource or timeout is added.

The additive image operation makes the compact discovery manifest34 tools,
7636 characters/1909 estimated tokens. Its context regression budget is7650/1920;
this increase covers the added operation without expanding existing descriptions.

## Fixed local generated-App origin

`packages/config/src/development-app.ts` owns `DEV_SERVER_PORT` and the exact
`LOCAL_APP_ORIGIN` (`http://127.0.0.1:5173`). App artifact packaging copies this
standalone browser-safe module; registry tests verify source parity. Vite serve
projects the fixed `VIBEEASY_APP_LOCAL_ORIGIN` binding without reading an environment
override. Its presence enables exact local admission; invalid values fail
configuration. Managed startup supplies this same fixed local canonical origin;
prior preview-origin roles retire through the versioned auth identity. Auth/session
factories validate the effective request origin before giving Better Auth a static
baseURL. Development requires both origin bindings to equal LOCAL_APP_ORIGIN;
forwarded hints must corroborate the direct URL. There is no preview-proxy admission
or template dashboard-origin injection. Exact preview-free source identities and
the guarded catalog cutover live in the registry/migration 0030, with actual backup
verification and development publication recorded in Task 513.
Each request trusts only its selected origin for callbacks and CSRF. Production
builds/publication do not receive this capability and retain HTTPS-only single-origin
auth. These are security constants, not RuntimeConfig or EnvironmentConfig knobs.


## Dispatch custom failure logs

Dispatch's existing wrangler.jsonc owns `observability.enabled=true` and
`logs.enabled=true`, `invocation_logs=false`, `head_sampling_rate=1`; its existing
local/deploy generator retains that block. This matches the BFF custom-log policy,
without invocation request URLs, a new service/Sentry project or control-plane
logging call. Source-only config generation verifies the settings; they require
normal authorized deployment before they describe the serving Worker. Task470
owns actual deployed configuration and bounded searchable retrieval. No route TTL,
namespace/credential/domain binding or infrastructure resource ownership changes.


## Private VM runner

The standalone [runner dashboard](../runner-dashboard/README.md) uses a local
SQLite journal, loopback port 8080 and one configured Tailscale HTTPS origin/login.
These are operator coordinates, separate from product deployment configuration.
The [queue manifest](../tasks/queue.json) alone owns execution order and human holds;
task Markdown owns requirements/status/dependencies/evidence.

Local display/admission bounds: 512 KiB per task/manifest document, 1000 manifest
tasks in at most 20 sections, 100 recent attempts/30 runs, 128 KiB activity window,
40 entries/12,000 characters per entry, 16 KiB UTF-8 operator notes, 64 KiB control
forms/structured preview records and 16,000-byte diagnostic tails. Task limits are
1–100 sequential invocations. SQLite waits at most 5 seconds for local write-lock
contention; transactions never span external work. Host inspection/control commands
have 10-second deadlines and launch acknowledgement has 20 seconds. The user unit
uses 60-second stop settlement and no automatic task restart. These local tool
constants are not SaaS quotas or product environment knobs.
