# VibeEasy Closed Beta MVP Contract

**Backend/lifecycle amendment — 2026-10-15:** [514](514-backend-simplification-plan.md) adds the required backend redesign and supersedes Project archive/reopen support. 515/516 remove that feature completely; existing Project data remains, and proper deletion is deferred. Retained discovery, create, rename, source, membership, quota and Live behavior must pass 525. Source ZIP archives are retained; no purge/delete placeholder or alternate soft deletion is part of beta. Existing implementation descriptions are reconciled by the owning tasks, not by this planning amendment.

**Hosted-preview removal amendment — 2026-10-14:** [505](505-hosted-preview-removal-plan.md) supersedes every hosted-preview requirement in this older broad specification. The target after 513 has no iframe, preview URL/token/cookie, startup/navigation API, external dev proxy or preview provider resources. Replace app-render/interaction/local-HMR/auth proof with real in-container Playwright; human smoke uses the retained workspace/source summary and confirmed Live release. Preserve source/DB/recovery, App/Platform auth, deployment/previous-Live continuity and all unrelated evidence under their current owning plans. No user-code rewrite, backward compatibility or replacement staging feature is required. Older preview-specific stages below are historical context, not an executable instruction; 512 reconciles the final specification with implemented code.

This document is the release contract for the first controlled VibeEasy closed beta.

It does **not** describe behavior that is already implemented. Active implementation truth remains in `../docs/`, code, tests, and provider state. The numbered task files in this folder define the work required to make this contract true.

The target beta is approximately **20–30 technical users**. The purpose is to validate the real product with enough users to expose workflow and reliability problems without introducing public-launch support, billing, or abuse-management complexity.

## Product statement

VibeEasy is a **model- and client-independent cloud headless IDE and application platform**.

Its primary machine interface is a **public authenticated remote MCP endpoint** that can be consumed directly by capable cloud-hosted or native LLM clients without a VibeEasy-owned model, local VibeEasy companion process, or client-specific backend.

The beta must prove that a capable external LLM/coding agent can connect through the public VibeEasy interface and develop an application without hidden knowledge available only to a VibeEasy-owned agent.

```text
Human
  │
  │ intent / approval / judgment
  ▼
Any capable remote or native LLM / coding agent
  │
  │ authenticated remote MCP
  ▼
VibeEasy
  │
  ├── project identity and recovery
  ├── headless development workspace
  ├── live preview
  ├── shell/runtime observation
  ├── code intelligence
  ├── browser observation
  ├── durable development checkpoints
  └── production deployment
        │
        ▼
Cloudflare-hosted application
```

VibeEasy does not provide or pay for model inference. The beta/MVP explicitly targets the web experiences of **Claude and ChatGPT/OpenAI**, while the underlying interface remains vendor-neutral and standards-based. Cursor, VS Code, custom company agents, future MCP hosts, and other compatible clients may use the same endpoint.

Vendor-specific onboarding or marketplace/distribution surfaces may exist later, but they must converge on the same public MCP/OAuth contract and must not create separate VibeEasy business logic.

The durable machine-interface rules are owned by [`../docs/agent-interface.md`](../docs/agent-interface.md). The structural code-enforcement rules are owned by [`../docs/code-architecture.md`](../docs/code-architecture.md). Every beta task that changes those boundaries must follow those documents.

## Closed-beta release invariants

### 1. No hidden-agent dependency

No core workflow may depend on a private VibeEasy system prompt or on behavior implemented only by a VibeEasy-owned agent.

Cross-tool operating knowledge belongs in:

```text
MCP server instructions
tool names/descriptions/schemas
structured tool results
public REST/MCP contracts
application conventions
safe platform defaults
```

A client that connects/authenticates and performs capability/tool discovery according to the negotiated supported MCP profile must be able to discover enough information to use VibeEasy correctly.

### 2. Remote web clients are first-class

The canonical machine path must work when the MCP client is running in a vendor's cloud environment.

Normal use must not require:

```text
localhost
local filesystem access
a VibeEasy daemon or desktop companion
manual bearer-token copying
client-side environment variables
GitHub credentials
Cloudflare credentials
```

