# VibeEasy Platform — Agent Engineering Contract

This file is the operating contract for coding agents working in `vibeeasy/platform`.

Its purpose is to prevent architectural drift, duplicate sources of truth, unsafe shortcuts, brittle tests, accidental provider coupling, and stale implementation from being copied forward.

If instructions disagree, use this precedence unless a human explicitly says otherwise:

1. Direct human instruction in the current task.
2. This `AGENTS.md`.
3. Active architecture documents under `docs/`.
4. Existing code patterns that are consistent with the above.
5. Your own preference.

Do not create a second architectural pattern because it feels shorter locally. If a requested change conflicts with a hard invariant below, surface the conflict instead of silently bypassing it.

## Approved redesign scope

[514](tasks/514-backend-simplification-plan.md) is the approved future backend design; [tasks/README.md](tasks/README.md) controls admission and existing human holds. Apply its scoped supersessions when implementing the owning task: completely remove Project archival/reopen (515/516), prove native ownership before replacing admission (526/494–496), retire the custom PostgreSQL client (519–522), and use the coordinated source/runtime/shared-mechanics plan. 515/516 have removed archival locally: existing formerly archived Projects retain data and become ordinary Projects through migration 0031, with no automatic runtime/provider work or release replay; proper deletion is a separate future feature. 489 owns the coherent rollout. Do not add compatibility modes or a replacement archive state. Source ZIP archives and applied migration history remain distinct. Each implementation updates the exact hard rule/current doc it supersedes; the planning commit does not certify a rollout or suspend unrelated invariants.

---

# 1. Canonical vocabulary — mandatory

Read [`docs/project-vocabulary.md`](docs/project-vocabulary.md) before changing Project-owned behavior.

```text
Project = the VibeEasy-owned resource a human creates in the dashboard and humans/agents select, edit, test, deploy, and manage.
Application / app = executable/generated software produced or run by a Project.
```

Use **Project** for identity, ownership, lifecycle, authorization, persistence, coordination, source ownership, local verification ownership, development state, deployments, and provider resources owned by VibeEasy.

Use **application/app** only when it genuinely means executable/generated software or an upstream/framework term.

Canonical Project vocabulary:

```text
projects PostgreSQL table
project_id
ProjectId / ProjectInternalId
ProjectsService
ProjectCoordinator
PROJECT_COORDINATOR Durable Object binding
projects.* public tools
/projects REST project resources
projects.active_deployment_id
per-Project local verification/runtime ownership
Project-owned D1/R2/deployment/provider state
```

Canonical Project development source root:

```text
/workspace/project
```

Canonical runtime constant:

```ts
PROJECT_DIR
```

Public Project IDs use:

```text
prj_<canonical Crockford UUIDv7 payload>
```

Project source backup object names follow `docs/resource-naming.md`; PostgreSQL artifact metadata establishes ownership.

Do **not** reintroduce:

```text
AppsService
ProjectCoordinator
PROJECT_DIR
/workspace/project
app_id for Project identity
apps table for Project persistence
apps.* as Project tools
/apps as Project REST resources
apps.active_deployment_id
per-app / app-scoped when the scope is actually a VibeEasy Project
```

Legitimate application terminology remains valid:

```text
apps/                         # monorepo deployable applications
apps/auth
apps/platform
apps/dispatch
GitHub App
Hono app / React app / Vite app
generated application
preview application
production application
customer application code
application process/runtime/response
Workers for Platforms User Worker as deployed application code
```

Never perform a blind repository-wide `app → project` replacement. Apply the semantic distinction.

---

# 2. Product model

VibeEasy is an **agent-first remote application development platform**.

Humans own Projects, approvals, billing, domains, integrations, and oversight. Agents perform development and operational work on their behalf.

VibeEasy does not provide or pay for LLM inference. Users bring their own model/agent/provider. VibeEasy provides the remote development environment, application runtime, deployment path, and managed platform capabilities.

The normal product journey is:

