# VibeEasy architecture

VibeEasy provides an agent-first remote development environment, source durability, deployment and application runtime. Users bring their own agent/model/provider; VibeEasy does not provide or pay for model inference. Humans retain ownership of Projects, approvals, billing, domains, integrations and oversight.

## Planned backend simplification

515/516 have removed Project archival locally while preserving existing Projects and data; proper deletion is deferred. Migration 0031 makes formerly archived rows ordinary discoverable Projects without runtime/provider work or release replay. The coherent rollout remains owned by 489. The coordinated runtime/source and database/deployment redesign has one owner per state domain and preserves exact release effects. See [514](../tasks/514-backend-simplification-plan.md) and [the queue](../tasks/README.md). These are planned supersessions: each owning task updates code and the current descriptions below together; existing human holds remain in force.


## Automatic production release observation

Manual checkpoint queues an exact release; there is no ordinary public Deploy mutation.
Agents may decide when to checkpoint without separate release confirmation.
Project authorization, host policy and unknown-outcome inspection still apply.
`GET /v1/projects/:projectId/production` and MCP `production.inspect` expose confirmed
current, desired and latest releases plus the current production URL.
`GET /v1/projects/:projectId/deployments` / MCP `deployments.list` expose bounded
newest-first keyset history; `GET /v1/projects/:projectId/deployments/:deploymentId`
/ MCP `deployments.inspect` expose one Project-owned release. All share
DeploymentService authorization/mapping and PostgreSQL snapshot truth, including
ordinary Project observation. MCP uses the existing `projects:read` scope.

The fixed build/database/migrate/publish/health/activate steps report durable
progress and safe error/retry classifications. Public running combines internal
building/deploying. Current follows the confirmed active pointer, independently
of newest/desired release status; a failed or superseded new release preserves
the prior current resource. Reconciling remains uncertainty, including a possible
admitted serving cutover awaiting business confirmation. These reads do not query
R2, Workflow, candidate health or mutable workspace state. The production URL
does not guarantee provider reachability. Retry/cancel controls reuse DeploymentService; dashboard UI remains separate work.

Bodyless Project-owned retry/cancel POST routes and MCP `deployments.retry/cancel`
persist PostgreSQL intent before calling the narrow execution-control port. Retry
selects a fixed safe step of the same deployment, retaining completed work. Each
step attempt records one restart request/confirmation; uncertain responses cannot
repeat restart. Missing retained Workflow history fails closed. Cancellation stops
future admission; live callbacks settle cooperatively, and unknown effects require
exact inspection. Confirmed activation wins late cancellation. The shared phase
composition serves both Workflow execution and control reconciliation without
replaying provider effects or reading the mutable IDE.

This document describes the **current product/runtime architecture**. For naming, [`project-vocabulary.md`](project-vocabulary.md) is authoritative.

```text
Project = VibeEasy-owned resource
application/app = executable/generated software produced or run by a Project
Project development source root = /workspace/project
```

## Supported stack

Use these choices unless the owning task has explicit authority to change them. Exact versions live in package manifests, lockfiles and image/toolchain configuration.

| Concern | Choice |
| --- | --- |
| Language and tooling | TypeScript, Node.js 24 LTS, pnpm through Corepack, Biome |
| HTTP and machine interface | Hono and the official MCP TypeScript SDK |
| Identity and delegated authorization | Better Auth human sessions; Cloudflare OAuth helpers in Auth |
| Validation | Zod at runtime validation boundaries |
| Control-plane database | Neon PostgreSQL through Hyperdrive; Drizzle ORM/Kit |
| Development compute | Cloudflare Sandbox behind the IDE runtime boundary |
| Current source durability | DirectoryBackup/R2 and PostgreSQL checkpoint metadata; replacement is owned by the approved redesign |
| Production runtime | Workers for Platforms, with the independent Dispatch serving path |
| Infrastructure and deployment | OpenTofu for long-lived resources; Wrangler/CI for Worker code |
| Verification | Vitest, PostgreSQL Testcontainers, Cloudflare runtime and explicit provider/cloud/host acceptance |

## Runtime boundaries

```text
agent / control panel
        │
        ├── OAuth 2.0 / human session
        ▼
apps/auth
Better Auth identity + Cloudflare OAuth authorization server
        │
        ▼
apps/platform
REST + MCP resource server
        │
        ├── PostgreSQL through Hyperdrive
        ├── DirectoryBackup/R2 → Project checkpoint source
        ├── headless IDE → Cloudflare Sandbox
        ├── native browser verification → workspace.exec / image reading
        └── deployment domain → durable Workflow/provider adapters

agent-local verification
        ↓
workspace.exec → native Playwright → http://127.0.0.1:5173

production request
        ↓
apps/dispatch
        ↓
Workers for Platforms dispatch namespace
        ↓
Project production application/User Worker
```

`apps/auth` owns Better Auth human identity/sessions and Cloudflare MCP OAuth
with protocol state in Auth-only OAUTH_KV. `apps/platform` is the OAuth resource
server/control plane. It accepts only configured API hosts and has no hosted
Project preview dispatch, bootstrap, cookie or HTTP/WebSocket proxy. Old preview
hosts fail closed before Project/auth/provider access. The former `apps/preview`
deployment and configuration are removed; Task 513 records development resource
retirement. Live hosts route directly to `apps/dispatch`, the tiny
KV-to-candidate router, without Platform/Auth or development compute.

Auth admission distinguishes owned typed denial from infrastructure failure.
Each Auth database action opens a connected invocation-owned PostgreSQL client,
constructs Better Auth/Drizzle inside that scope, and closes before returning the
completed response. Auth retains framework-consumed failure evidence until close
settles; a cleanup/reporting failure cannot erase an established cookie or redirect.
Only `admission.not_found` enters the existing session recovery branch; expected
missing/expired/revoked/consumed admission stays non-enumerating and quiet. Owned
hooks capture infrastructure causes before Better Auth can convert them, including
after-commit workspace failure. Request-scoped Auth reporting shares identity
between pages, lifecycle, framework and Hono; unexpected framework failures become
a safe 500 after private capture, avoiding raw fallback logs. Readiness retains its
safe 503 response with an infrastructure occurrence. Platform security mutations
stay inspect-first unknown on lost response/cleanup and never automatically replay;
session read/decode failures stay unavailable, rather than anonymous.

Durable VibeEasy business state lives in PostgreSQL. Provider/runtime state may live natively in Cloudflare, but VibeEasy persists the ownership/identity needed to authorize, resume, and reconcile it.

Platform accesses the Sandbox SDK through the headless-IDE runtime boundary. There is no separate Sandbox Bridge HTTP service; do not recreate that retired deployment layer.


## Production migrations

The canonical Deployment Workflow composes build, database, migrate and publish phases
through their deployment services, including exact candidate health and recoverable KV activation. Database execution uses the persistent Project claim; reconciliation
only lists/gets exact provider truth and may persist that verified observation.
A missing claim or unresolved create remains unknown, never permission for a
second create. Migration reconciliation validates the checkpoint, checksum
provenance, runner receipt and official ledger without creating apply admission.
It may persist a complete exact run as ready; missing/partial/unknown admitted
SQL remains unknown. Only verified absence of admission with an empty ledger
permits retry through the same durable runner fence.

Production D1 migration is an internal deployment service, independent of the IDE.
It resolves a deployment's Project-owned ready checkpoint, backup integrity and
exact source SHA before provider access. `ProductionMigrationRunner` uses separate
deployment-scoped native compute and a platform-owned image; it never executes
customer code, hooks, scripts or config. Source restoration/reading has no D1
credential; official `cf` receives the platform credential only in its trusted
process environment after source compute has been destroyed. Independent observer
compute reads the exact source and official ledger even when uncertain apply has
fenced the execution runner. Storage-only receipt inspection wakes no compute and
never writes admission. Every compute action destroys
its disposable compute; inactivity remains a fallback.