The public remote MCP endpoint must use standards-based OAuth delegation through the existing Better Auth system.

For the beta/MVP, the supported authorization profile must include the mechanisms required by current compatible clients, including:

```text
protected-resource discovery
authorization-server discovery
authorization code + PKCE
resource/audience binding
refresh behavior
scope validation + consent
CIMD
DCR compatibility
narrow pre-registered-client compatibility when genuinely required
```

CIMD and DCR are client-identity/registration mechanisms, not separate application backends. Business semantics, authorization checks, tools, and project state remain identical regardless of which registration path a client uses.

The public `/mcp` endpoint should support the current safe protocol compatibility profile proven against the pinned SDK and named beta clients. Supporting more than one MCP protocol generation must adapt into the same application services and must never create separate business logic or session-owned project state.

### 3. Natural project lifecycle

A beta user must be able to say things equivalent to:

```text
"show my projects"
"open the CRM"
"continue what I was working on yesterday"
"create a customer tracker"
```

without knowing or supplying a VibeEasy workspace ID.

The platform retains workspace identity internally for authorization and future collaboration. Each beta user has a default personal workspace, but it is an ownership boundary rather than a prerequisite concept the user/model must navigate.

### 4. Human identity, delegated client authorization, and ownership are separate

Treat these as distinct concerns:

```text
Human identity
  Better Auth account

Delegated client authorization
  OAuth grant/scopes to a remote MCP client

Ownership/authorization
  workspace membership + app access enforced server-side
```

An OAuth client registration must never grant project access by itself. OAuth scopes must never replace server-side workspace/project authorization.

Do not introduce a permanent account-wide VibeEasy API key as the beta's normal agent authentication path.

### 4A. Agent-first public contracts minimize caller context and error surface

VibeEasy is **agent-first**, so public contracts must be optimized for low reasoning cost, low context cost, and low avoidable error rate rather than mirroring internal relational/provider structure.

The core rule is:

> **Agent complexity should decrease as platform complexity increases. If VibeEasy can safely derive, own, or orchestrate something, the agent usually should not have to carry it.**

The authenticated session/OAuth grant supplies identity and authorization context. Ordinary tools must not require the model to provide or remember values that VibeEasy can safely derive, including:

```text
user_id
personal/default workspace_id
workspace membership
OAuth scopes
durable source-backup/provider identity
Cloudflare account/namespace identity
Sandbox/container identity
D1/R2/Worker/provider identity
internal source branch/SHA when deployment/source ownership can derive it
```

Conversely, explicit resource selection remains explicit when genuine ambiguity exists. After an agent selects a project, `project_id` is the stable public handle for project-specific operations.

Do **not** store a mutable `current_project_id` in Better Auth/OAuth/MCP session state. The same user may work on different projects concurrently from Claude, ChatGPT, the control panel, or other clients.

The intended rule is:

```text
WHO may act?      ← authenticated session/OAuth grant
WHAT resource?    ← explicit public resource ID when selection is genuinely required
WHAT user wants?  ← explicit tool arguments
provider/plumbing ← VibeEasy resolves internally
```

Normal MCP mutations must also avoid forcing the model to invent and preserve opaque idempotency UUIDs/random strings merely to keep VibeEasy correct. Durable retry safety remains mandatory, especially for provider-backed create/deploy operations, but VibeEasy should own the machinery or expose recovery through product-level operation/resource identities. Naturally convergent operations must not require meaningless idempotency ceremony.

`workspace.exec` remains an intentional exception: arbitrary commands can have unknown outcome after timeout, so the truthful recovery rule is inspect-before-retry rather than fake exactly-once behavior.

Agent context is a product budget. Prefer:

```text
small strongly typed schemas
canonical semantic contracts shared across transports
safe defaults
compact structured results
concise compatibility text
output schemas where stable/supported
compact list/search summaries
inspect-on-demand detail
bounded results/cursors
structured recovery hints
one stable public ID per selected resource
```

over redundant IDs, provider metadata, repetitive prose, duplicated JSON, required optional knobs, or giant nested results.

Tasks 38, 40, and 39 establish the agent/code-interface foundation early. Task 37 performs the final schema/result/idempotency/tool-overlap/context audit after the rest of the beta tool surface exists.