```text
Human intent
  ↓
Agent / LLM
  ├── MCP
  └── REST
       ↓
VibeEasy Platform
  ├── Project source
  ├── Project development workspace
  ├── local generated application
  ├── durable checkpoint
  ├── deployment
  └── production application
```

An agent should be able to:

```text
discover/select an existing Project
inspect source
edit files
run commands
install dependencies
run tests
observe processes/logs
verify the generated application locally
checkpoint durable source
deploy an exact tested revision
verify production
recover from failures
```

without exposing implementation details such as GitHub App credentials, dispatch namespaces, provider resource IDs, Hyperdrive internals, D1 IDs, or deployment plumbing.

Agent-first does not mean agent-only. Keep the repository understandable and maintainable by a human engineer.

---

# 3. Current deployable/runtime architecture

VibeEasy is a modular TypeScript monolith/control plane primarily deployed on Cloudflare.

```text
agent / control panel
        │
        ├── OAuth 2.0 / human session
        ▼
apps/auth
Better Auth identity + OAuth authorization server
        │
        ▼
apps/platform
REST + MCP resource server
        │
        ├── PostgreSQL via Hyperdrive
        ├── DirectoryBackup/R2 → immutable Project source backups
        ├── headless IDE → Cloudflare Sandbox
        └── deployment domain → Workflows / provider adapters

production request
        ↓
apps/dispatch
        ↓
Workers for Platforms dispatch namespace
        ↓
Project production application/User Worker
```

Deployable applications currently include:

- `apps/auth` — Better Auth identity/session/OAuth authorization server.
- `apps/platform` — REST/MCP resource server, Projects, IDE, R2 source durability, Sandbox adapters, deployment application services.
- `apps/dispatch` — production hostname → Workers-for-Platforms User Worker routing.

Do not reintroduce a Sandbox Bridge HTTP service. `apps/platform` calls the Sandbox SDK only behind the headless-IDE runtime boundary.

Do not split the platform into microservices without a concrete security/availability/scaling/runtime requirement. Code-domain separation does not imply service separation.

Customer production applications must continue serving traffic when the VibeEasy control plane is unavailable.

---

# 4. One authoritative application-service path

REST is the authoritative public API surface. MCP is the primary machine interface for coding agents.

REST, MCP, control-panel actions, and Workflow steps must reuse the same domain/application semantics.

Do not implement business behavior independently in:

```text
Hono route
MCP tool
control-panel component
Workflow callback
provider adapter
```

Preferred flow:

```text
transport/UI adapter
  ↓
application service/domain
  ↓
durable state + narrow provider/runtime port
  ↓
provider implementation
```

Adapters validate transport framing, call application services, and map safe results. Business services own authorization and semantics.

---

# 5. PostgreSQL is VibeEasy durable business truth

Neon PostgreSQL is the authoritative database for VibeEasy control-plane state.

Keep related platform entities together, including:

```text
auth/admission state
personal workspaces and membership
projects
source backup metadata
deployments
provider ownership records
idempotency/durable operation intent
future billing/usage/domain/capability metadata
```

D1 is primarily a generated/customer-application database primitive, not a second control-plane database.

Cloudflare Workflows, Durable Objects, Sandboxes, Workers for Platforms, D1, R2, KV, and Queues may own native provider/runtime state. PostgreSQL stores VibeEasy's durable business representation and reconciliation identity where required.

Use real database constraints for real invariants: foreign keys, unique indexes, not-null, checks.

Do not keep a DB transaction open across provider/network calls.

Preferred provider-backed mutation pattern:

```text
transaction: persist/claim durable intent
commit
provider call
transaction: persist provider result / advance state
```

Unknown provider outcomes must be inspected/reconciled, not blindly repeated.

---

# 6. DirectoryBackup/R2 is durable Project source truth

PostgreSQL owns Project/checkpoint metadata and the current source + D1 pair. Cloudflare DirectoryBackup stores immutable source archives in private R2 with durable integrity records and lost-response receipts. Cold hydration restores the exact current backup, or the selected immutable bundled template only when no checkpoint history exists. Missing/corrupt checkpoint state fails closed.