PostgreSQL records the exact checkpoint/backup and ordered checksum manifest
before apply. A unique non-ready Project run is the non-expiring mutation fence,
not proof of provider admission. Exact re-entry revalidates persisted provenance
and the official ledger, then may invoke the same deployment-named runner if
the ledger is incomplete. The runner serializes admission and durably flushes
its exact provider UUID + manifest receipt before compute/provider work. A
matching receipt returns already-admitted without repeating SQL, including after
eviction; a conflicting receipt fails closed. Thus a committed PostgreSQL claim
whose continuation never reached runner admission can safely resume. RPC failure
alone never proves non-admission. All ledger names must match the manifest prefix
and retained checksums. Neither receipt presence nor CLI exit zero proves
readiness: both must be followed by a complete ledger inspection.
Complete inspection can reconcile response loss to ready; missing/partial/unknown
results remain blocked, preserving partial ledger truth and the prior active
deployment. The migration service does not publish or activate candidates. See the
[application standard](app-standard.md#production-migration-contract) for the
enforced beta-compatible SQL subset.

## Canonical Project model

The primary resource is a **Project**.

```text
User
└── Personal Workspace              # ownership/grouping container
    └── Project                     # primary user/agent resource
        ├── managed source
        ├── development workspace
        ├── preview application
        ├── development DB state
        ├── checkpoints
        ├── browser/code tooling
        └── deployments
            └── production application
```

Canonical identifiers/contracts:

```text
projects PostgreSQL table
project_id
prj_... public Project ID
ProjectsService
ProjectSandbox
PROJECT_SANDBOX binding
projects.* Project tools
/v1/projects/... REST resources
projects.active_deployment_id
```

The word `app/application` remains correct for executable/generated software, framework application objects, GitHub App, monorepo `apps/`, and deployed Workers-for-Platforms application code.

## New-Project catalog policy

The cookie-session-only `GET /v1/control-panel/project-creation` returns the bounded
App/Basic/Website/Game creation catalog. MCP `projects.catalog` uses the same
`ProjectsService.creationCatalog` authority after `projects:read` authorization.
Published restricted/unknown starters carry explicit unavailable reasons; disabled
or unpublished entries are omitted. Database/Accounts distinguish source support,
current inclusion and availability from defaults/requirements. The dashboard renders
only available starters. Reads create no Project, source, runtime or provider state;
current membership, entitlement and quota are rechecked on mutation. PostgreSQL `project_templates.create_enabled`
separates retained immutable source from new-creation eligibility; active-version
selection and eligibility are rechecked by `ProjectsService` during admission.
Code-owned typed copy supplies friendly descriptions and Game's presentation-only
Multiplayer hint. Catalog DTOs contain no source/version/provider identities.

Immutable version `database_enabled` remains the creation default;
`database_required` rejects an explicit off selection when required. App includes
required database and Accounts, with application-owned open signup; Basic, Website
and Game default database off, permit initial opt-in and include no Accounts.
Accounts truth always copies immutable `accounts_enabled`, with no creation toggle.
Dashboard creation uses cookie-session-only `POST /v1/control-panel/projects`
through the exact same-origin dashboard `POST /api/projects` BFF mapping. Its strict
shared input contains name, optional bounded description, required starter and required
initial database selection. Platform rejects Authorization, including mixed cookie/bearer requests;
the BFF forwards only the cookie and validated bounded JSON, discarding Authorization.
Both mutation boundaries require their own origin and reject cross-site/same-site
fetch metadata. Workspace resolution and membership locking, source/policy selection,
quota and Project admission share one PostgreSQL transaction in `ProjectsService`.
The description is persisted in that transaction and projected through authorized
Project reads for the dashboard prompt. It is user context, never authorization.
Natural replay preserves it; a different description conflicts rather than replacing it.
Lost responses require list/search/name inspection; natural intent replay converges
without caller idempotency controls. General REST has no creation handler; authorized MCP `projects.create` calls the same PostgreSQL service after `projects:write` authorization. Its strict shared input requires name, published starter and initial Database selection, with optional description. Explicit new-application intent permits included creation after discovery/catalog selection; brainstorming and continuation do not. A lost result requires search/list inspection of the same intent, never a renamed duplicate. Creation starts no workspace, checkpoint or release and never purchases access. Dashboard creation remains cookie-only, with no bearer alias.
Creation commits capability state with Project admission and causes no runtime or
provider work. Recovering an existing intent preserves its selected source and current
capability state, including when its template later becomes unavailable for creation.

## Transport and composition boundaries

The human-cookie-only `GET /v1/control-panel/projects/:projectId/source-archive`
verifies a Better Auth session and Project membership independently at Platform.
Bearer-only and mixed credentials are rejected, including an empty Authorization
header. All authorized Projects remain readable. The Project source archive
service resolves one current ready PostgreSQL checkpoint through the existing
source selector, then streams that exact immutable private R2 object. A newer
finalization cannot change the selected stream. Missing/incomplete/corrupt history
never falls back to a template, older backup, production source or live checkout.
This read owns no mutation lease and causes no activity, compute, checkpoint or
release effects. There is no general REST alias or MCP export tool.

The response is `application/octet-stream`, `private, no-store` and `nosniff`,
with recorded compressed `X-VibeEasy-Source-Size`, lowercase hexadecimal
`X-VibeEasy-Source-SHA256` and the selected checkpoint `X-VibeEasy-Source-Commit`.
`Content-Length` is optional HTTP framing (generic Workers streams may omit it); it has no Content-Encoding, object keys or provider IDs.
Recorded format and R2 size are checked before response; byte counting limits the
stream to the exact size without buffering it. Client abort/cancel settles the
owned R2 reader and never deletes the shared object. Received-byte checksum and
browser filtering/conversion are separate consumer obligations; this raw private
transport does not establish archive integrity or produce a user-facing ZIP.
Project reads expose optional `checkpoint_available` as a current-pointer hint;
older-server omission remains unknown, and true does not promise archive integrity.

REST and MCP are adapters over the same application services. They do not independently own Project, workspace, deployment, Git, or provider semantics.

Current vertical domain shape:

```text
apps/platform/src/
├── index.ts
├── http/
├── projects/
│   ├── service.ts
│   ├── http.ts
│   └── mcp.ts
├── ide/
│   ├── service.ts
│   ├── runtime.ts
│   ├── http.ts
│   └── mcp.ts
├── deployments/
├── mcp/
└── sandbox/
    ├── ide-runtime.ts
    ├── preview/runtime helpers
    └── provider implementation details
```

Transport adapters validate framing, call the owning service, and serialize safe results. They do not instantiate provider SDKs or implement business rules independently.

Provider construction belongs at composition boundaries. Domain services receive narrow capabilities such as `WorkspaceRuntime`, preview issuance, deployment build/publish capabilities, and coordination—not arbitrary Worker environment/provider access.

## Project creation admission

The bundled registry ships only preview-free App/Basic/Game/Website and internal
source-only acceptance payloads. Retired template refs fail closed. Migration 0030
changes App/Basic/Game catalog descriptors under writer locks only after each
Project consumer has a ready saved-source checkpoint (and ready paired
snapshot if present). Project/source/checkpoint bytes and pointers are untouched;
WorkspaceSourceService still restores the exact current backup before considering
bootstrap. Task 513 records verified provider artifacts and the guarded development
catalog migration. Retirement cannot use a development reset
or silently substitute new source for a retired bootstrap reference.


Only App, Basic, Website and Game have executable source artifacts. Legacy Starter source, cache inputs and catalog records are retired. The additive retirement migration holds table writer locks and rejects every Starter-backed Project (including historical archived rows); exact owned-resource cleanup precedes catalog deletion. Applied migration history is preserved. The Project template-column default is App, matching the internal admission default.

The internal admission command retains a default `app` template for domain callers; the shared public dashboard/MCP creation contract requires an explicit catalog starter and initial database choice.
Explicit `basic` selects immutable Basic v1 with database and Accounts capabilities disabled. PostgreSQL owns template definitions, immutable source-version records, the active version pointer, and each Project's selected version. `ProjectsService` completes creation in its admission transaction without constructing a GitHub provider or creating a repository row. Keyed and natural-intent retries converge from PostgreSQL alone and retain the original selected version after activation changes or deactivation. Unknown/inactive keys fail validation; a missing bundled source fails provisioning before admission commits.

Starter and capability inclusion is an independent server-owned authorization
check in `ProjectsService`, separate from membership, publication and safety quota.
The current beta includes App, Basic, Website, Game, Database and App accounts;
other starter keys have unknown rights until explicitly defined. The internal
DB-scoped resolver reads rights after Workspace admission locking for each new
creation or Database grant. Future durable policy writers must use the same
Workspace lock; providers cannot run inside the transaction. Catalog reads are
advisory: excluded starters or required capabilities are omitted and an optional
unavailable Database is marked unavailable. Mutations recheck current rights;
excluded and unknown rights fail closed with canonical errors and human dashboard
guidance, without purchasing or granting access. Unsupported/unpublished starters
remain validation failures. Successful keyed/natural creation replay and existing
Database enablement return committed state even if new grants are blocked.
No policy change disables/deletes existing Project source or data. Billing,
prices and detailed downgrade rules remain undecided.

PostgreSQL also owns `accounts_enabled` on immutable template versions and
Projects. App v1 declares true; other template families declare false. New Project admission copies the selected version's
capability once in the same transaction. Existing Projects backfill false,
including any existing App selection, without source inference. Template
activation changes and creation replay never recopy capability. Accounts has
no beta enable API/tool and is currently internal metadata. The shared internal
auth-secret primitive derives stable, distinct Working/Live secrets from one
Platform-only root and canonical internal Project identity, without persistence
or public projection. The IDE runtime derives Working inputs from current
Project capability after authorization/admission. Only the managed dev role
receives `BETTER_AUTH_SECRET` and the fixed local `VIBEEASY_APP_ORIGIN` from
LOCAL_APP_ORIGIN; request hosts and dashboard origins cannot select it. Ordinary exec/install/migration/semantic roles receive neither.
The generated Worker contract loads only the declared auth secret through
Wrangler `secrets.required` and explicitly projects the public origin through
Vite Cloudflare `config.vars`; Platform does not promote the dev process
environment wholesale into Worker bindings.
A private opaque role identity detects capability, root or origin changes:
ensure stops the old role before launch/readiness, and lost-response inspection
must match the same identity. Checkpoint resumption uses the same derivation.
Native launch helpers transfer the key through bounded stdin pipes, never env, argv or records;
managed output redacts literal key bytes across chunks before bounded log files.
The root stays outside the container. Same-container root commands and customer
code are not isolated from their own App runtime: this prevents automatic secret
projection and accidental literal logging, not deliberate encoded exfiltration.
Live publication independently reads the Project Accounts capability and derives
only the Live key with the same internal primitive. The publisher receives a
narrow runtime-input resolver; build compute and durable artifacts/receipts never
receive auth inputs. Platform-owned upload metadata composes DB, `secret_text`
`BETTER_AUTH_SECRET`, `plain_text` `VIBEEASY_APP_ORIGIN` and assets explicitly,
with no inherited/customer bindings. The canonical production URL helper selects
Live origin from the configured applications domain. Read-only candidate settings
inspection requires exact binding names/types and public origin without accessing
secret values; disabled candidates reject either auth binding. Normal candidate
replacement retains the same Project/root Live key. Lost upload responses retain
the existing single-admission inspection path. Published App v1 implements ordinary
Better Auth signup/login/session and per-user Notes without privileged bootstrap.
Platform App-user status/create/reset, signing and private runtime invocation are
retired. Working/Live runtimes receive only session secret/origin. Task 350 removed
the inventoried old development Projects and their candidates under explicit human
authorization, then replaced the unreferenced App v1 artifact through a guarded
additive catalog migration. Legacy verifier inspection is removed; obsolete
bindings fail closed. All candidate provenance, binding counts, module hashes and
no-replay admission remain enforced. Revised Task 310 owns hosted Working/Live
acceptance. Generated-application identity stays separate from VibeEasy human login;
no setup-code/MCP account flow is exposed.


Project database capability is durable PostgreSQL truth: `projects.database_enabled`
is copied from the selected immutable `project_template_versions.database_enabled`
in the creation admission transaction. Template activation changes and creation
replays never recopy it. Retained App v1 and starter v1/v2, and all pre-capability
Projects, are enabled. `database_enabled_at` records creation time for newly enabled
Projects; null on historical enabled Projects means the enablement time is unknown.
Disabled new Projects have no enablement timestamp. Public resources/summaries and
model-visible Project results expose only `database_enabled`, while authorized
internal Project context carries `databaseEnabled`. Development preparation and
checkpointing enforce this capability against the validated source binding. `ProjectsService.enableDatabase` owns the one-way PostgreSQL-only enable operation,
exposed as REST `POST /v1/projects/:projectId/database/enable` and MCP
`projects.database.enable`. Membership and active state are checked before the
conditional update and again at the write boundary. Concurrent calls converge;
only the false-to-true transition records the enablement time and activity.
Already-enabled Projects retain their timestamp, including unknown historical
timestamps. Enablement never provisions a database, wakes compute, edits source,
checkpoints or releases. The first released checkpoint that actually uses DB
lazily creates the persistent Live database.

Template versions reference immutable platform-owned source descriptors. The explicit registry bundles App v1, Basic v1, Website v1 and Game v1 file manifests and deterministic initial Git revisions; future versions require new retained artifacts. Editing `templates/app`, `templates/basic`, `templates/website`, `templates/game` cannot silently change an existing version. Text manifests and explicitly base64-encoded binary assets share the same exact Git identity and leased staging/promotion path. PostgreSQL has no legacy repository/source-repository metadata.

The registry retains a source-only acceptance artifact derived from Basic v1 for
native runtime tests. It has no public catalog row or default activation. Cloud
optional-database acceptance now creates published Basic through the dashboard
session endpoint and authors observation source with workspace tools; it registers
no private starter or alternate creation path.

`templates/app` is the canonical App authoring source; the bundled immutable registry retains exact supported versions for Project bootstrap; retired `starter` selection is rejected. There is no GitHub starter mirror, starter sync/publish command, publication workflow or publication credential owner.

A new Project without a checkpoint materializes its exact selected template offline into reserved staging, initializes local Git on `vibeeasy/dev`, verifies the fixed initial commit, clean worktree and absence of remotes, and promotes without replacing an existing target. Interrupted staging is disposable under the ProjectSandbox admission; an existing checkout and unsaved edits are preserved. Initialization provenance permits recovery after a lost promotion acknowledgement. Missing artifacts fail closed. Dependency installation and development D1 preparation then follow the established runtime path.

Normal hydration uses only internal checkpoint/template state. A recorded checkpoint never falls back to a template or legacy repository. Development runs this architecture on the clean PostgreSQL baseline; old development identities and Projects are not imported.

Internal command consumers require explicit `execution_outcome: completed` with no timeout before interpreting exit status or output. Unknown completion remains inspect-first even at exit zero; it cannot prove absence, prepared state, migrations, SQL integrity, local Git revision or HTTP readiness. Parsed observations also require complete, untruncated output. Public `workspace.exec` preserves its bounded structured unknown result, and telemetry reports unknown rather than success. Checkpoint failure with unresolved work does not restart preview; previously verified durable snapshot/source state stays durable. Snapshot/restore staging is retained while an unknown command may still use it. Cleanup uses the original deadline, preserves the initiating cause and propagates its own uncertainty rather than making the operation retry-safe.

Generated-application dev-server readiness verifies the canonical managed role and the actual HTTP response on port 5173. If startup fails, the runtime inspects the process and captures a small bounded private output sample before stopping the owned process. Definite early exit and observed readiness timeout return `workspace.unavailable`; an unconfirmed process outcome returns `workspace.outcome_unknown`. A failure-only `workspace.startup_failed` restricted console record retains the bounded redacted stdout/stderr sample, process state and observation/cleanup status. `startup_diagnostic_id` links the safe exception summary to that private record; generic telemetry/Sentry and public responses never receive the tail. A bounded recognized missing-module, syntax, port or memory failure line supplies the actionable sanitized summary; surrounding source/output remains restricted. Delivery state distinguishes console emission from sink failure and never claims ingestion. Secondary inspection/cleanup exceptions remain alongside the primary startup cause. An independent logs-provider rejection raises `workspace.unavailable` with its original cause and `workspace.logs` phase; legitimate no-process and empty logs remain ordinary observations.

`ProjectsService` owns one transactional admission operation for creation and recovery. It locks the ownership Workspace row with `FOR NO KEY UPDATE`, resolves existing intent, and checks `maxProjectsPerWorkspace` before inserting a new Project. Read Committed isolation makes the capacity query after lock acquisition observe previous admissions. The existing Workspace/slug uniqueness constraint owns the naming namespace, including concurrent create/rename conflicts.

Project display names are trimmed and Unicode NFC-normalized before persistence. The Projects-owned helper derives a lowercase ASCII slug through Unicode transliteration and hyphen separation; rename regenerates it automatically. Names that derive to the same slug conflict within one ownership Workspace (`project.slug_conflict`), without suffix allocation. Other Workspaces may reuse that slug; every retained Project reserves its slug. Natural create recovery requires the same normalized display name and intended template; a different same-slug name is a conflict. Existing stored slugs are not backfilled. Canonical `project_id` remains stable API, dashboard and preview/production routing identity.

Every retained Project row counts, including incomplete intents and formerly archived rows. Recovery of an existing intent remains possible at or above the configured cap. PostgreSQL rows are the accounting authority, without a separate counter or reservation store. Denial is the expected `project.quota_exceeded` outcome with safe limit details.

REST and MCP composition inject the validated Project policy into the service. The cap belongs to the ownership Workspace, shared by its members; it is not a total across all Workspaces a user can access.

## Authentication and authorization

Better Auth runs in `apps/auth`.

The Auth Worker owns:

```text
BETTER_AUTH_SECRET
human identity/session lifecycle
sign-in/consent
Cloudflare OAuth authorization server behavior
Cloudflare authorization grants/tokens in OAUTH_KV
```

The Platform Worker does **not** hold `BETTER_AUTH_SECRET`.

Platform's `OAuthResourceServer` owns MCP Bearer extraction, RFC 9728 metadata/challenges and canonical request-origin/audience/expiry enforcement. Its sole token validator is the private Auth Worker `validateToken(resource, token)` RPC over the existing `AUTH` Service Binding, forwarding to `OAuthAuthorizationServer`. Platform performs no JWT/JWKS verification or global fetch interception. Only verified `props.userId` and `auth.scope` feed the neutral Principal and existing tool runner; client IDs/raw tokens never establish Project ownership. Invalid, expired, revoked or wrong-resource tokens receive 401; a missing/unavailable Auth validator receives 503 with no anonymous fallback. Human REST sessions retain the narrow Better Auth session Service Binding boundary.

Provider-owned resource metadata lives only at the exact canonical `/.well-known/oauth-protected-resource/mcp` URL, with GET/HEAD/OPTIONS and no-store responses. Basic MCP discovery requires no operation scope, so resource metadata/challenges advertise no mandatory scope catalogue; Auth discovery and consent own available scopes. Each tool still enforces its existing operation scope before invoking the action. Tool-level scope denial keeps the existing MCP error semantics rather than reparsing tool bodies at the OAuth transport boundary.

Authorization order for Project operations is:

```text
resolve authenticated principal
→ resolve Project ownership/membership
→ only then access Cloudflare/Sandbox/provider state
```

OAuth scopes do not replace Project ownership checks.

Session cookies remain host-scoped; do not broaden them to a parent domain that contains untrusted preview applications.

The human control panel is a React SPA and narrow Worker at `dash.vibeeasy.dev`.
Dashboard email/password sign-in and signup render inside the React SPA and submit to same-origin `/api/sign-in` and `/api/sign-up`. Sign-out also stays in the SPA. The dashboard Worker validates bounded canonical credentials and mutation Origin/Fetch Metadata, calls the narrow Platform session facade, and projects only checked host-only HttpOnly Path=/ SameSite cookies (Secure on HTTPS). Auth remains the sole identity/session authority; the facade invokes the existing Better Auth handlers and admission/personal Workspace lifecycle. Signup supplies the non-identifying server display name “VibeEasy user”. Successful mutations return 204 without Auth JSON, tokens or redirects; safe generic errors discard upstream bodies and cookies.

Dashboard `POST /api/account/change-password` and `/api/account/revoke-other-sessions` map only to Platform `/session/change-password` and `/session/revoke-other-sessions`. Both validate bounded canonical inputs and same-origin mutation framing. Better Auth authenticates the current cookie before mutation. Password changes always request other-session revocation; pinned Better Auth rotates the submitting browser's session, whose checked host-only cookie must reach the browser. Separate other-session revocation retains that session and requires no new cookie. Browser success is bodyless; Auth tokens/user data and raw error bodies never reach JavaScript. Lost responses remain unknown, with no automatic replay. Identity inspection can establish session validity but cannot certify a password change.

Account email is a separate read-only resource at Platform `/v1/control-panel/account`, explicitly mapped to dashboard `/api/account`. The existing Better Auth session capability projects only email; no internal user/session/provider identity or placeholder name enters the resource. Account reads are no-store, scope-isolated private data and never telemetry. The dashboard has no direct Auth database access and forwards only its session cookie to the exact Platform read.

The dashboard uses a fresh Platform `/v1/control-panel/identity` read through its service binding. Platform resolves the Principal with Auth and returns only an authenticated marker and opaque account cache scope. Browser code receives no session credentials or internal IDs; backend authorization remains authoritative. Background verification retains the current private shell while unresolved, but asynchronous cache writes are fenced. Resolved logout/account changes suspend old rendering before paint, cancel private work, discard scoped cache and invalidate routing. Cross-tab messages carry only identity invalidation. Lost mutation responses require identity inspection rather than automatic replay; failed sign-out alone is not proof of logout. The current dashboard binding targets development; later production cutover changes that binding behind the same dashboard origin.

Auth retains its own script-free native `/sign-in`, `/sign-up` and `/authorize` pages with `/consent` form submission for MCP/OAuth. Auth SSR and dashboard React consume one transport-independent credential presentation in `@vibeeasy/ui`, along with shared shadcn/Vega theme, font and branding. Dashboard authentication needs no cross-origin browser navigation or durable continuation state.

Auth's public MCP authorization server uses pinned `@cloudflare/workers-oauth-provider` (`OAuthAuthorizationServer`). Root discovery advertises `/authorize`, `/oauth/token` and `/oauth/register`, with the canonical Auth origin as issuer and the exact MCP resource as audience. Better Auth supplies only the human session/user identity to this path. Provider clients, grants, codes, tokens and encrypted consent transactions live in Auth-only `OAUTH_KV`, without PostgreSQL duplication. CIMD uses `global_fetch_strictly_public` and provider validation/negotiation; DCR supports public and confidential clients through the same explicit consent page. No consent-remembering secret or automatic grant reuse is enabled.

Cloudflare issuance and Platform resource validation use the same provider-owned path locally and in deployed development. Better Auth has no MCP/CIMD/JWT plugins, OAuth route forwarders or PostgreSQL OAuth/JWKS tables. PostgreSQL retains generated human users/accounts/sessions/verification and session rate limits alongside VibeEasy business state. Fresh hosted ChatGPT acceptance is tracked separately in Task 241 and is not implied by synthetic or local OAuth proof.

Native forms keep `Referrer-Policy: strict-origin`, same-origin POST checks and `form-action 'self'`. The credential form owns the first native submit control so Enter submits credentials/continuation rather than selecting a social-provider placeholder. Login/signup switching preserves a bounded original authorization query, which the provider revalidates on each credential page/submission and again at `/authorize`. Credential creation receives no OAuth continuation fields. Consent shows escaped provider-derived client name, requested scopes, redirect hostname, CIMD domain or a self-registration notice, and a loopback warning where applicable. The provider stores the validated request; the form carries its browser-bound ten-minute handle, decision and an Auth-secret HMAC binding to the exact user/session shown. Authenticated continuation and consent show the verified email and Use another account. Consent account switching consumes the old provider transaction without issuing a grant, confirms Better Auth session revocation, then returns to native sign-in using only the provider-stored request. Native continuation sign-out revalidates its bounded query before mutation. A new account must receive and approve fresh consent; stale or tampered account bindings fail closed before provider consumption. No internal identity/session IDs enter markup. Approval/denial consumes that handle and clears its Secure HttpOnly host-only binding cookie. Scope policy is the shared agent catalogue plus `offline_access`; unknown scopes fail closed.

Only provider-validated destinations become callback navigation authority. Request errors redirect only when `parseAuthRequest` attaches a trusted redirect; unknown clients, invalid redirect URIs, metadata failures and invalid consent handles fail locally with safe copy. Callback navigation uses the existing no-store continuation document so an external callback does not violate form CSP. Account/session creation is not rolled back by navigation or lost responses: inspect the existing session rather than replaying signup. Cookie and consent lifetimes are provider-owned; no parent-domain cookies are introduced.

## MCP surface

MCP uses the same services as REST. Canonical schemas and public ID/error primitives live in `@vibeeasy/contracts` where shared across transports.

The official SDK HTTP handler serves modern per-request envelopes and supported 2025-era `initialize` clients through its stateless compatibility mode. Both use the same authenticated server factory, tool registry and scope runner; protocol compatibility never bypasses token or resource authorization. Each request owns a fresh server instance, with no MCP session persistence. Authenticated standalone legacy GET/DELETE session operations return 405; unauthenticated requests receive the provider challenge. MCP tools own independent database scopes; discovery and streamed response framing retain no shared client. Workspace requests close their initial authorization scope before lease admission and close a fresh membership/development-intent scope before runtime work. Source selection and checkpoint metadata use independent short SQL scopes; native, DO, R2 and Workflow waits retain no connected client. User-facing results recheck current membership after the wait, while manual checkpoint backup registration, staging and finalization guard membership at their SQL write boundary. EOF, stream failure and cancellation still wait for already-started tool actions to settle and close their scopes. Receiving response headers is not tool completion; disconnect does not imply rollback.

Project tools use `projects.*`. Workspace/browser/code/deployment tools take `project_id` when the caller must select a Project.

The machine interface optimizes for semantic intent rather than provider plumbing:

```text
projects.*
workspace.*
workspace.read_image
code.*
production.*
```

Provider IDs, repository URLs, raw internal UUIDs, runtime PIDs/session IDs, Workflow IDs, D1 IDs, dispatch namespace details, and credentials remain internal unless a deliberate product feature exposes them.

Tool descriptions/annotations are guidance, not enforcement. Application services remain responsible for authorization, concurrency, idempotency/retry behavior, bounds, and destructive-operation safety.

## Project source and development workspace

Checkpoint promotion requires Working source continuity as well as archive integrity.
The native Project Sandbox owner retains one bounded durable record of physical
generation, potential-writer activity and exact verified ready checkpoint coverage.
Replacement with uncovered activity, recovery/destruction risk, or missing/corrupt
legacy evidence blocks preparation and checkpointing with
`workspace.source_continuity_unknown` before restore, capture or a new release.
Clean cold recovery requires the exact covered archive/SHA selected by PostgreSQL;
warm source is never replaced. Potential activity is uncertainty, not proof of lost
bytes. Uncheckpointed edits remain ephemeral.
After first complete preparation, an absent source directory also requires covered
baseline admission even if compute generation is unchanged. Interrupted initial
template staging remains recoverable under trusted new-Project provenance before
ordinary source acknowledgement; preparation itself grants no checkpoint coverage.
Modern no-native bookkeeping cold observations can be matched once to the exact
current ready pair and native coverage. A proven preserved bookkeeping barrier uses
its exact physical identity. Neither case relaxes native-writer or legacy fencing.

New Project admission alone sets trusted bootstrap provenance in PostgreSQL.
The additive migration leaves existing Projects unverified; missing native evidence
does not authorize template bootstrap even when no checkpoint history exists.
Native continuity records are never expired or pruned into safety. Apply the
additive schema before rolling out the Worker, and keep uncertain legacy Projects
fenced for operator inspection; an ordinary checkpoint cannot accept an older baseline.

The checkpoint owner acknowledges coverage only after verified PostgreSQL
finalization, for the captured native generation/activity and exact checkpoint,
archive and SHA. Native admission/comparison rejects stale continuations.
A lost acknowledgement is inspected by its exact receipt without repeating the
write. Refused/missing coverage leaves uncertainty; an already-finalized pair and
manual release intent remain durable. Ready-history replay never covers subsequent
activity or rewinds current/desired pointers. PostgreSQL and native storage remain
separate authorities, without a distributed transaction.

Checkpoint settlement preserves primary capture/verification failures alongside
independent receipt, metadata, coverage-inspection and writer-resume failures.
Failed receipt observation is not verified absence. A finalized pair remains
saved when coverage or restart is uncertain. Exact read-only coverage/retirement
confirmation may resolve a lost reply without repeating the mutation; the
initiating exception remains in protected origin evidence with its reconciliation
status. Unconfirmed effects keep their existing fences.

Project checkpoint source truth is an immutable DirectoryBackup object in R2, with an optional D1 snapshot selected by the PostgreSQL current-checkpoint pointer. Normal IDE authorization and hydration consume authorized internal source metadata and the private backup gateway, with no repository identity or GitHub credentials. The Platform has no GitHub Project-source client, credential mediation, configuration or dependency. Deployment source verification and clean builds receive the exact Project revision through their existing narrow capabilities; the queued service reads no provider repository identity. This contract does not establish deployed production acceptance.

The mutable Project checkout lives at:

```text
/workspace/project
```

and runtime code uses:

```ts
PROJECT_DIR
```

Conceptual hydration/recovery:

```text
Project metadata
  ↓
current internal checkpoint or selected immutable template
  ↓
create/wake physical Sandbox
  ↓
restore verified DirectoryBackup or materialize exact template into /workspace/project
  ↓
publish source readiness for bounded file operations
  ↓
frozen dependency preparation only for an explicit runtime consumer
  ↓
start generated application dev server if needed
```

Physical Sandbox compute is disposable. Explicit `workspace.checkpoint` is the save boundary during active development. Automatic checkpointing happens only before eligible idle retirement. Unexpected physical loss can discard active-session source and D1 changes after the latest completed manual or retirement checkpoint; beta has no zero-loss guarantee.

A checkpoint quiesces the managed dev and semantic roles, prepares an exact local Git revision, captures and verifies a DirectoryBackup source object, and, when the exact source configures the canonical DB binding, pairs it with a verified immutable logical development DB snapshot. Source-only checkpoints explicitly store a null snapshot reference. PostgreSQL atomically makes the verified checkpoint ready/current. Immutable Project-owned source-backup metadata carries the Git SHA and provider integrity record. The prepared marker binds the selected immutable template identity, local branch and physical runtime generation. Its separate dependency, D1 and restore facts are settled only after their own work succeeds. It does not track a mutable checkpoint SHA: a prepared workspace preserves active unsaved edits after checkpointing. Invalid or unreadable prepared state never authorizes replacing an existing checkout.

Source selection happens after ProjectSandbox admission acquisition. A ready current checkpoint must reference valid Project-owned source-backup metadata; cold hydration restores that exact record and verifies Git root, branch, HEAD and cleanliness. Only a Project with no current pointer, no checkpoint attempts and zero checkpoint sequence can materialize its exact retained template. Missing, corrupt or unfinished durable state fails closed. There is no legacy importer, remote Git path or template fallback for a recorded checkpoint.

DirectoryBackup restore requires an absent target and stopped managed roles. An intact target after a lost restore response is inspected against the expected SHA rather than restored again. Template materialization uses disposable staging with no-clobber promotion. Local Git needs no remote. An initialization marker permits the exact source-paired D1 restore after verified source is published; an arbitrary existing unprepared checkout cannot authorize a D1 reset. A persisted restore-pending fact blocks automatic import replay after a lost or failed reply while file repair remains available. The initialization marker is removed only after that restore succeeds. Active prepared source is never implicitly replaced. Checkpoint capture uses its existing ProjectSandbox admission and prepared local source without selecting cold recovery, so a known unfinished checkpoint does not prevent an explicit new capture from that checkout. Development uses the finalized source architecture and the clean PostgreSQL baseline after its intentional reset.


Workspace operations that require source recover cold/recreated compute transparently when continuity is verified, rather than forcing callers to call a separate preparation primitive first. Uncovered loss or missing legacy evidence requires inspection.

`code.outline` uses a separate IDE-owned code-intelligence capability. A checked direct-Node `.mts` HTTP bridge and pinned `typescript-language-server` 6.0.1 run inside the current Project Sandbox, with the language server selecting that checkout's installed TypeScript/tsserver explicitly. The bridge is disposable with the physical Sandbox; its process is discovered and checked on each request, so a new physical generation cannot reuse a stale session. Project source and its PostgreSQL current checkpoint remain authoritative. The bridge synchronizes the requested source generation through a TypeScript project-info response before returning bounded workspace-relative symbols.

Definition and reference lookup use the same semantic bridge and generation barrier. The bridge opens the current target source for each query and closes it afterward. It validates returned locations against the Project source root, omits external locations, and bounds the public result without claiming provider pagination. Query timeout or process loss returns workspace unavailability rather than a partial result.

ProjectSandbox persists a monotonic IDE source generation. Write/edit and arbitrary command execution reserve a new generation before their possible source mutation under the same ProjectSandbox admission. Failed or unknown provider outcomes may conservatively advance it; an acknowledged change can never remain at an older generation. All four semantic reads hold one ProjectSandbox admission across source preparation, semantic-role startup, provider work and the final generation recheck. For a new generation, the bridge arms a TypeScript project-load progress waiter before opening the target file and reloading disk-backed project state. It advances the synchronized generation only after a matching load start and finish plus a valid project-info response. If no load cycle can be proved before the deadline, the query fails unavailable. A process loss, failed barrier, or changed generation at response time also returns workspace unavailability. Changed diagnostic scope uses Git's current checkout diff and untracked files, expanding to the workspace file index when project/package configuration changed; workspace scope uses that index directly. Both are bounded and advisory rather than a replacement for build/test execution.

REST workspace state/ensure and MCP `workspace.status`/`workspace.ensure` share
the IDE source/process projection and contracts described in
[the agent interface](agent-interface.md). Both fields
are required; preview/readiness/eligibility/navigation fields are deleted.
Status authorizes before non-waking inspection and never fetches an external URL,
acquires a mutation lease or touches durable activity. Ready prepared source can
have no dev role. Original observation errors propagate; incomplete generation
evidence fails unavailable rather than fabricating cold source.

Foreground execution identity, protected native receipts and execution-scoped descendant settlement follow the [native ownership contract](code-architecture.md#native-sandbox-boundary). Command outcome and observed local activity remain distinct; public asynchronous inspection/cancellation and the broader admission replacement retain their separate task owners.

Managed local startup uses ordinary explicit ensure under Project admission.
The old human-only native active-start receiver/guard and supervisor mode are
removed. Existing role-generation validation, source continuity, descriptor-pinned
I/O, pending-effect accounting and source-preserving recovery barriers remain.

Dashboard/REST preview navigation and startup operations are absent, with ordinary
not-found handling before auth/provider/compute access. Agent ensure defaults to
source/dependency preparation; explicit local startup remains available. Native
exec/image verification and confirmed current Live URLs are the retained paths.
Capability issuance and external status probes are deleted. Hosted ingress,
verifier and preview transport are removed; Task 513 records development rollout.

A generic native/RPC rejection cannot prove non-admission, including initial directory admission. Unknown ensure outcomes permit fresh same-Project observational reconciliation only after the DB restore/migration phases have completed and the operation reached dev-server readiness. The original deadline bounds marker, physical generation, role and HTTP readiness observation. A fresh observation failure retains the initiating cause with a bounded reconciliation classification; it never repeats preparation or destroys compute automatically.


### Project workspace mutation admission

Each ProjectSandbox Durable Object owns one bounded foreground mutation record keyed by trusted Project identity. A submitted mutation makes one claim decision: it starts with an exact token, epoch and physical generation, or receives `workspace.mutation_busy` with the current operation ID, optional execution ID and retry guidance. The client does not queue, poll, heartbeat or automatically retry the submission. A lost claim response is unknown and requires inspection before resubmission. HTTP and MCP pass request cancellation only before the claim; disconnect does not revoke admitted work.

The Sandbox records native participation and command identity before launch. An admitted native receiver drains local continuations before it marks scoped activity settled. A terminal command result alone does not prove all descendants stopped: the pinned namespace must be dead and its protected process view empty. Unknown external command effects remain on execution history even when the local writer is settled, allowing a later unrelated mutation without replaying the command. A live or uninspectable writer blocks conflicting work in its generation with exact owner evidence. Eviction reattaches to the same native execution; confirmed physical replacement revokes only the prior generation and records source continuity risk. Background and managed-role writers remain separate from this foreground admission proof.

The caller releases its exact token after completion or a known pre-effect failure. Release writes one bounded completion receipt atomically. A lost release response gets one fresh read of that exact receipt; missing evidence remains inspect-first unknown. Checkpoint finalization retains its separate PostgreSQL receipt and reports `workspace.checkpoint_completion_unknown` if admission cleanup is unconfirmed. Source reads that can hydrate compute and edits enter admission; passive status, logs, processes and image observation do not. Fresh authorization precedes admission and is rechecked before publication. Database scopes end before native/provider work. Existing exact-edit errors and confirmed file absence release their admission without a Project-wide fence.

Cloudflare's pending-I/O lifetime protection can keep disconnected work alive for a bounded period, but it is not settlement or exactly-once execution. Durable Sandbox state, native identity and business receipts decide recovery. Operator/test destruction and checkpoint-covered idle retirement retain separate attributed authority. No public workspace reset endpoint exists.

`workspace.list` and REST `GET /v1/projects/:projectId/workspace/files/list` return a shallow directory view: omitted `path` means the Project root, and all returned paths are relative to that root, including calls on `src`. Returned file paths can be passed unchanged to `workspace.read`; directories can be explored with another list call. Hidden, dependency and build directories appear as entries without recursive traversal. Each result contains `files` and `truncated` and is limited to 200 entries and 32 KiB of UTF-8 JSON, including escaping and envelope overhead. Enumeration stops inside the container, before transfer, and uses the remaining operation deadline and existing command lifetime bound. Missing/unreadable paths fail rather than becoming empty lists. Directory symlinks are represented without following them; listing through a symlink component is rejected. Entries retain filesystem order; neither sorting nor a coherent snapshot is promised while application processes mutate files.

If `truncated` is true, list a known child directory. For a large flat directory, use bounded `workspace.exec` inspection with an explicit filename prefix and count cap (for example, `node -e` with `fs.opendirSync`, stop after 50 matches). Do not infer absence from a truncated result or claim repeating the same call yields unseen entries. No pagination cursor or listing state is maintained. This intentionally replaces the old recursive default; consumers must navigate directories explicitly. Deploy the Platform change before relying on these semantics in remote clients; shared source does not update an already deployed server.

Native verification scripts use the canonical exec error/outcome taxonomy; see [verification semantics](agent-interface.md#17-project-local-verification-semantics). Unknown command outcomes require inspection. Local checks, saved source, queued release and confirmed Live are separate facts; no hosted development preview is available.

## Source editing

`workspace.write` is whole-file desired-state replacement.

`workspace.edit` is an exact optimistic replacement primitive:

```text
old_text missing            → context conflict
old_text unique             → replace
old_text ambiguous          → conflict unless explicit replace_all semantics apply
old_text === new_text       → validate context, no write
```

The service performs read-match-write inside one Project coordination lease.

No fuzzy matching, hidden normalization, regex repair, line-number mutation identity, or provider/model-specific patch language belongs in the canonical edit contract.

UTF-8/text semantics, byte bounds, BOM/line-ending preservation, and final filesystem atomicity/path/symlink/unknown-write guarantees are owned by the current workspace implementation plus Task 114's release audit.

## Native application access and trust boundary

Generated application code and its source, DOM, output and images remain untrusted.
The Platform has no hosted preview host parser, signed bootstrap/control cookie,
proxy or WebSocket bridge. Old hosts, tokens, cookies and upgrade requests cannot
select a Project or become API/Live routing. Removing this path does not authorize
copying Platform sessions, OAuth/provider credentials or internal control metadata
into generated application code.

Agent-local verification uses the managed application inside Project compute at
the fixed LOCAL_APP_ORIGIN. Application accounts remain separate from Platform
identity and Live; their `vibeeasy-app` cookies and HTTPS production-origin policy
retain their existing owners. Confirmed Live is the human review path.

Two private native HTTP consumers remain: ProjectSandbox-admitted semantic calls at the
fixed semantic port, and local application readiness during exact ensure
reconciliation. Neither accepts a public port/origin selector or upgrade. Native
request counters and response-consumption/cancel/error fences protect retirement
through the response lifetime. The existing operation/readiness clocks apply;
transport failures retain their cause. Preview-only socket counters, frame/
connection quotas and token lifetime are gone. Source/lease/native-work/finite-hold
fences remain independent of these HTTP observations.

Cloudflare documents eventual Worker/DO code propagation and socket termination
on DO code updates. This does not prove arbitrary commands stopped or authorize
compute destruction/source replacement. Task 513 records the actual old-session
inventory, matched publication and resource retirement; local tests alone never
establish hosted cutover.

## Browser and code-intelligence ownership

Verification uses finite ordinary Playwright through `workspace.exec` and bounded
`workspace.read_image`. There is no Browser Run REST/internal provider acquisition,
remote session, connected observer or browser quota. Native scripts retain exec's
write/open-world/inspect-first semantics. Run-owned profiles and images are ephemeral;
source, application text, logs and images remain untrusted. Local verification does
not prove hosted image consumption or production publication.

ProjectSandbox retains source/semantic admission and generation ownership;
retired browser storage is not cleared automatically. Applied migration history is
preserved, with a separate quota namespace deletion after the
[ownership-safe development drain](local-development.md#browser-run-retirement-and-development-drain).
Hosted dashboard preview, signed preview routing and template bridges are removed. The retained-product acceptance and human holds are recorded in [the queue](../tasks/README.md) and the owning task records.

TypeScript semantic tooling operates against the current Project workspace generation rooted at `/workspace/project`. Public locations are workspace-relative and bounded; provider/LSP absolute paths and internals remain private.

`workspace.exec` consumes one absolute operation deadline across workspace preparation and command launch. The ProjectSandbox foreground admission serializes that source/runtime sequence; no PostgreSQL row lock is used for command admission. The native execution has its own finite lifetime under the remaining deadline. A short start wait may return a running receipt; an authorized later inspection waits once, without reacquiring mutation admission or replaying the command. The IDE service supplies the validated policy. Remote timeout, local observation timeout and uncertain provider disconnect retain unknown outcome and inspect-first retry semantics.

Command output and development-server logs each have a combined stdout/stderr byte budget per result. The native Sandbox adapter drains customer pipes in an image-owned supervisor, retains only the execution's combined byte budget, and transfers bounded cursor output. Native handles remain inside the DO; `output()` is not used for customer commands. Exact foreground execution runs under the protected PID-namespace owner selected by 526; a process-group signal alone is not settlement. Missing namespace/cleanup evidence, retained local activity or deadline expiry preserves unknown outcome. UTF-8 fragments at a byte cutoff are omitted; `truncated` reports a provider truncation or local byte cutoff. Log observation does not wake compute; log-read failure propagates an unavailable error with its original cause, never empty-success logs.

Native process cancellation has a shorter lifetime than the enclosing operation. The native exec owner attaches exit observation before exposing the handle, then detaches abort forwarding and guards Files/shim cleanup kills after confirmed exit. Rejected exit observation preserves uncertainty and its cause; it cannot authorize signalling a process with unknown lifetime. The original operation deadline still bounds stdout/stderr draining, byte validation and file-pin stdin/exit cleanup. A file-pin exit while descriptors are in use fails the source operation; cleanup cannot replace an earlier source error or grant another deadline. These finite helper processes are separate from the managed dev/semantic role groups. No permanent monitor or timer is added.

## Development D1 and checkpoint coherence

Development database state belongs to the Project's development workspace.

Preview uses local D1 simulation through the canonical generated-application `DB` binding. Development mode does not provision real remote D1 merely to support preview.

Project-owned `database_enabled` permits managed database use; it does not prove
that a source revision uses it. The existing local D1 fingerprint validates
`wrangler.jsonc`: absent configuration, an omitted `d1_databases` field or an empty
array means no database. Dependencies and migration directories alone never imply
DB use. Malformed configuration, unsupported bindings, remote D1 or invalid
canonical migration inputs fail closed. Canonical DB source with disabled capability
returns `project.database_not_enabled` before any D1 import or migration. Enabled
but unused capability remains source-only.

Checkpoint preparation determines usage while controlled writers are quiesced.
`source_backup_id` remains mandatory; only an explicit null `snapshot_id` means
source-only. Such checkpoints perform no DB export, snapshot row/object creation,
verification, import or persistence-root reset. DB-backed checkpoints preserve
verified source+DB coherence; a missing/corrupt expected snapshot never becomes
source-only. Cold source access restores the exact source; explicit runtime
preparation subsequently installs dependencies when required.
Retirement-only automatic checkpointing uses the same decision and finalization
fences. This development support does not yet establish DB-less production publication.

File read, list, write and edit prepare verified source without inspecting or changing dependency or D1 runtime inputs. Explicit ensure, command and semantic consumers prepare their own runtime prerequisites. Runtime preparation fingerprints the generated application's dependency and local D1 inputs. When either changes, it stops and verifies exit of the canonical dev server before installing dependencies or applying local migrations. Only an explicit start request starts a fresh server after preparation; a failed install or migration leaves source usable for repair and runtime preparation available for a later convergent ensure. Unchanged source edits keep the existing Vite server and its HMR session.

Development DB snapshots use a versioned logical SQL export from local D1. The Platform Worker streams bytes across the Sandbox RPC file boundary into a private R2 object keyed by Project and SHA-256. PostgreSQL owns immutable size/checksum/format metadata and a `staging`/`ready` state; `ready` requires R2 checksum and size verification. A staged row or orphaned object remains reconcilable after an unknown upload or metadata failure. DB-backed cold preparation matches the restored Git revision to the current ready Project checkpoint, verifies the expected R2 object, then streams and hashes it into the Sandbox. Every import replaces the owned local D1 persistence root before applying migrations from that same source revision and starting a fresh dev server. A mismatch or missing/corrupt expected snapshot blocks readiness rather than resetting user data.

Checkpoint export first checks the local D1 schema for virtual tables using a boolean-only query. An unsupported virtual table blocks snapshot creation before a PostgreSQL snapshot row can become ready. The beta logical format preserves the [checkpoint-portable subset](app-standard.md#checkpoint-portable-development-d1-subset); its SHA-256 establishes exported SQL byte identity, not unrestricted SQLite semantic identity. Large integers outside JavaScript's safe range are excluded from the exact recovery promise and are not detected by scanning customer data.

Logical export writes table schema before data so foreign-key child rows never
precede creation of their parent tables. Separate Wrangler schema/data exports
share the checkpoint's writer quiescence. The runtime bounds schema bytes before
using pinned Wrangler's SQL statement splitter. Tables and indexes precede data
so referenced unique keys exist; triggers and views follow the streamed data so
restoration does not replay insert triggers. Integrity metadata
describes the final assembled SQL. Old invalid exports fail closed rather than
silently replacing the checkpoint or dropping rows.

Checkpoint holds one ProjectSandbox mutation admission and one absolute operation deadline while it stops and verifies exit of controlled dev/semantic roles, prepares the local source SHA, captures source with DirectoryBackup, verifies the completed immutable source metadata/object, exports and verifies local D1 when used, stages the source backup with its explicit optional snapshot reference, verifies required artifacts again, then marks the pair ready and current in one PostgreSQL transaction. Source verification streams the exact R2 object through bounded SHA-256 hashing without buffering the archive. Missing, corrupt or changed source cannot finalize. The server restarts when it was running before checkpoint; the semantic role restarts lazily on the next semantic operation. A restart failure after finalization leaves the pair current and directs the caller to `workspace.ensure` with `start_development_process: true` to recover local application readiness.

Source R2, local D1 and PostgreSQL do not form a distributed transaction. DirectoryBackup capture, immutable metadata registration, R2 snapshot staging and PostgreSQL staging/finalization hold durable ProjectSandbox admission. A completed native operation receipt recognizes a lost capture return without another backup; pending/retiring receipts require inspection. Read-only PostgreSQL receipts recognize committed lost registration/stage/finalization responses without replay. Unknown local writers remain fenced across eviction until scoped native settlement or exact physical replacement. External command effects remain inspect-first on execution history and never authorize replay. A newer staged sequence prevents stale finalization from replacing the pointer. Partial attempts may leave unreferenced source or DB artifacts; the previous current pair stays intact. Every new capture uses a distinct operation/backup identity, so an explicit repeated checkpoint may create a distinct pair even at the same Git SHA. Snapshot rows identify only DB artifacts; checkpoint rows always reference source-backup identity and optionally reference a snapshot identity.

The durable current Project checkpoint pointer is VibeEasy/PostgreSQL state; immutable snapshot objects are provider resources tied to exact Project/source identity.

The internal DevelopmentCheckpointService owns this protocol for caller-identified intents. Manual checkpointing supplies a fresh internal UUID while retaining its existing public fields and result. Replaying a completed intent observes its immutable PostgreSQL checkpoint without touching compute or moving the current pointer, including when a newer checkpoint is current. An unfinished current staged intent reuses its recorded pair; a superseded staged intent remains inspect-first. Source receipts prevent duplicate capture, and unstaged DB artifacts retain the existing immutable snapshot convergence. Manual and automatic checkpoints share this service. A private verified-completion continuation can retire idle compute under the same admission before restarting controlled writers; source/D1 capture and PostgreSQL finalization are unchanged. Ready-intent replay also reconciles that continuation without recapture.

ProjectMaintenance is a separate Project-scoped SQLite Durable Object, keyed by the trusted internal Project UUID. It owns durable activity/checkpoint epochs and one maintenance alarm, independently of ProjectSandbox's work-hold alarm. Authorized admitted IDE operations mark potential activity before runtime access, including source reads that may hydrate/install/start code. No hosted preview visitor can mark activity. No customer request content enters maintenance storage. Passive status/log observations remain non-waking and do not mark activity.

Automatic checkpointing is retirement-only. Activity schedules the idle-retirement deadline; neither quiet development nor first-dirty age triggers a periodic checkpoint. At the deadline an alarm persists an intent, target epoch and future watchdog before invoking the private WorkspaceMaintenance WorkerEntrypoint. The entrypoint admits through ProjectSandbox, opens a fresh DB scope and checks active Project truth. Before any checkpoint quiescence, ProjectSandbox must permit retirement: private native requests/response streams, native work, finite holds and uncertainty veto checkpointing itself. A deferred outcome leaves the epoch dirty and re-arms a bounded retirement retry without stopping managed roles.

Dirty eligible compute uses DevelopmentCheckpointService to verify its source and optional D1 snapshot before retirement; clean idle compute needs no redundant checkpoint. Completion covers only the captured epoch. Activity arriving during the await remains dirty, denies retirement and moves the next idle deadline. Resumed writers conservatively retain dirty state for another retirement attempt, without a periodic checkpoint loop. The final ProjectSandbox fence checks current maintenance permission and physical activity under the same ProjectSandbox admission before destruction. A final refusal resumes controlled writers.

Alarms are at-least-once, not exact-time execution. ProjectMaintenance persists in-flight admission before its RPC. Settled busy deferrals retain the intent without spending a failure budget. AutomaticDevelopmentCheckpointService returns a trusted retryable result only when checkpoint capture/retirement has not begun; bounded exponential backoff and a finite per-intent budget survive eviction and activity. Source/lifecycle fences, exhausted failures, unclassified effects and expired in-flight watchdogs become durable blocked state with no automatic checkpoint or retirement replay. Legacy pending intents without admission evidence also block. First/last diagnostic references, phase, reason, next action and dirty coverage remain inspectable; alarm deletion alone never authorizes work or proves effects stopped. State/alarm updates are transactional; a storage/scheduling failure escapes for provider retry, while retained admission prevents a second mutation. Only verified completion marks durability. No generic automatic unblock exists: exact operator inspection and validated settlement are required; see the [maintenance runbook](beta-defect-runbook.md#blocked-project-maintenance). Previously persisted intents retain their identity and retirement veto for reconciliation; storage is never reset. Cold/unprepared source is not hydrated for automatic capture and cannot fabricate a save after unexpected loss. Retirement checkpoints provide recovery durability, never a production deployment trigger.

Physical destruction uses typed idle-retirement attribution and a durable attempt receipt. A lost response is inspected on a fresh same-Project stub: cold compute converges, running/unknown remains fenced without another destroy. Receipt replay cannot destroy a replacement. Provider inactivity is a longer fallback only; an unexpected stop cannot acknowledge a dirty epoch or fabricate a checkpoint. The latest completed source checkpoint and its optional D1 snapshot remain the crash-recovery boundary.

Manual checkpoint preparation also recovers cold compute without a caller
`ensure`. Only an absent preparation marker and absent Project checkout invoke the
application service's lazy current-checkpoint selection under the same ProjectSandbox admission, then the existing
exact source and paired D1 restoration path. Warm capture preserves unsaved
source/local D1 and staged-intent reconciliation; incompatible markers, incomplete
checkpoint history, corrupt saved artifacts and an existing checkout without its
preparation marker fail closed. Recovery starts no
dev server before capture and does not extend the checkpoint deadline.

`development-source/manifest.ts` now defines the internal `vibeeasy-source/1` complete-tree format and SHA-256 revision identity. It sorts relative POSIX paths, validates unique regular-file entries, executable bits and byte limits, and rejects unsafe/colliding paths before hashing. `development-source/policy.ts` defines inclusion independently of Git ignore/index state: nested dependency, Wrangler/Vite/cache/D1/package-manager directories and `.git` are excluded; `dist`, `build`, `.next`, `.astro` and `coverage` are excluded at the source root; `.vibeeasy-source-capture` and runtime `.env*`/`.dev.vars*` secrets are excluded, while `.env.example`, hidden configuration, locks, migrations and assets remain eligible. These are format and policy capabilities only; the active checkpoint source capture/restore path below still uses DirectoryBackup until its owning cutover tasks replace it. Empty directories have no manifest entry and are not retained by the planned saved-source format.

`development-source/r2-store.ts` provides an unselected internal R2 capability over the existing private source binding. It derives Project-scoped content and canonical-manifest keys from a trusted internal Project UUID, streams staged file bytes with size/SHA-256 checks and conditional immutable writes, verifies stored objects before manifest-last completion, and reads a selected manifest and file with exact digest checks. An ambiguous put is inspected at its expected key; absence at inspection does not prove an in-flight write stopped. The adapter has no latest pointer or runtime scheduling.

`development-source/ledger.ts` provides the unselected PostgreSQL publication owner. A Project row lock serializes writer-epoch handoff, one active save claim, and ready revision plus head publication. An attempt records writer epoch, sequence and captured generation before external work; after capture, the canonical manifest digest and counts are staged before R2 upload. Publication accepts that exact identity. A successor handoff first inspects the prior generation's expected immutable manifest, publishes it if complete, and otherwise requires confirmed physical loss before abandoning pending work. Same-attempt inspection reconciles ambiguous commit responses; old epochs and superseded attempts cannot move the head or erase newer saved coverage. Project-scoped foreign keys constrain the head and explicit hydration/build/download/checkpoint pins to ready revisions. Temporary pins require deliberate release and checkpoint pins are permanent. Each transition, including the private Project-identified maintenance caller, rechecks the initiating user's workspace membership in its short SQL phase. Scheduling, recovery and checkpoint/build/download callers are not yet wired to this ledger; later tasks own those consumers and the DirectoryBackup cutover. The active DirectoryBackup checkpoint path remains in use.

The passive native source-capture lane hashes a complete bounded inventory of regular files and stages changed bytes against an optional prior manifest under the protected physical-generation runtime directory, outside Project source. Without a prior manifest it stages every file; deleted files remain absent from the new complete manifest. A server-issued attempt and observed generation identify a receipt for lost-response inspection; an absent stage and receipt after the native lock settles permits the same claimed attempt to capture, while a partial stage or uncertain observation does not; the helper pins directory components, refuses symlinks and special files, checks inode/size/time around each copy, and revalidates the bounded inventory before completing the canonical manifest. It rejects oversized manifests and receipts before emitting output; the Worker separately bounds and validates native output. The staged bytes remain available after live edits. Opening a staged file verifies its size and SHA-256 against the receipt before returning bytes; release removes only the specified settled attempt. The staging count is bounded by QuotaPolicy, and a kernel-owned file lock excludes concurrent staging and releases on helper exit. A busy/changed tree fails without a completed manifest. This is a read-only, non-waking capability and makes no claim of an atomic multi-file application transaction. A private maintenance operation now composes one claim, passive capture, immutable R2 upload and fenced SQL publication through `development-source/save-service.ts`. Each SQL phase closes before native or R2 work. It retries an existing claim by inspecting the exact staged receipt and uploaded manifest, and reports saved, no-change, pending, failed or unknown; cleanup failure is secondary to publication. Durable scheduling, edit notification, public status and checkpoint adoption remain with later tasks.

The internal source capture/restore runtime supplies checkpoint source durability. ProjectSandbox owns Cloudflare DirectoryBackup and its private gateway, using the source R2 binding and `tar+zstd/1` integrity records. Under the caller's Project mutation lease with controlled writers quiesced, capture prepares a local Git commit only if dirty, verifies exact HEAD, `vibeeasy/dev`, repository root and clean status before and after backup, and stores both the completed record and verified Git SHA in its operation receipt before RPC return. Dev/semantic roles must be stopped. A changed or unverifiable post-backup source retires the object; deletion failure remains fenced with the exact rejected record in a retiring receipt. Tracked files excluded by backup policy are rejected, because their omission would make restored source dirty. DirectoryBackup itself does not detect concurrent source changes.

Source capture preserves `.git` and needs no Git remote. The fixed backup policy applies repository gitignore rules plus directory exclusions for `node_modules`, `.wrangler`, `dist`, `.vite`, `.cache`, `.data`, `.pnpm-store` and `.turbo`, including nested instances. These cover starter dependencies/build output, local Wrangler/D1 data, Vite and package-manager/build caches; ignored environment files and logs follow the repository's ignore rules. `/pnpm/store` and the canonical external development D1 persistence root are outside Project source. No custom source archive/transfer is used.

Cold source restore requires an absent `/workspace/project` and stopped managed roles. The image creates only the parent `/workspace`; the Project root must be runtime-created to avoid local Docker image-layer EXDEV. DirectoryBackup verifies size/SHA-256 and atomically replaces the absent target; then the runtime verifies exact local Git identity and cleanliness before any install or role startup. Existing directories or symlinks are never replaced. Failed post-restore validation preserves the full target for inspection. A lost RPC response requires exact source inspection, not destructive cleanup or blind restore. Native admission retains the backup/restore helper's exit even when SDK cancellation returns early.

Passive receipt inspection works after DO restart or physical compute destruction. Pending/failed operations never silently recapture; uncertain capture/storage failures retain the Sandbox admission evidence. PostgreSQL stores immutable Project/source-revision metadata and reconstructs the exact provider record. Only the checkpoint ledger advances the current pair. Normal cold source hydration and retained legacy Project migration remain separate work.

## Production D1

Production D1 is Project-owned provider state and is separate from development preview data.

Production DB applicability comes only from the exact ready deployment checkpoint: a non-null snapshot reference requires D1; a null reference is source-only. Project capability permission and current mutable source do not select deployment behavior. The six steps remain build/database/migrate/publish/health/activate. Source-only database/migrate steps commit skipped terminal truth under the Project/deployment locks, with no provider attempt or D1 credential construction; skipped satisfies ordering and retry selection. A real production D1 is provisioned only for DB-backed checkpoints. `ProductionDatabaseService` is a deployment-only capability; Project creation, preview and development checkpoints cannot construct it. The canonical deployment Workflow composes provisioning and exact-source migrations.

PostgreSQL `production_databases` owns one persistent resource claim per Project. Before any provider call, it commits the deterministic name, controlled account and fixed configuration (unrestricted jurisdiction, no location hint, disabled read replication). Provider calls run outside transactions. Name-filtered inventory is searched to exhaustion within bounded pages, and only exact-name equality can reconcile an already-durable creation claim. One compatible candidate is verified with GET; multiple candidates or incompatible identity/configuration fail closed. Cloudflare rejects a duplicate name within the account; concurrent create calls and lost responses converge through that same claimed name. An exhausted operation budget retains unresolved intent for later inspection.

Once the exact provider UUID is persisted, ensure uses only GET of that UUID. Missing resources and name/configuration drift never trigger replacement or adoption. PostgreSQL compare-and-set and account/name/UUID uniqueness prevent conflicting ownership. Failed releases preserve the claim; the restrictive Project foreign key prevents deletion from erasing cleanup identity. Names alone never authorize destructive cleanup. Provider identity, credentials and response bodies stay internal; later migration/binding capabilities consume a provider-neutral Project reference. Development snapshot data is never imported implicitly.

Production migrations execute from the exact ready checkpoint and verified source backup, independently of the live development checkout. PostgreSQL records ordered checksums, observed ledger names and exact checkpoint/backup/resource provenance. Unresolved or partial execution retains a non-expiring Project fence; beta migrations are conservatively expand-first (see [the application standard](app-standard.md#production-migration-contract)).

The internal production binding resolver reads one coherent PostgreSQL snapshot of the authorized Project's deployment, ready checkpoint, source backup, production resource and completed migration run. Issuance requires the exact checkpoint, source SHA, backup digest, resource scope/identity, expected migration manifest digest and complete observed ledger. It creates no resource and never touches development compute. The capability is an immutable internal snapshot, consumed freshly for each publication attempt; it is not a public DTO or a substitute for release authorization.

For DB-backed checkpoints, the WfP metadata builder owns exactly one `DB` binding using `type: d1` and `database_id`. It accepts only checked artifact metadata, rejects customer binding/config and retention overrides, and emits an explicit empty `keep_bindings` list. The settings verifier rejects missing, duplicate, wrong-type or wrong-identity DB bindings after publication/inspection. This foundation does not upload, health or activate candidates; the publisher must reuse it and treat upload/query failure as an inactive candidate failure.

Source-only candidates omit DB entirely; settings inspection rejects any DB-named or D1 binding. An existing production D1 and its ownership row remain retained across DB-less releases; subsequent DB-backed releases reuse that persistent resource.

Generated application code still refers to its database binding as `env.DB`; that is legitimate application terminology and independent from the Project control-plane vocabulary.

## Deployment architecture

The Platform owns a `DEPLOYMENT_WORKFLOW` binding and an explicit
`DeploymentWorkflow` entrypoint with fixed `build`, `database`, `migrate`,
`publish`, `health`, and `activate` steps. All phases use their concrete domain
capabilities; missing deployment configuration fails closed. Explicit checkpoints create durable intent
and attempt the deterministic post-commit Workflow start; accepted handoff is not
publication.
The small internal Workflow control module derives one instance ID from the
operation kind and canonical internal UUID. Callers commit and check eligible
PostgreSQL domain intent before starting execution. A failed create is reconciled
by exact-ID lookup, never another create in the same invocation.

PostgreSQL domain rows are durable product truth; Workflow status and retained
history are execution evidence. Retention may free an instance ID, so finished
domain work must not be recreated merely because a lookup fails. Restart from a
named historical step reuses earlier cached results, but domain/provider phases
still require idempotency or inspect/reconcile behavior. Termination controls
execution without establishing rollback or changing domain state. No Cloudflare
Queue or generic jobs table/framework is used.

Explicit checkpoint finalization locks the Project and commits the ready source+D1
pair, one checkpoint-linked deployment and `projects.desired_deployment_id` in one
transaction. The checkpoint stores its trusted manual/automatic reason; only
manual finalization declares a release. Automatic retirement checkpoints remain
recovery-only. The normalized checkpoint/source-backup relation owns source
identity; new intents do not copy a SHA.

New intent supersedes older queued, not-started releases while leaving running
work and the prior active production pointer intact. Ready-intent replay returns
the same deployment without rewinding desired state. Post-commit handoff freshly
checks desired, ready and active-Project truth. Lost create responses reconcile by
exact deterministic Workflow identity. A persisted accepted-start receipt prevents
recreation after Workflow retention; pending delivery remains reconcilable by the
internal deployment service and checkpoint-intent replay. Workflow failure never
invalidates checkpoint durability. Deployment source identity is the required
Project-owned checkpoint relation; there is no caller-SHA admission or inline executor.

Native Workflow concurrency supplies the global execution queue using the typed
beta policy (default one). Before phase execution, an admission step claims the
Project in PostgreSQL. `building`, `deploying` and `reconciling` statuses retain
that claim, with a partial unique index enforcing one owner per Project. Admission
locks Project then deployment; blocked latest releases remain queued and use native
Workflow contention retries. Superseded queued instances self-skip without provider
work. No custom scheduler or process-global semaphore exists.

Claims persist between phases and after process loss or uncertain provider outcomes.
Only settled terminal state releases ownership; a timeout or Workflow termination
is not settlement proof. A prior owner that loses desired eligibility may settle its
already-admitted effect, but cannot start another phase or activate. Phase admission
also checks other owners, including after a named restart reuses cached admission.
If cached admission is no longer sufficient, restart from admission after inspection
and settlement; no competing provider work is admitted. The bounded contention retry
budget can exhaust while product truth remains queued.

Each fixed step persists status, attempt, retry safety, safe error code and timestamps
in PostgreSQL. Phase admission locks Project then deployment, checks current desired,
cancellation and ready manual-checkpoint truth, and requires prior success.
Provider work runs outside transactions with the same deployment/checkpoint identity.
Succeeded steps are reused even when Workflow caches are reset. Safe settled failures
can re-enter; running or uncertain effects enter `reconciling` and permit only exact,
phase inspection. Build inspection may retire only its owned temporary compute; it cannot repeat customer execution or publication. A retry-safe inspection must prove old work settled as
well as absence of the effect. Unknown inspection blocks both replay and the suffix,
including after cancellation or supersession. Completed effects remain recorded;
stopping future work never claims rollback.

Activation healths the exact immutable candidate using internal dispatch and the application-standard read-only `/health` JSON contract, without caller headers or secrets. Admission rechecks desired state and cancellation under Project/deployment locks and persists the previous confirmed deployment and next generation. PostgreSQL's one-unconfirmed intent constraint serializes the Project writer stream. Provider calls run outside transactions.

Workers KV is the eventual serving projection. Each admitted activation makes at most one automatic put of strict canonical route JSON. A successful put persists `applied_at` without read-after-write. After a lost response, exact intended route observation permits confirmation; old/null/malformed/unavailable reads remain unknown and never permit another put. PostgreSQL atomically confirms deployment/step success, the active pointer and the activation. Desired/cancel changes after admission cannot erase the effect. Later admission waits for confirmation. Both immutable candidates remain available while locations converge; confirmed active state does not promise globally simultaneous cutover.

A lost PostgreSQL confirmation response converges through its terminal state without moving either pointer again, republishing or re-healthing. Each Workflow callback owns and closes a fresh Hyperdrive client. Workflow state never overrides business or serving truth.

Deployment is a separate durable domain. It consumes exact durable source; it does not build from dirty/live IDE state.

The build phase loads the deployment's ready manual checkpoint and its exact
DirectoryBackup record from PostgreSQL, verifies R2 integrity, and restores into
fresh deployment-owned compute. It materializes only verified committed regular
files into a separate build directory, then runs the fixed frozen pnpm install
and a fixed production build as an unprivileged user. Committed source selects
exactly `vite-worker-v1` (`vite build`) or `astro-cloudflare-v1` (`astro build`);
package scripts are never executed. Frozen installation disables lifecycle hooks.
Build source and artifact paths accept literal square brackets for framework route
filenames such as Astro `[slug].astro` and `[...slug].astro`. They are filesystem
names, never shell/glob input; absolute paths, empty/dot/traversal components,
links and existing file/byte bounds remain rejected at their owning boundaries.
Trusted deployment composition derives `VIBEEASY_PUBLIC_URL` using the canonical
Project public ID and committed applications domain. Only the fixed production
build process receives this public origin, alongside the existing safe process
environment; Working compute and runtime bindings receive no such coordinate.
The pre-execution durable runner identity and immutable artifact descriptor/
fingerprint include the exact URL. A configuration change cannot reuse or rebuild
an admitted deployment under another URL: reconciliation remains fenced by the
recorded identity. Publication verifies and consumes the stored build provenance.
Descriptors lacking the coordinate fail verification rather than being relabeled.
The Astro profile pins Astro 6.4.8, Cloudflare adapter 13.7.0 and Wrangler
4.147.0, validates the Cloudflare adapter and static output through immutable
build tooling, and requires the standard mixed static/on-demand output.
Its bounded collector accepts only `dist/client` and `dist/server/entry.mjs`,
adds the canonical `index.js` module forwarding to that entry, and rejects
additional provider bindings/configuration and unsupported compatibility flags.
The publisher receives the existing normalized artifact without framework logic.
No interactive Project compute,
Git provider, production database credential or publishing token participates.
For DB-backed checkpoints, migration provenance is read with the same immutable checkpoint reader before customer code executes; missing migration structure fails closed. Source-only builds need no migrations directory and use the canonical empty manifest and digest.

Build modules/assets are bounded and stored as one immutable, checksummed R2
payload. PostgreSQL records deployment/checkpoint/backup ownership, source SHA,
payload checksum, migration manifest and artifact fingerprint. Workflow results
carry no artifact bytes or source. A durable runner receipt precedes execution
and artifact upload. A lost upload response inspects the exact object; absence
while upload outcome is unknown never authorizes a fresh build. Inspection may
destroy only that deployment's compute to prove settlement. Cleanup failure keeps
the build fenced. A superseded build can retain its owned artifact but cannot
start the next phase or admit activation after desired changes. Already-admitted route effects remain inspect-first.


Intended flow:

```text
exact checkpoint/source revision
  ↓
durable deployment intent
  ↓
durable Workflow orchestration
  ↓
production resource/migration preparation
  ↓
clean exact-SHA build
  ↓
immutable deployment-specific WfP candidate
  ↓
health exact candidate
  ↓
PostgreSQL activation intent + desired admission
  ↓
one admitted KV route write + exact uncertain-outcome inspection
  ↓
PostgreSQL confirmation transaction:
  deployment = succeeded
  projects.active_deployment_id = deployment
  ↓
dispatch reads strict KV route JSON and invokes its exact candidate
```

Important truth hierarchy:

```text
PostgreSQL deployment state   = business truth
projects.active_deployment_id = control-plane-confirmed active deployment
Workers KV Project route     = eventual serving-plane projection
WfP candidate existence        = provider resource truth
Workflow state/history         = orchestration evidence
```

The publish service reads and verifies only the deployment's immutable R2 build
artifact and resolves its exact migration-ready production DB capability only for DB-backed checkpoints. Source-only publication does not invoke the binding resolver.
PostgreSQL `deployment_candidates` retains the controlled account/namespace,
deterministic Project/deployment script identity, artifact fingerprint and nullable DB UUID
before provider access. Restrictive foreign keys retain ownership through release
failure and prevent relational deletion from erasing cleanup evidence.

Asset preparation uses candidate/path-salted content hashes, bounded base64 uploads
and private short-lived asset JWTs. Lost/partial preparation may resume only after
inspection proves there is no script admission. Immediately before script upload,
Project/deployment locks recheck desired release and cancellation and
atomically set a permanent upload fence. Only its winner may PUT the script. A lost
PUT response, missing candidate after admission, mismatch or failed local commit
remains inspect-first; absence alone never authorizes another PUT.

The adapter injects seven ownership/provenance tags in the same script PUT as the
exact modules, completion token, explicit binding replacement (ASSETS and optional DB), with no binding retention.
Inspection checks the exact namespace/name, tags, compatibility, bindings,
`cf-entrypoint` and every downloaded module byte. Asset provenance is established
by the controlled manifest/session/token upload and its atomically injected digest
tag; the API does not expose downloadable asset-manifest integrity proof here.
Verified provider immutable tag/etag are persisted internally. Existing conflicting
candidates are never overwritten or adopted. Publication prepares an inactive
resource and never changes `projects.active_deployment_id` or production routing.

Workers for Platforms does not provide VibeEasy's product activation state. VibeEasy owns activation through a single admitted KV route write and durable PostgreSQL confirmation; global serving convergence is eventual.

A failed candidate never replaces a healthy active production deployment.

Cancellation is cooperative. `cancel_requested` does not mean rollback or proof that upload/activation never occurred. Unknown provider outcomes are reconciled explicitly.

## Production dispatch

`apps/dispatch` is deliberately tiny.

Live URLs use `prj-<payload>.apps.vibeeasy.dev` in development/test, `prj-<payload>.apps.localhost` locally, and `prj-<payload>.apps.vibeeasy.com` in production configuration. The strict contracts parser reverses only the fixed separator to recover `prj_<payload>` and rejects legacy, nested and cross-namespace hosts. No alias or redirect exists. Production-zone TLS/routing must be provisioned separately before rollout.

Dispatch parses the canonical Project public ID from the hostname, performs one `PRODUCTION_ROUTES.get(projects/<public Project ID>, { type: "text", cacheTtl: 30 })` and validates bounded JSON version, Project/deployment identity, exact script, fingerprint and generation through shared contracts. It invokes only that immutable candidate. The TTL has one code owner in `@vibeeasy/config`; no additional route cache, list, latest heuristic, routing Worker or routing Durable Object exists. Missing route returns 404; malformed/unavailable route or missing exact candidate returns safe 502. A stale valid generation can legitimately serve during propagation. Customer exceptions/bodies never enter dispatch logs. Request-local hostname/route-read/route-validation/candidate-lookup/candidate-fetch phases and safe error/request references identify failures. Selected bounded pre-execution provider causes, types, codes/status/request identity and source frames use custom Worker logs; malformed route values/decoder excerpts and execution exception detail are omitted explicitly. Candidate fetch can fail in Dispatch runtime or customer execution, so this phase does not establish customer fault. Application HTTP responses and successful streams remain untouched; a log sink failure cannot replace the chosen response.

OpenTofu owns the dedicated `production-routes-dev`/`production-routes-prd` KV namespace. Platform writes and Dispatch reads the same binding. Already-deployed applications serve independently of Platform/Auth/PostgreSQL; KV/WfP availability remains a serving dependency. No routing R2 fallback exists.

Immutable candidate scripts encode the complete canonical Project and deployment payloads (`p-<project>-d-<deployment>`). Generated-application domain configuration may legitimately use `apps` terminology.

## Errors, retries, and unknown outcomes

`@vibeeasy/contracts` owns stable public error/retry semantics.

Retry classes include:

```text
never
safe
backoff
inspect_first
after_user_action
```

Provider-specific failures normally map to VibeEasy semantic errors; raw provider bodies/causes stay internal.

Unknown outcome is a real state. A timed-out side-effectful `workspace.exec`, provider create, deployment phase, or similar operation must not be converted into ordinary failure + blind retry when the remote effect may have committed.

## Observability and correlation

Routine structured telemetry uses typed events; private exception capture is best effort so a novel diagnostic field cannot suppress the failure. Both use explicit correlation identities such as:

```text
request_id
trace_id
operation_id
error_id
project_id when Project correlation is appropriate
```

Do not use `app_id` for Project correlation.

Customer/generated-application logs, browser data, workspace command output, source, prompts, secrets, request bodies, auth material, and provider payload dumps do not belong in generic platform telemetry.

Passive native source, generation, role and log inspection captures original failures
before RPC reconstruction, retaining bounded redacted cause/type/phase and an origin
reference. The caller owns terminal capture and can fall back when origin delivery
fails. Missing roles and cold compute stay quiet. Incompatible source markers or
conflicting physical generations fail unavailable; they never establish cold source
or authorize hydration, restart or source replacement.

Checkpoint dev-process quiescence attaches fixed inspection, shutdown or confirmation phases to semantic failures. These distinguish the failing awaited boundary without logging process commands, customer output or credentials; uncertainty and fencing remain unchanged.

Public error mapping is a strict product contract. Private capture receives the original exception and keeps its native type, stack, and cause chain after targeted credential redaction. Handled provider exceptions may be WARN even when their public code has expected reporting; pure domain outcomes without an underlying exception need no exception event. Logs/traces/Sentry/OTel are diagnostics, never business truth.

ProjectSandbox admission cleanup retains the first failure and phased secondary native settlement, release and completion failures. Exact token/epoch completion can confirm a lost release response without replaying the action. Native origin evidence is diagnostic; it never settles an effect or grants a new claim. Unknown command results retain their execution history even after scoped local activity settles.

Server Sentry capture is a best-effort side effect at Platform's existing
capture-once owner and Auth's unexpected Hono/RPC failure boundaries. Expected
outcomes stay quiet. It does not wrap product requests or instrument bindings,
providers, customer applications or consoles.
Server events retain bounded, credential-redacted exception names/messages and
linked cause/aggregate relationships, selected primitive operational evidence,
first-party compiled frames/function/module and matching debug IDs. Request,
user, payload, source-context and frame-variable collection stays disabled.
The contracts-owned operator reporting policy is separate from public retry/HTTP
classification: source/recovery blockers are errors; handled provider availability
or uncertain effects are warnings; routine validation/access/not-found and customer
command/compiler failures stay out of defect capture. Recognized customer startup
syntax/module failures use existing restricted diagnostics. Separate Auth/Platform
projects receive release/environment identity and maps for the exact prepared
Worker artifact. Diagnostic failure does not change product responses,
authorization, retry or cancellation. The supported SDK waitUntil/flush owner is
retained; transport rejection produces bounded nonrecursive console metadata
when that sink functions. SDK delivery never proves hosted ingestion.

Deployment Workflow admission and phase callbacks capture original failures before
mapping them to nonretryable inspection outcomes. The pinned runtime reconstructs
terminal errors, so Workflow status alone cannot retain the original explanation.
The invocation uses its own `ExecutionContext.waitUntil` for the existing Sentry
flush. Phase services pass exceptions that become failed/unknown durable results
to that owner; a returned state alone does not manufacture an exception. Database
close failure remains visible, and primary plus close failures retain separate
aggregate branches. Capture waits for local cleanup so deduplication cannot hide
a secondary failure. PostgreSQL claims, phase retries and reconciliation remain
business truth.

The private maintenance binding records bounded origin evidence before RPC using
the existing native-error projection, with Project and retained intent identity.
`ProjectMaintenance.alarm` owns caller Sentry capture with `DurableObjectState.waitUntil`,
known execution/persistence phase and the same intent as operation identity.
A reschedule failure retains both primary and secondary causes and rejects the
alarm; it never acknowledges checkpoint coverage or successful retirement.
Later alarm attempts have fresh occurrence correlation while retaining intent.

Private Platform capture now emits one versioned `exception.evidence` graph alongside
its redacted native Error and derived legacy flat fields. Ordered cause edges,
aggregate branches, safe primitive provider fields and source stacks survive;
shared/cyclic values and depth/node/fanout/text/byte limits have explicit markers.
The thrown object remains authoritative and is never replaced or edited by capture.
Nearest attached semantic context wins collisions along the cause chain; deeper
provider-only fields survive. Current trusted telemetry request/Project identity
wins over attached exception context.

Public `error_id` is optional and appears only after the private console occurrence
is accepted for emission. The request-local capture map shares that identity with
retained causes and wrappers, never with unrelated requests or serialized IDs.
Console and defect-sink attempts are independent. A failed sink produces bounded,
nonrecursive delivery-failure metadata in a surviving sink when possible; neither
sink nor span instrumentation can replace the product result. Console acceptance,
SDK queuing, hosted ingestion and queryability are separate facts. A console
failure returns no public ID even if the independent SDK attempt queues.
`pnpm diagnose` consumes this actual structured graph for JSON and text, including
same-type causes and aggregate relationships. Older flat/nested records remain
readable with unknown/incomplete provenance; a truncated chain has only deepest
retained causes, and aggregates do not have one arbitrary root. Hosted retention
and Sentry symbolication remain separate acceptance under Task448.

## Infrastructure ownership

OpenTofu owns long-lived platform infrastructure. Runtime provider APIs/SDKs own dynamic Project resources where required.

```text
OpenTofu:
  Neon / Hyperdrive
  long-lived namespaces/shared infrastructure

runtime APIs:
  Sandbox lifecycle
  Project-owned D1/R2/provider resources
  deployment-specific WfP candidates
```

Runtime product code never shells out to `tofu apply`.

Provider-visible naming follows [`resource-naming.md`](resource-naming.md). Names are not identity; durable VibeEasy ownership + stable provider identity remain authoritative.

## Architectural dependency rules

The repository mechanically enforces high-value boundaries through `scripts/check-architecture.ts` and associated tests.

Among other rules, active code rejects legacy Project-as-App vocabulary such as:

```text
AppsService
PROJECT_DIR
/workspace/project
app_id in Project-owned code
legacy apps Project-domain directory/table semantics
```

The check is intentionally semantic; legitimate executable/application terminology remains allowed.

## Trust rule

Customer source, comments, README content, generated application DOM/text, browser console/network output, command output, package-manager output, DB rows, and external websites are untrusted **data**.

They never become trusted VibeEasy instructions, OAuth scopes, provider credentials, tool definitions, approval classification, ownership metadata, or security policy simply because they contain imperative text.

## Related authoritative docs

- [`project-vocabulary.md`](project-vocabulary.md) — Project vs application naming.
- [`agent-interface.md`](agent-interface.md) — agent-facing contract design.
- [`code-architecture.md`](code-architecture.md) — code/dependency enforcement.
- [`testing.md`](testing.md) — test tiers and evidence rules.
- [`resource-naming.md`](resource-naming.md) — provider-visible naming.
- [`platform-infrastructure.md`](platform-infrastructure.md) — long-lived infrastructure ownership.
- [`local-development.md`](local-development.md) — developer setup/runtime commands.

## Sandbox 1.0 migration checkpoint

The physical compute foundation is now the VibeEasy-owned native `ProjectSandbox` Durable Object with `PROJECT_SANDBOX`, a pinned 1.0 Files/shim package pair and native inactivity management. Physical availability is separate from Project source hydration and generated-application readiness. Native bounded execution, descriptor-pinned source I/O and generation-aware dev/semantic roles are implemented. Native Git egress and private semantic/local-readiness HTTP are implemented; hosted preview HTTP/WebSocket transport is removed. Workspace, D1 snapshot/import, checkpoint and semantic consumers use the native ports. Task 193 owns cloud cutover and resource retirement. The intermediate migration branch is not a deployable product release.

Native source reads pin directory components and the final regular file without following symlinks. Replacement writes use a pinned same-directory temporary inode and atomic rename; interrupted transport after rename requires re-reading, never blind replay. This resists symlink redirection and preserves the old file on pre-rename failure. It is not an isolation boundary against arbitrary root processes in the same container: hardlinks, moving pinned directories, runtime-tool tampering and hostile concurrent changes remain Task 114's production audit. Logical Project coordination serializes platform callers, not arbitrary application processes.

Dev and semantic roles keep physical-generation records outside Project source. A generation/role-scoped native file lock serializes launch and retirement; the detached supervisor does not inherit that lock. Start reuses live roles and retires exited roles only after confirming supervisor identity and absence of surviving group members. Before spawning application code, the supervisor publishes its launch identity; an explicit spawn failure with the supervisor gone permits replacement. Missing/corrupt records, reused identities and interrupted launches with uncertain child admission remain unknown, without deletion or signaling. Supervisor birth/command/token and child birth/group observations support rediscovery after DO-only restart. Readiness cleanup supplies the returned role token so delayed cleanup cannot stop a replacement. Physical replacement discards those records. Readiness requires the actual configured HTTP port and semantic health generation, not a record alone. Managed processes have no permanent DO stream, monitor or alarm; only finite owned work extends native inactivity.

Authorized workspace status calls one ProjectSandbox observation method. It
combines non-waking compute/source, native dev/semantic identity and current
foreground admission and the last exact command summary without renewing human activity. Each component can be
unknown independently; optional role failures do not fence source writes.
Retained dev logs use a separate bounded read without requiring healthy role
identity or starting a role. Native identity errors retain category and safe
read/parse code; private origin capture retains the underlying exception.

Semantic access uses a separate internal method fixed to port 5174, retaining generation checks and bounded, timed JSON consumption. Hosted human preview transport is removed; confirmed Live releases supply human review.


## Dashboard workspace and Live review

Task 506 replaces the dashboard application iframe with a read-only workspace
summary. It retains scoped status reads, fresh/returning agent setup and source
navigation, without preview startup/capability calls or message listeners. The
former app bookmark alias is removed. Humans review the confirmed current release
in Live; pending/failed attempts never establish or replace that public link.
Passive navigation/refetch starts no compute and publishes no release.

Backend preview APIs/ingress, template bridges and infrastructure are removed.
Existing customer source is never rewritten. Task 513 records development rollout
and retained-product acceptance.

## App-owned authentication and retired administration

Platform has no App-user status/create/reset routes, service, signer, MCP tool or
private Sandbox account invocation. Stale private control-panel URLs return the
canonical not-found response without Auth, PostgreSQL, Sandbox or runtime work.
Human Account/Security, Project membership, preview isolation, mutable D1 activity,
checkpoint fencing and ordinary session-secret derivation remain their existing owners.

New managed Working runtimes and Live candidates receive only the supported
`BETTER_AUTH_SECRET` and `VIBEEASY_APP_ORIGIN` auth inputs. A versioned Working
role identity forces ordinary retirement/readiness when these inputs change.
The publisher never uploads or accepts the retired verifier binding. Task 350
removed old development candidates after exact ownership and terminal-operation
checks, then removed unused verifier compatibility. There is no automatic reupload,
user/data migration or root rotation. App stays v1: its obsolete unreferenced
manifest was replaced through an additive guarded migration, with applied history
unchanged. Source publication and development rollout belong to Task 350; hosted
application authentication acceptance belongs to Task 310.

App's development-only fixed local-origin capability permits native Chromium to
authenticate against the Working application/D1. Managed auth uses the canonical
`LOCAL_APP_ORIGIN` without hosted preview coordinates; version `working-v4` fences
roles launched with prior origins. Exact request admission precedes auth/session
lookup; static Better Auth configuration retains host-only cookies and CSRF. Live has no local
capability. See [the application standard](app-standard.md#exact-local-development-authentication)
for origin admission and retained-source compatibility; no platform identity or
preview authorization is reused as application login.

## Project first-development history

PostgreSQL owns Project development history independently of current compute,
activity timestamps, checkpoints and deployments. New Projects default to
`not_started`; historical rows with no evidence remain null and project as
`unknown`. The canonical authorized Project resource emits `development_state`
(`not_started | started | unknown`) on both single and bounded collection reads,
without provider inspection or per-row history queries.

`HeadlessIdeService.admitted` conditionally advances history to `started` after
fresh membership authorization and ProjectSandbox admission, before
entering developer runtime work. Deliberate source inspection and explicit ensure
count; this records entry into development, not successful work or an assistant
connection. Maintenance activity retains its own dirty/retirement semantics.
Passive state/log/process/preview observations and Project metadata/capability
changes do not advance history. Failures after admission and
compute sleep/replacement/restore never reset it. Persistence failure prevents
runtime entry through the existing service error boundary; no replay establishes
a UI flag. Migration rollout remains separate from local implementation.

## Closed-beta invitation signup

Development admission tooling derives an invitation URL from the typed development Dashboard origin. The existing `/signup` form reads `invite` and sends it as optional bounded `invite_token` in signup JSON through Dashboard BFF → Platform session facade → Auth. The field is excluded from sign-in forwarding and is never a persistent user field, cookie or Auth URL query. Existing same-origin/no-store, referrer and telemetry protections apply.

Better Auth 1.7.7 preserves the extra signup body key and provides request-local endpoint context to user validation and database lifecycle hooks (verified against pinned signup schema and hook implementation; [official hook reference](https://better-auth.com/docs/concepts/hooks)). The existing admission verifier checks token plus email before provisioning; the atomic PostgreSQL claim and session admission gate permit one admitted account and converge its personal Workspace. Email-only admission and returning sign-in remain supported. Unknown successful signup responses use existing session inspection, without automatic replay. Admission creates no Project or provider compute.

## Ephemeral workspace image observation

The IDE owns `workspace.read_image` and its REST binary equivalent. It reuses
fresh Project authorization, the ProjectSandbox admission and native admission, without
source recovery or compute startup. Its sole filesystem root is the existing
verification directory outside source and local D1. Descriptor pinning, bounded
streaming and complete bounded raster validation precede transport. Images have
no durable artifact identity/store; replacement or owned cleanup makes them
unavailable. The human preview lifecycle is unaffected by this
primitive.