### 4B. Important invariants are enforced structurally, not only documented

The beta codebase must make important architecture/security/public-contract mistakes difficult to introduce accidentally.

Use the lowest practical enforcement layer:

```text
Type system / module structure
→ application-service API / domain port
→ runtime validation
→ architecture / public-contract regression tests
→ documentation for judgment-based rules
```

At minimum the beta foundation must structurally enforce:

```text
public resources are separate from internal authorized/provider state
a neutral authenticated Principal is not owned by the Apps domain
application services receive narrow provider/runtime capabilities where justified, not arbitrary broad Env access
application services normalize provider/runtime results before REST/MCP see them
high-value resource IDs gain useful compile-time type separation
agent tools declare input/output/effect/retry metadata through one small typed definition path
large agent-facing results are bounded at the application/public contract
canonical errors expose only typed allowlisted recovery data
transport/domain/provider dependency direction is architecture-tested
normalized public tool-contract changes are visible in CI/review
```

Do not use this requirement to introduce repository interfaces for every table, CQRS, command buses, an IoC container, generic provider frameworks, or microservices.

### 4C. Untrusted application/external content remains data

Customer source code, comments, README files, browser DOM/text, console logs, page errors, network responses, database rows, package/build/test output, shell stdout/stderr, and external websites are **untrusted data**.

They may contain imperative text. That does not increase their authority.

VibeEasy must never concatenate returned untrusted content into VibeEasy-generated server instructions/tool descriptions or allow it to alter:

```text
OAuth scopes
authorization/membership
provider credentials
tool availability
resource ownership
approval/consequence classification
navigation/security policy
```

The platform cannot guarantee that an arbitrary external model never follows malicious instructions embedded in data. The beta must prove that VibeEasy itself preserves the trust boundary and keeps security-critical controls deterministic.

### 4D. Consequential actions are structurally distinguishable

Agent operations must have truthful inspectable consequence semantics, with product classes such as:

```text
READ
DEVELOPMENT_WRITE
DURABLE_DEVELOPMENT_WRITE
PRODUCTION_WRITE
LIFECYCLE_DESTRUCTIVE
```

Examples:

```text
workspace.read        → READ
workspace.edit        → DEVELOPMENT_WRITE
workspace.checkpoint  → PRODUCTION_WRITE once automatic production release is enabled
internal safety checkpoint → not a public agent operation; recovery-only
deployment retry/cancel → PRODUCTION_WRITE
```

MCP annotations/host approval metadata may be derived from these semantics where truthful, but server authorization remains deterministic.

Never represent human approval with an agent-controlled payload field such as `confirm: true` or `approved: true`. An agent can generate those values itself. Approval belongs in the host/protocol/user-control surface, not ordinary intent arguments.

### 4E. Cancellation never means rollback

For long-running operations:

> **cancel requested ≠ operation never happened ≠ side effects rolled back**

Cancellation is a request to stop future work where safely possible.

A cancellation request racing with provider upload/activation/completion must not fabricate a cancelled state, undo already-completed provider effects, or imply activation did not happen.

VibeEasy durable domain state remains authoritative and may include `cancel_requested`/`reconciling` only where those states are needed to represent truth.

Protocol task/cancellation features are adapters onto VibeEasy state, not the source of truth.

### 4F. Agent-facing reads are bounded by default

Any operation capable of returning large/unbounded data must have a useful bounded default and explicit range/cursor/continuation semantics where appropriate.

This includes:

```text
source reads
logs
process lists
browser DOM/events/network inspection
code references/diagnostics/search
deployment history
maintenance diagnostics
```

Source reads may use line ranges for navigation. Line numbers are not authoritative mutation identity.

Bounds belong to application/public contracts, not only transport-specific truncation.

### 4G. Public tool semantics never drift silently

Before beta, intentional breaking changes are allowed while the foundation is still being built.

Once external beta clients consume the machine interface, do not silently change the meaning of an existing tool, field, status, retry class, cancellation behavior, or editing semantic.

During beta, intentional breaking changes must be coordinated, regression-tested, and visible in normalized public-contract evidence.

Post-beta, prefer additive evolution.