Local Git remains inside `/workspace/project` on `vibeeasy/dev` for source revision identity and agent history/diff/status. It has no required remote. Project creation, checkpointing and recovery must have no GitHub provider/configuration/dependency, importer or fallback. The platform repository's own Git checkout and release SHA remain separate.

Checkpoint capture holds the Project mutation lease, quiesces controlled writers and verifies exact clean local Git state before and after backup. PostgreSQL atomically advances only a verified source + D1 pair. Provider names alone do not prove ownership; durable Project artifact records do.

# 7. Development workspace: logical Project state, disposable compute

The public product abstraction is the Project's development **workspace**, not Cloudflare Sandbox.

The mutable checkout lives at:

```text
/workspace/project
```

and active runtime code uses `PROJECT_DIR`.

Conceptual recovery path:

```text
Project metadata
  ↓
current source checkpoint or selected immutable template
  ↓
create/wake physical Sandbox runtime
  ↓
restore verified DirectoryBackup or materialize exact template into /workspace/project
  ↓
install dependencies if required
  ↓
start generated application dev server if required
```

Physical Sandbox compute is disposable. Uncheckpointed changes are intentionally ephemeral. `workspace.checkpoint` is the durable development boundary and persists exact local Git source through DirectoryBackup/R2.

Operations requiring source must recover a cold/recreated runtime transparently when source continuity is verified. Missing legacy evidence or possible loss of newer uncovered work requires inspection before hydration or checkpoint promotion. Do not force callers to manually call `ensure` before normal read/write/edit/exec/checkpoint operations unless the public contract explicitly requires it.

Observation-only operations should not wake compute when they can truthfully inspect state without doing so.

## Standard generated-application dev process

```text
cwd  = /workspace/project
argv = pnpm dev --host 0.0.0.0 --port 5173
port = 5173
```

The generated application's framework owns HMR. VibeEasy edits source, runs commands, manages process lifecycle and observes runtime state. Agents may use finite local Playwright/Chromium scripts through workspace.exec and inspect images through workspace.read_image. Humans review confirmed Live releases; no hosted development preview or navigation capability exists.

Readiness means the actual configured port/application is ready—not merely that process creation returned.

## ProjectCoordinator

Project workspace mutation/hydration serialization is Project-scoped and uses `ProjectCoordinator` / `PROJECT_COORDINATOR`.

Do not use comments or caller discipline as the concurrency model. Operations that need one coherent source/runtime mutation sequence must hold the authoritative Project coordination lease across that sequence.

A lease timeout/overrun does not stop already-running compute. Revoke old admission and retain pending effects. Lease recovery must preserve extant source/local D1: only authoritative settlement plus an exact non-destructive native barrier may admit a successor. Native execution without a proven source-preserving barrier stays fenced for operator inspection; expiry, empty effect maps and process-group exit never authorize automatic destruction or restore-over-existing. Explicit operator destruction and verified idle retirement remain separate attributed authorities.

---

# 8. Source editing

`workspace.write` is whole-file desired-state replacement. `workspace.edit` is exact optimistic text replacement.

Focused edits must remain deterministic:

```text
expected old text present uniquely → replace
missing expected text              → conflict / inspect source
ambiguous expected text            → conflict / inspect source
no fuzzy repair / guessing
```

The read-match-write sequence executes under one Project coordination lease.

Never make line numbers authoritative mutation identity. Never introduce fuzzy matching, regex repair, hidden normalization, indentation guessing, or provider/model-specific patch heuristics into the canonical primitive.

All source paths remain confined to `/workspace/project` according to the filesystem policy. Task 114 owns the final production-readiness audit of symlink/atomicity/unknown-write/provider-filesystem behavior.

---

# 9. Production deployment is exact and separate from the IDE

Deployment is an independent durable business domain. It consumes a durable exact source revision, not live IDE state or dirty/uncheckpointed files.

Conceptual handoff:

```text
Headless IDE
  ↓ workspace.checkpoint
exact durable development source
  ↓ production source transition
exact production SHA
  ↓
Deployment
```