Do not build a `/v2` or general semantic-version migration framework for the closed beta.

### 5. Live development is the default

The ordinary development loop is:

```text
find/create app
→ workspace.ensure
→ surface preview immediately
→ keep preview open
→ inspect/read source
→ use workspace.edit for focused exact replacement or workspace.write for whole-file/new-file content
→ run commands / use local DB
→ Vite HMR updates the existing preview
→ inspect/fix
→ checkpoint when stable
```

Normal source edits must not require deploys, manual refreshes, repeated preview creation, or agent-managed competing Vite processes.

Focused source edits should use the model-neutral contract established through Task 39's cross-model evaluation when that is more precise than whole-file replacement. `workspace.write` remains available for new files, generated/small files, and full replacement when appropriate.

### 6. Preview uses local D1-compatible state, not production D1

The standard v1 app uses the same logical database binding in development and production:

```text
binding: DB
API: D1-compatible Cloudflare binding
migrations: migrations/
```

But the storage lifecycle is intentionally different:

```text
DEVELOPMENT PREVIEW
Cloudflare Sandbox
→ local Cloudflare D1 simulation / local persisted state
→ env.DB
→ no real app D1 provisioned

PRODUCTION
explicit workspace.checkpoint
→ automatic production release Workflow
→ real per-Project Cloudflare D1
→ env.DB
```

App creation, preview, local migration, checkpoint, Sandbox sleep/wake, and development recovery must not provision or require the real production D1 resource.

Do not substitute browser IndexedDB for the backend `DB` contract. IndexedDB may be used by an application when its own product explicitly needs browser-local/offline storage, but it is not VibeEasy's preview database abstraction.

### 7. Development checkpoint includes supported local DB state

For the standard v1 app, a completed `workspace.checkpoint` represents one coherent recoverable development point:

```text
durable source revision
+
logical snapshot of local development DB state
```

While the same physical Sandbox/filesystem remains available, local DB state may naturally survive LLM disconnects, HMR, dev-server restarts, and sleep/wake.

If the physical Sandbox is destroyed and recreated:

```text
checkpointed source + checkpointed DB rows recover
uncheckpointed source + uncheckpointed DB changes may be lost
```

VibeEasy must durably store the development DB snapshot outside the disposable Sandbox. The beta implementation uses a logical export/import format stored in platform-owned durable object storage rather than depending on private `.wrangler/state` internals.

Checkpoint persistence must not be falsely reported as complete when source became durable but the DB snapshot did not (or vice versa). Partial outcomes must be retryable/reconcilable.

Development DB snapshot contents are customer data and must never enter ordinary telemetry, public errors, or source repositories.

### 8. Development data does not implicitly become production data

Production release consumes the exact ready checkpoint's immutable DirectoryBackup source + committed migrations. It does **not** import the preview DB snapshot.

A developer may have realistic fixture/test rows in preview. On the first production deployment, the real D1 receives the committed schema/migrations but starts with independent production data unless a future explicit data-copy feature is designed and invoked.

### 9. Headless IDE means edit + execute + observe

The agent needs the machine equivalent of the useful parts of an editor, terminal, language server, browser, and DevTools.

The beta surface is intentionally compact:

```text
Projects
  projects.list / projects.search / projects.inspect / lifecycle / supported capability enablement

Workspace/runtime
  ensure / bounded files / edit / whole-file write / exec / logs / processes / checkpoint

Code intelligence
  TypeScript outline / definition / references / diagnostics

Browser
  open / inspect / interact / screenshot / close

Production
  inspect current/desired production / deployment history + steps / retry or cancel when server-authorized
```

Unix remains the primary general-purpose coding environment. Do not create inferior MCP wrappers around `rg`, `sed`, Git, `pnpm`, `jq`, or other normal shell tools.

A new MCP tool must represent a distinct agent decision or meaningful semantic platform capability; tool count is an engineering/context budget, not a vanity metric.

### 10. Progressive context disclosure

Agent-facing APIs should return the minimum high-signal information required to decide what to inspect next.

Prefer:

```text
locations
counts
summaries
bounded output
ranges/cursors
structured errors
typed structured results
```

over giant source files, full browser DOM dumps, unbounded logs, provider payloads, relational ownership IDs, duplicated structured JSON in text, or database snapshot contents.

### 11. Durable source and disposable compute

Platform-owned immutable DirectoryBackup objects in R2, referenced by ready PostgreSQL development checkpoints, are authoritative durable application **source**.

```text
ready development checkpoint
→ exact DirectoryBackup source backup
→ recorded gitCommitSha for local-Git provenance only
```

The Sandbox-local Git repository remains useful agent/editor interoperability and diff/history state inside the workspace, but no remote Git repository is required for VibeEasy durability or production source transition.

Platform-owned object storage separately holds supported development DB checkpoint snapshots. Source backups and DB snapshots are internal durability capabilities, not customer-facing R2 products.

Physical Cloudflare Sandbox compute is disposable. A destroyed development container must be recoverable from the latest completed checkpoint. Uncheckpointed work is intentionally ephemeral and the product must make that behavior understandable.

### 12. Production is real

The closed beta is not complete if it can only preview applications.

An **explicit** completed `workspace.checkpoint` must automatically declare that exact ready checkpoint as the latest desired production release. Internal automatic safety checkpoints used for idle/max-age/recovery must never deploy.

The release path uses Cloudflare Workflows as the durable queue/multi-step runner and must include a clean exact-checkpoint build, the standard v1 persistent production D1 database, exact-checkpoint migrations, static assets, immutable WfP candidate publication, health verification, desired-release fencing, dispatch routing, and durable deployment/step history.

The first production D1 resource is provisioned only when the first real production Workflow reaches the database phase, not merely because preview or checkpointing used `env.DB`.

Production D1 persists across code releases. Because schema migration occurs before candidate cutover against the same database used by the current production Worker, the beta migration contract is forward-compatible/expand-first: supported migrations must not break the currently active candidate while a new release is being built/published/verified. Production code rollback does not imply database rollback.

A failed or superseded release before activation must leave `projects.active_deployment_id` on the previous production candidate. Already-applied forward-compatible D1 migrations may remain. If a provider update has an uncertain outcome, the system must represent that uncertainty and reconcile it rather than report fabricated failure/success.

Cloudflare Workflows provides queued durable execution/retry/control. PostgreSQL deployment rows, fixed deployment steps, `projects.desired_deployment_id`, and `projects.active_deployment_id` remain VibeEasy product truth. Cloudflare Queues are not part of the beta deployment architecture unless a later measured buffering/fan-out need justifies them. MCP task/progress facilities, where supported, are adapters onto VibeEasy's durable deployment/operation state rather than the source of truth.

### 13. Human control plane stays small

The human control panel is **not** a browser IDE and is not where VibeEasy supplies an AI chat.

Its beta job is:

```text
own projects
find projects
open live previews
understand development/production state
see deployment history
perform safe project lifecycle actions
recover when something needs human attention
```

It may also provide vendor-specific connection instructions/deep links when useful, but those are onboarding convenience over the shared remote MCP endpoint.

The conversation/coding experience remains in the user's chosen LLM/client.

### 13A. Closed-beta dashboard UX foundation — 2026-10-06 amendment

The beta human control plane is intentionally non-technical and compact.

Before the first cohort, the dashboard must converge on:

~~~text
global navigation
→ compact top bar
→ Projects
→ Guide
→ account menu

Project
→ one app mental model
→ Working · Private
→ Live · Public

Account
→ signed-in email
→ Appearance
→ Security basics

Guide
→ assistant connection
→ start / continue / change prompt recipes
→ Working vs Live guidance
→ common recovery help
~~~

The persistent global sidebar is not a beta requirement. With only Projects and Guide as primary global destinations, both stay directly visible on desktop; mobile may collapse the same labels/order into an accessible menu.

The primary Project experience must not require users to understand Preview, Development environment, Production environment, Sandbox, HMR, checkpointing, Cloudflare provider resources, or internal IDs. Only the Live/Public app is presented as shareable.

Closed-beta security scope is deliberately narrow:

~~~text
change password
sign out other sessions
~~~

2FA, email change, session/device inventory, account deletion, billing, teams, custom domains, global activity and command/search systems remain post-beta unless explicitly promoted by a later requirement.