Deployment must not depend on live workspace files, preview/HMR state, dev-server process state, dirty edits, or IDE implementation internals.

Current intended production flow:

```text
exact checkpoint/source SHA
  ↓
durable deployment intent
  ↓
durable Workflow orchestration
  ↓
production D1/migrations as required
  ↓
clean exact-SHA build
  ↓
immutable deployment-specific WfP candidate
  ↓
health exact candidate
  ↓
PostgreSQL activation intent + desired/cancellation admission fence
  ↓
one admitted Workers KV route write + read-only uncertain-outcome inspection
  ↓
atomic PostgreSQL confirmation:
  deployment succeeded
  projects.active_deployment_id = deployment
  ↓
dynamic dispatch reads canonical KV route JSON and invokes the exact candidate
```

PostgreSQL is deployment/business truth. `projects.active_deployment_id` is the control-plane-confirmed active deployment. Workers KV is the eventually-consistent serving-plane route projection; WfP candidates are immutable execution resources. Workflow history is orchestration evidence, not product truth.

Activation persists durable intent under the Project lock and rechecks desired/cancel eligibility. The one-unconfirmed activation constraint admits one writer per Project. Each admitted activation performs at most one automatic KV put outside the transaction. An accepted put establishes applied truth without read-after-write. A lost response reconciles by exact route reads only: old/null/malformed/unavailable reads remain unknown and never authorize another put. PostgreSQL atomically confirms success and the active pointer. Later admission waits for prior confirmation. Retain both candidates during eventual propagation; activation is not a globally atomic serving cutover.
A failed new deployment must leave the previous active production deployment serving traffic.

Cancellation is cooperative and never means rollback or proof that external side effects never occurred.

If deployment uses Sandbox as build compute, use a clean deployment-scoped runtime checking out the exact SHA; never reuse the mutable interactive Project workspace as production build context.

---

# 10. Dispatch remains tiny

`apps/dispatch` routes production traffic to generated production applications/User Workers.

It may know only the minimal routing contract:

```text
canonical Project public ID
canonical production script naming
generated-application domain
dispatch namespace
production-routing KV binding and canonical serialized route contract
```

It must not acquire PostgreSQL/Hyperdrive, GitHub, Better Auth, Sandbox, billing, Project lifecycle, or workspace business logic.

Production host parsing, immutable candidate naming and strict route validation use canonical helpers from `@vibeeasy/contracts`. Dispatch performs one KV text `get()` per request with the code-owned 30-second cache TTL from `@vibeeasy/config`, without another route cache, Platform/Auth call, PostgreSQL/Hyperdrive, list or routing Durable Object. Missing route returns 404; malformed/unavailable route or missing exact candidate fails closed without a latest fallback. A stale valid generation is legitimate during propagation. OpenTofu owns the dedicated production-routing KV namespace; Platform and Dispatch bind the same namespace as `PRODUCTION_ROUTES`. No routing R2 fallback or CAS exists.

---

# 11. Runtime capabilities are a separate application-facing boundary

A future `@vibeeasy/sdk` is for generated/customer applications to consume provider-independent runtime capabilities such as email, payments, storage, jobs/events, or future managed services.

It is **not** the control-plane client for Projects/workspaces/deployments.

Do not make runtime capabilities depend on:

```text
Sandbox workspace hydration
internal source backup management
checkpointing
preview control
deployment orchestration
control-plane Hyperdrive internals
dispatch namespace plumbing
```

Application/runtime identity may legitimately use application terminology when it identifies the executable deployed application rather than the Project control-plane resource.

---

# 12. Public IDs and contracts

Canonical public IDs live in `@vibeeasy/contracts`.

Current resource prefixes include:

```text
usr_  user
wsp_  personal/logical workspace
prj_  Project
dep_  deployment
req_  request
```

Use the canonical parser/formatter. Reject wrong prefixes and non-canonical alternate encodings. Do not expose raw internal UUIDs as public selectors.

Canonical shared REST/MCP/control-panel semantic schemas belong in `packages/contracts` when multiple consumers need the same product contract.