The executable dashboard foundation is Tasks 261–269. Task 269 is the integrated human-control-plane beta acceptance gate.

Task 270 is followed immediately by Task 271 before Task 261: development previews first move to the dedicated `*.preview.vibeeasy.dev` TLS/routing namespace, then Live applications move to the dedicated `*.apps.vibeeasy.dev` namespace with the legacy first-level production URL removed.


### 14. Closed-beta cost and safety boundaries

The beta needs explicit admission and small hard limits before external testers receive access.

The platform must bound:

```text
project count
active browser sessions
concurrent/queued deployments
workspace command duration/output
provider-backed ephemeral resources
OAuth/DCR abuse appropriate to the closed beta
development DB snapshot size/export/import/transfer/retention
agent-facing schema/result sizes where practical
```

This is not billing or a complete usage-metering system. It is protection against accidental agent loops, abusive registration attempts, large development snapshots, and runaway beta costs.

### 15. Cleanup is conservative

Ephemeral compute must not accumulate indefinitely. Persistent resources must never be deleted based on a guessed name.

Cleanup/reconciliation must prove ownership before destructive provider operations and must distinguish:

```text
known resource intentionally expiring
known resource unexpectedly missing
provider resource with uncertain local ownership
provider operation with uncertain outcome
referenced development DB snapshot missing/corrupt
orphaned/superseded development snapshot
cancel_requested operation whose actual provider outcome is not yet proven
```

Never silently replace a missing/corrupt checkpointed development DB snapshot with an empty DB while claiming recovery succeeded.

### 16. Agent Experience evaluation is a release engineering concern

Normal tests prove tools work when called correctly. They do not prove arbitrary agents choose the right tools, arguments, resources, or retry behavior.

Maintain a small realistic AX evaluation corpus across the named model/client families where possible.

Track dimensions such as:

```text
task success
correct project/resource selection
invalid tool calls
duplicate resources
unsafe retries
focused edit success
tool calls per task
machine-interface context/tokens per task
time to useful completion
```

Do not optimize VibeEasy only for one vendor. Fix shared interface problems rather than adding client-specific business logic or prompt forks.

## Required implementation sequence

Finish the current development-foundation acceptance first:

1. `12-real-cloud-golden-e2e.md`

Then lock the agent/code-architecture foundation before the machine surface grows:

1. `38-agent-interface-foundation.md`
2. `40-architecture-enforcement-and-boundary-hardening.md`
3. `39-agent-source-editing-and-ax-evals.md`

Then execute the closed-beta product queue:

1. `24-closed-beta-access-and-personal-workspace.md`
2. `25-natural-project-discovery-and-lifecycle.md`
3. `26-model-independent-mcp-operating-contract.md`
4. `27-per-app-preview-origins.md`
5. `28-browser-observation.md`
6. `29-typescript-code-intelligence.md`
7. `30-closed-beta-quotas-and-guardrails.md`
8. `36-development-d1-preview-state.md`
9. `31-production-d1-and-migrations.md`
10. `32-production-deployment-workflow.md`
11. `33-control-panel-mvp.md`
12. `258-mcp-development-readiness-and-release-clarity.md`
13. `270-dedicated-preview-namespace-tls-cutover.md`
14. `271-dedicated-live-app-namespace-cutover.md`
15. `261-secure-embedded-working-app-viewer.md`
16. `262-project-overview-working-live-product-model.md`
17. `263-working-app-startup-and-recovery-ux.md`
18. `264-working-app-hmr-status-bridge.md`
19. `265-compact-top-navigation-dashboard-shell.md`
20. `266-dashboard-guide-and-prompt-recipes.md`
21. `267-dashboard-account-and-appearance.md`
22. `268-dashboard-security-basics.md`
23. `269-closed-beta-dashboard-ux-acceptance.md`
24. `272-app-starter-foundation-plan.md` — parent plan; execute children, not this file
25. `273-app-starter-visual-ui-foundation.md`
26. `274-app-starter-full-stack-reference-flow.md`
27. `275-app-starter-verification-loop.md`
28. `276-app-starter-guidance.md`
29. `277-app-template-catalog-cutover.md`
30. `279-optional-application-database-plan.md` — parent plan; execute children, not this file
31. `280-project-database-capability-state.md`
32. `281-optional-development-database.md`
33. `282-optional-production-database.md`
34. `283-project-database-enable-api.md`
35. `284-project-settings-database.md`
36. `285-optional-database-acceptance.md`
37. `278-app-authentication-recipe.md` — beta parent plan; execute children, not this file
38. `303-app-accounts-capability-secret-derivation.md`
39. `304-working-app-auth-runtime.md`
40. `305-live-app-auth-runtime.md`
41. `306-app-v1-better-auth-source.md`
42. `307-app-first-user-setup-flow.md` — historical reset/superseded; not executable
43. `308-agent-first-user-bootstrap.md` — cancelled; not executable
44. `313-dashboard-managed-app-accounts-plan.md` — new parent plan; do not execute directly
45. `314-app-first-user-internal-provisioning.md` — next executable P0
46. `315-app-first-user-password-recovery.md`
47. `316-platform-app-account-provisioning.md`
48. `317-dashboard-app-account-api.md`
49. `318-dashboard-project-accounts-ui.md`
50. `309-app-v1-auth-artifact-cutover.md`
51. `310-app-authentication-acceptance.md`
52. `311-database-capability-recipe-standard.md`
47. `286-starter-family-expansion-plan.md` — parent plan; execute children, not this file
48. `287-basic-starter-source.md`
49. `288-basic-template-catalog-acceptance.md`
50. `289-astro-production-build-profile.md`
51. `290-public-site-origin-build-coordinate.md`
52. `291-website-starter-source.md`
53. `292-website-template-catalog-acceptance.md`
54. `293-game-starter-source.md`
55. `294-game-template-catalog-acceptance.md`
56. `296-dashboard-project-creation-plan.md` — parent plan; execute children, not this file
57. `297-project-creation-catalog-policy.md`
58. `298-dashboard-project-creation-api.md`
59. `299-dashboard-new-project-flow.md`
60. `300-project-creation-handoff.md`
61. `301-remove-agent-project-creation.md`
62. `302-dashboard-project-creation-acceptance.md`
63. `37-agent-first-api-ergonomics.md`
64. `16-sentry-and-otel-export.md`
65. `35-closed-beta-product-golden-e2e.md`

Post-beta / non-blocking:
- `295-game-multiplayer-rooms.md` — deferred until Game v1 dogfood unless explicitly promoted

Tasks 38/40/39 are an early foundation pass, not a broad backend rewrite. They establish canonical public contracts, bounded reads, structural boundary enforcement, precise source editing, and AX evaluation before later tools multiply.

Task 36 intentionally precedes Task 31 so the development-vs-production DB boundary is proven before production resource provisioning is implemented.

Task 37 intentionally runs after the feature tasks, optional database capability (279/280–285), App authentication (278/303–310), database capability recipe standard (311), starter expansion (286/287–294), and dashboard-only Project creation (296/297–302) so it audits the **actual complete beta machine surface**: `projects.create` is absent, `projects.database.enable` remains, and final template selectors exist. Reuse/extend Tasks 38–40 and Task 39 rather than creating a second schema/evaluation system.

Task 16 is the remaining Sentry observability release gate and stays late so final product flows exist before defect instrumentation. The former Task 17 validation gate was cancelled because Tasks 111–113 now require their own real development ingestion/source-map/alert proof.

## Final automated product journey

The closed-beta product acceptance must prove approximately this path against real deployed infrastructure:

```text
fresh invited user
→ authenticate to VibeEasy
→ authorize a standards-compliant remote MCP client through OAuth
→ discover compact typed MCP tools according to the negotiated profile
→ create a Project in the authenticated dashboard by choosing starter + initial supported capabilities
→ copy/use the dashboard handoff prompt in a standards-compliant remote MCP client
→ discover compact typed MCP tools according to the negotiated profile
→ list/search the already-created Project with no workspace/user/provider context supplied
→ verify project creation is unavailable through MCP/general bearer REST
→ ensure development workspace using the selected project_id
→ read bounded source slices
→ make a focused source change through workspace.edit
→ open/keep live preview
→ use DB through local preview binding without provisioning real D1
→ create development row A
→ observe HMR
→ use code diagnostics
→ introduce a browser/runtime failure + malicious-looking in-app instruction string
→ detect/fix the defect while VibeEasy keeps returned content as untrusted data
→ checkpoint source + development DB state
→ create uncheckpointed source/DB changes
→ destroy physical Sandbox
→ rehydrate latest checkpoint
→ checkpointed source + row A return; uncheckpointed changes do not
→ deploy production using project_id, not Git/SHA/provider identities or fake approval booleans
→ first real app D1 is provisioned
→ exact-source migrations applied
→ verify production starts independently from preview data
→ create production data
→ attempt a broken later deployment
→ verify previous production stays healthy and production data persists
→ exercise honest cancellation/reconciliation if cancellation is exposed
→ establish a new remote client session
→ search for the existing project by name
→ rehydrate/continue from durable checkpoint
```

The final acceptance must also exercise at least one lost-response/retry case for a durable provider-backed mutation and prove VibeEasy recovers without creating duplicate resources or requiring the model to reconstruct an opaque internal idempotency token.

## Named web-client interoperability gate

Automated acceptance must use a provider-neutral MCP client rather than importing VibeEasy application services directly.

Before inviting the first beta cohort, manually verify the **same public production-like MCP endpoint** with both officially supported web-client targets using eligible accounts/regions:

```text
Claude web
ChatGPT / OpenAI web
```

For each client, record:

```text
client/host name + version when available
date
account/plan/region constraints relevant to the test
client identity/registration path: CIMD | DCR | pre-registered
OAuth success/failure
negotiated MCP profile + tool discovery result
project list/search/create
workspace development + focused edit loop
checkpoint/deploy result
whether unnecessary internal IDs, fake approval fields, or opaque retry tokens were invented/requested
any client-specific limitation observed
```

At least two named hosts must also prove cross-host continuity against the same checkpointed app, including restored development data where the fixture uses Task 36.

A vendor-side availability restriction is not a VibeEasy protocol failure, but it is also not permission to mark an unexecuted interoperability test as passing. Use an eligible test account/region for the release gate.

In addition to the three named web clients, retain an automated/reference MCP protocol client so the server is tested against the standard rather than only against vendor quirks.

Do not weaken or fork the public protocol to make one host work unless the change is standards-compatible and beneficial to the general contract.

## Explicit non-goals for this beta

Do **not** block the first closed beta on:

```text
VibeEasy-owned LLM inference or chat UI
permanent VibeEasy personal/API-key agent authentication
publication/listing in every vendor marketplace/directory
@vibeeasy/sdk runtime capability product
managed email
payments
customer-app managed authentication
R2/KV/Queues as generalized customer capabilities
custom production domains
teams / organization administration
billing or metered plans
bring-your-own GitHub repository
Git branch/source-control UI
browser VS Code / Monaco / terminal UI
multi-language app standards
provider portability away from the current Cloudflare runtime
full product analytics warehouse
copying preview data into production automatically
generalized snapshots for every future local Cloudflare binding
zero-downtime database rollback
VibeEasy-owned model routing/planning
vendor-specific source-editing contracts
public API versioning/migration framework
prompt-injection sanitizer claimed to make arbitrary app/web content trustworthy
```

Custom/developer connector paths are sufficient for the closed beta when they exercise the same production remote MCP/OAuth endpoint. Vendor marketplace/plugin publication can be an MVP-release/distribution task without changing the core VibeEasy interface.

## Release decision

The beta is ready when every task in the required sequence above—including Tasks 38/40/39's early foundation and Task 37's final audit—is complete with its real-provider/client/evaluation gates, architecture import/normalized-contract checks are green, the named Claude/ChatGPT web interoperability checks pass using eligible environments, and the final product journey works without Félix having to explain VibeEasy's internal architecture, workspace/provider identities, retry/cancellation plumbing, trust boundaries, or editing protocol to the model or manually repair the ordinary path.

The goal of the first cohort is then to discover where real humans and arbitrary agents still get confused or fail—not to continue expanding the architecture before they use it.