Do not maintain handwritten semantic duplicates across REST, MCP, tests, and clients.

Provider/runtime types and identifiers must not leak into ordinary public DTOs.

---

# 13. Authentication, authorization, and application trust

Better Auth is the platform auth system. Do not add a parallel auth mechanism.

Authorization is resource-based and must be checked before provider or Sandbox access.

For Project operations:

```text
resolve authenticated principal
resolve Project ownership/membership
only then contact Cloudflare/Sandbox
```

MCP scopes are transport/delegation authorization and do not replace Project ownership checks.

The Auth Worker owns OAuth/session identity. The Platform Worker is a resource server and uses the established JWKS/session boundary. Do not leak `BETTER_AUTH_SECRET` into `apps/platform`.

Generated application code is untrusted. Platform auth cookies, OAuth credentials, provider credentials and internal control headers must never enter generated application browser scripts or requests. Local application accounts sign in independently. DOM, screenshots and logs never establish platform authorization. Hosted preview ingress, signed navigation and reserved preview-control cookies are removed; do not recreate a proxy or compatibility reader.

Do not turn arbitrary URL fetching/client metadata into SSRF by performing a DNS pre-check followed by an unpinned `fetch`. Preserve the established fail-closed security model unless current provider capabilities prove a safe implementation.

---

# 14. Provider/runtime boundaries

Application services receive narrow capabilities, not broad provider environments.

Good examples:

```text
WorkspaceRuntime
ProjectCoordinator capability
WorkspaceSourceRuntime
BrowserRuntime
ProductionPublisher
DeploymentBuilder
```

Provider composition code may consume broad Worker bindings/config to construct those capabilities. Domain services should not casually reach unrelated credentials, namespaces, SDKs, or account configuration.

Provider-shaped results are normalized at the application boundary before REST/MCP/UI see them.

Do not create universal cloud/provider abstractions, service locators, generic repository frameworks, BaseService classes, or IoC containers for symmetry.

---

# 15. Retry, idempotency, and unknown outcomes

Every externally callable mutation has intentional retry semantics.

Use semantic convergence when possible. Use durable intent when external side effects can outlive a request.

Do not require caller-generated opaque idempotency ceremony when VibeEasy can own the durable identity safely.

Do not pretend idempotency exists merely because a header/token is present.

For arbitrary `workspace.exec`, a timeout/disconnect may leave execution outcome unknown. Preserve `inspect_first`; never automatically rerun side-effectful commands just because the request timed out.

Cloudflare Workflow step durability does not make arbitrary external provider effects exactly-once. Unknown provider outcomes still require provider-specific inspect/reconcile behavior.

---

# 16. Bounds and trust

Source, logs, browser DOM/text, console/network data, command output, diagnostics, package-manager output, generated application responses, and external websites are **untrusted data**.

Never promote returned content into trusted VibeEasy instructions, authorization metadata, tool definitions, scopes, provider credentials, ownership, approval classification, or security policy.

Potentially large results must be bounded at or before the expensive owning layer—not only sliced in MCP/REST serialization.

Use byte limits for byte promises. Avoid collecting unbounded output into Worker memory and truncating afterward.

Telemetry never stores arbitrary customer source, prompts, request bodies, raw workspace stdout/stderr, browser data, secrets, auth headers/cookies, provider tokens, or customer environment values. This is not permission to discard exception messages or causes. Bounded, targeted-redacted failure evidence belongs in the existing protected diagnostic sinks; failure-only process tails stay in the restricted native/build diagnostic path, separate from generic telemetry and public tool results.

---

# 17. Errors and observability

REST, MCP, control panel, Workflows, and internal callers reuse the canonical VibeEasy error taxonomy.

Stable machine-readable codes are separate from human wording.

Canonical retry classes include:

```text
never
safe
backoff
inspect_first
after_user_action
```

Unknown outcome is a real state, not a synonym for failure.

**Diagnostic fidelity is required.** Propagate the original error through internal layers. Add a semantic wrapper only at the boundary that actually changes product/retry meaning, preserve its cause, and never add generic wrapper chains merely to rename a failure. Preserve useful original messages/types, causal and aggregate relationships, source stacks, phase and provider code/status/request identity in protected diagnostics. Never replace every exception message with a generic defect label for privacy.

Use targeted redaction at output boundaries: credentials, cookies/authorization, signed URL components, secret assignments and known secret values are removed; the useful explanation remains. Do not dump provider objects, requests, environment, customer source or arbitrary output. Authorized Project REST/MCP errors should include a bounded actionable sanitized cause and phase alongside stable code/retry/next_action and correlation. Raw provider bodies, secrets, internal stack traces, SQL/data and credentials never enter public errors.

Use the canonical structured telemetry/event contracts. Capture once at the accountable boundary, preserving originating evidence before lossy native/RPC handoff when necessary and correlating the terminal summary. Do not assume custom Error prototypes or source stacks survive RPC. Avoid catch-log-rethrow duplication, swallowed observation failures and success-shaped empty fallbacks. Secondary cleanup/logging failure must not replace the primary error; one diagnostic sink failure must not silently prevent other configured capture.

Expected public/domain classification and operator reporting are separate decisions. Routine validation/access denial/not-found outcomes need no Sentry defect, but infrastructure failures and source/recovery blockers requiring operator intervention must remain observable. Diagnostic changes need positive assertions that the real cause survives as well as negative secret tests. SDK enqueue, console emission and actual searchable ingestion are different evidence.

PostgreSQL/provider state remains business truth. Logs, tracing, Sentry, and exporters are diagnostics only.

---

# 18. Infrastructure ownership

OpenTofu owns long-lived platform infrastructure such as Neon, Hyperdrive, long-lived namespaces, and other explicitly declared shared resources.

Worker application code deploys through Wrangler/CI.

Dynamic Project-owned resources are created/reconciled through provider APIs/SDKs at runtime where the product requires them.

Runtime product code must never shell out to `tofu apply`.

Never commit OpenTofu state, plans, credentials, or secret `.tfvars`.

Provider-visible names follow [`docs/resource-naming.md`](docs/resource-naming.md). Names are not ownership proof; stable provider identity + durable VibeEasy ownership records are authoritative.

---

# 19. Repository ownership and dependency direction

High-level structure:

```text
apps/
├── auth/          # identity/session/OAuth authorization server
├── platform/      # modular control plane/resource server
└── dispatch/      # production application router

packages/
├── db/            # PostgreSQL schema/migrations/client
└── contracts/     # truly shared cross-runtime public contracts/primitives

templates/
├── app/           # default application starter
├── basic/         # lightweight application starter
├── website/       # public website starter
└── game/          # browser game starter

infra/             # long-lived OpenTofu infrastructure
docs/              # active architecture/operational docs
discussions/       # preserved non-authoritative design discussions
tasks/             # unfinished execution queue
```

Within `apps/platform`, organize by product/domain ownership, including:

```text
projects/
ide/
deployments/
auth/platform boundary helpers
sandbox/ provider adapter
source durability/provider adapters
future capabilities/
```

Do not create top-level generic `controllers/`, `services/`, `repositories/`, `models/`, or `utils/` dumping grounds.

`packages/contracts` stays small and cross-runtime. `packages/db` owns database infrastructure/schema, not every business query.

The architecture checker is part of the contract. Do not weaken it merely to make a shortcut compile.

---

## Mandatory debugging execution policy

Read [docs/debugging.md](docs/debugging.md) when investigating failures. **Full gates are final acceptance, not the default experiment after each edit.** Preserve first-failure evidence, actual serving revision and first failing boundary; state a falsifiable hypothesis and choose the smallest meaningful test. Make one coherent correction, run focused/affected regression, then the required fresh full/hosted acceptance for a credible final candidate. A failed broad gate returns to focused diagnosis.

Before costly tests, deploys, image builds or resets, record the question, new evidence, why a cheaper experiment cannot answer it, target and cleanup. After two expensive repeats without new evidence or three speculative unsuccessful corrections, stop that method and reassess, without waiving acceptance or cleanup. Do not lower coverage, change timeouts as a first fix, bypass trust or replay unknown side effects. Task command lists are completion obligations, not an every-patch loop.

**Debug-residue cleanup is mandatory before completion:** follow [docs/debugging.md](docs/debugging.md) to remove temporary logs/probes, test bypasses, scratch files, traces and debug configuration; settle only owned resources, preserve redacted failure evidence, inspect tracked/untracked changes, then rerun focused tests on the clean candidate. Report intentionally retained and unresolved residues explicitly. Never use destructive blanket cleanup.

# 20. Testing philosophy

Tests maximize confidence in real behavior, not mock count.

Use the lowest-cost highest-fidelity boundary that proves the invariant:

```text
unit/domain test
local PostgreSQL integration
Cloudflare workerd/runtime test
focused real-provider contract test
real-cloud acceptance
```

Database-backed business behavior uses real PostgreSQL/Testcontainers where the DB semantics are material. Do not fake PostgreSQL/Drizzle merely to keep a test “unit-like.”

Mock/fake only narrow boundaries VibeEasy owns when the external dependency is impractical or unsafe. Keep focused real-provider/cloud proof for assumptions that mocks cannot establish.

Ordinary `corepack pnpm check` must remain deterministic with respect to external SaaS/provider availability. Real provider/cloud suites are explicit and must fail preflight rather than silently passing when credentials are absent.

Do not use arbitrary sleeps when a real condition/readiness signal can be observed.

Do not weaken a meaningful test just to get green.

## Real-cloud product acceptance

The final product path should prove at least:

```text
human dashboard creation → agent discovery/selection
selected immutable template/source backup exists
ensure real Project Sandbox workspace
hydrate /workspace/project from internal source
start generated application
verify local rendering/interaction through finite exec and image reading
edit Project source
observe HMR/application result
checkpoint
verify durable source
physically destroy Sandbox
recover Project workspace
verify checkpointed source restored
verify uncheckpointed edit does not survive destruction
```

Production acceptance additionally proves exact-source build, candidate publication, health, atomic active-deployment cutover, dispatch routing, and preservation of the prior active deployment on failure.

---

# 21. Current approved stack

Use these choices unless a human explicitly changes them:

| Concern | Choice |
|---|---|
| Runtime language | TypeScript |
| Package manager | pnpm via Corepack; Node.js 24 LTS |
| HTTP | Hono |
| Agent protocol | Official MCP TypeScript SDK |
| Authentication/OAuth | Better Auth |
| Validation | Zod where runtime validation is required |
| Platform database | PostgreSQL / Neon |
| Worker-to-Postgres | Cloudflare Hyperdrive |
| ORM/query | Drizzle ORM |
| Migrations | Drizzle Kit |
| Development compute | Cloudflare Sandbox behind IDE runtime boundary |
| Production runtime | Cloudflare Workers for Platforms |
| Source persistence | Cloudflare DirectoryBackup + R2 + PostgreSQL checkpoint metadata |
| Infrastructure as code | OpenTofu |
| Worker deployment | Wrangler / CI |
| Tests | Vitest + PostgreSQL Testcontainers + Cloudflare runtime + focused cloud/provider acceptance |
| Formatting/linting | Biome |

Do not replace these during unrelated work because of personal preference.

Do not add Redis/Kafka/NATS/Temporal/Kubernetes/service mesh/Elasticsearch/ClickHouse/a second auth system/a second control-plane DB/a generic provider framework without a concrete demonstrated requirement.

---

# 22. Documentation and research discipline

Before editing:

1. Read this file.
2. Read [`docs/README.md`](docs/README.md).
3. Read [`docs/project-vocabulary.md`](docs/project-vocabulary.md).
4. Read the selected task completely if working from the queue.
5. Read the relevant active domain docs.
6. Inspect current code/tests and identify the authoritative path.
7. For material external dependencies/providers/protocols, follow [`docs/external-dependency-research.md`](docs/external-dependency-research.md).

Do not implement fast-moving Cloudflare/MCP/Better Auth/OAuth/GitHub/Browser Run/Workflow/D1/WfP/R2/Sentry/OpenTelemetry behavior from model memory alone. Inspect pinned versions/configuration, current official documentation/specification, relevant changelogs, and authoritative source/types where needed.

Distinguish:

```text
documented guarantee
pinned implementation behavior
observed provider behavior
assumption
```

If verified upstream behavior contradicts stale task prose, preserve the product invariant and use the current supported mechanism; update the task/docs rather than implementing obsolete APIs.

Active docs must describe what is true now. `discussions/` and `docs/archive/` are historical/non-authoritative unless an active task explicitly revives a decision.

---

# 23. Change discipline

## Task completion and Git delivery

Use [docs/task-authoring.md](docs/task-authoring.md) and [tasks/TEMPLATE.md](tasks/TEMPLATE.md) for newly authored/assigned tasks. Resolve every question within the required outcome before completion; investigate routine choices autonomously. An unavailable fact or new human product/authorization decision is an explicit blocker, never permission to guess or weaken requirements. Required failed/unrun checks remain incomplete; only a preassigned named acceptance owner or explicit human waiver changes who owns proof. Preserve already-admitted scope and completed evidence.

Assignment includes the completion commit and push to the established branch/remote unless the user says otherwise. Review the final diff, update accurate task/queue evidence, refresh/reconcile concurrent changes, revalidate affected behavior and stage only task-owned changes. A numbered task's completion commit subject is exactly its filename without .md; the body states purpose and verification. Unnumbered direct requests use a descriptive subject. Never force-push, discard unrelated work, bypass branch protection or infer deployment/merge authority.

Verify that the remote contains the completion commit and report its SHA, target and actual delivery result. If push is blocked, preserve the work and distinguish local completion from delivery failure. Follow the [full delivery procedure](docs/task-authoring.md#completion-and-git-delivery); no repeated confirmation is needed for publication already authorized. Stop at the assigned task unless continued queue execution was authorized.

## Implementation discipline

Before coding, state internally:

```text
authoritative path
existing repository pattern to reuse
state authority
atomic operation
race model
retry/duplicate-delivery model
lost-response / unknown-outcome model
trust classification
bounds/cleanup obligations
external guarantee vs observation
```

While editing:

```text
preserve unrelated work
prefer the smallest correct change
reuse established domain/service/provider paths
keep dependencies explicit
do not create parallel architectures
add focused tests for the actual invariant
```

After editing:

```text
run narrow validation first
run broader deterministic checks when warranted
report exactly what passed/failed/skipped
update active docs in the same change when the behavior/architecture changed
remove dead code/dependencies made obsolete
```

A correct implementation is not “compiles + happy path passes.” It proves the applicable failure, retry, concurrency, trust, bounds, cleanup, and provider/reconciliation behavior.

Never respond to a failing production-path test by weakening the test or swapping the real path for a mock.

Never treat a timeout increase as the first fix for a timeout failure. Before changing any test, harness, provider, or product/runtime timeout:

```text
identify the exact clock that expired
identify the blocked phase and awaited invariant
preserve first-failure evidence
reproduce the focused case unchanged after owned cleanup
compare isolated vs normal scheduling when contention is plausible
inspect leaks/races/readiness/fixture ownership before blaming slowness
check pinned dependency/runtime behavior and current official docs/source when external behavior matters
classify the cause
```

A timeout may increase only when the path is otherwise proven correct and measured/documented legitimate latency shows the existing bound is wrong. Change the narrowest owning clock, record old/new values and evidence, and keep inner stuck/failure bounds effective. If the cause is still unknown, do not increase the timeout. Do not add blanket retries, sleeps, serialization, or worker caps merely to turn an unexplained timeout green. See [`docs/testing.md#11-async-behavior-timeout-failures-and-flake-policy`](docs/testing.md#11-async-behavior-timeout-failures-and-flake-policy).

Never leave an active task/doc teaching an architecture that the code has already replaced.


