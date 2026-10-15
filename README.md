# VibeEasy Platform

VibeEasy is an agent-first application development platform. Users and agents work with **Projects**; each Project owns managed source, a development workspace, local application/runtime state, checkpoints, deployments, and related provider resources. The software produced by a Project is the generated/customer **application**.

Canonical terminology is defined in [`docs/project-vocabulary.md`](docs/project-vocabulary.md):

```text
Project = VibeEasy-owned resource
application/app = executable/generated software
Project development source root = /workspace/project
```

## Repository

| Path | Purpose |
| --- | --- |
| `apps/auth` | Better Auth human identity/session + Cloudflare MCP OAuth authorization server |
| `apps/platform` | Hono REST/MCP resource server, Projects, headless IDE, R2 source durability, Sandbox runtime adapters, deployments |
| `apps/dispatch` | Production hostname routing to Workers for Platforms user Workers |
| `packages/db` | PostgreSQL/Drizzle schema and migrations |
| `packages/contracts` | Canonical public IDs, schemas, errors, and shared production naming |
| `templates/app` | Canonical App authoring source; immutable App v1 is the new Project default |
| `infra` | OpenTofu for long-lived Neon and Cloudflare resources |
| `docs` | Active architecture and operational documentation |
| `tasks` | Scoped execution queue for unfinished work |
| `discussions` | Preserved project discussions and notes; non-authoritative |

The Platform Worker owns Project development operations through the headless-IDE boundary. DirectoryBackup stores each Project's immutable checkpoint source in R2, paired with a D1 snapshot by PostgreSQL. The mutable development checkout is rooted at `/workspace/project` with local Git on `vibeeasy/dev` and no required remote. Production builds consume exact durable source revisions. Production routing resolves a canonical `prj_...` Project ID from the hostname and dispatches to the canonical `project-<project-token>` user Worker script.

See [architecture](docs/architecture.md), [Project vocabulary](docs/project-vocabulary.md), and [infrastructure ownership](docs/platform-infrastructure.md).

New Projects default to retained App v1 with Better Auth Accounts and user-owned
Notes. Ordinary signup is application-owned; Working and Live users and sessions
are separate from each other and from VibeEasy login. Explicit `basic` selection
provides a lightweight interactive React/Vite/Hono starter without database or
authentication. Explicit `website` selects the static-first Astro starter and
`game` selects the Phaser collect/dodge starter, also without database or Accounts.
Shared persistence can be added later through Project database
enablement and the included source integration guide.

## Agent onboarding

A fresh coding agent should read, in order:

1. [`AGENTS.md`](AGENTS.md)
2. [`docs/README.md`](docs/README.md)
3. [`docs/project-vocabulary.md`](docs/project-vocabulary.md)
4. one scoped file from [`tasks/`](tasks/README.md), if working from the execution queue
5. the relevant active domain document
6. the current code and tests

Historical migration/design material is not an implementation contract. The [documentation contract](docs/README.md) defines what is authoritative and how documentation drift is handled.

## Current work

The [task queue](tasks/README.md) owns execution order and current status.
The [remaining error-visibility plan](tasks/449-remaining-error-visibility-plan.md) records completed local 450–469 work.
Correct [retirement reconciliation 527](tasks/527-retirement-reconciliation-cause-preservation.md) and
[Auth session origins 528](tasks/528-auth-session-origin-diagnostics.md), then resume
[fresh integrated acceptance 470](tasks/470-remaining-error-visibility-acceptance.md).
[448](tasks/448-error-diagnostics-hosted-acceptance.md) retains its completed evidence and explicit host deferral.
After 470, follow [backend simplification 514](tasks/514-backend-simplification-plan.md):
remove Project archival/reopen, prove native command ownership and establish explicit database lifetimes,
then implement [reliable agent workspaces](tasks/493-agent-workspace-reliability-plan.md)
and [background source autosave](tasks/471-background-source-autosave-plan.md) in the queue's combined order.
Existing Projects and data remain when archival is removed; proper deletion is deferred.
470's record contains its current development/cloud admission; 513 remains suspended and 434's named-host deferral is unchanged.
This replaces permanent execution fences with one runtime owner, inspectable commands and source-preserving recovery;
R2 revisions provide durable source and exact-source builds. Remove development DB snapshots and retired coordination
resources completely, with one authorized clean development reset and no legacy migration.
[490](tasks/490-source-autosave-hosted-acceptance.md) accepts durability/releases;
[504](tasks/504-workspace-reliability-hosted-acceptance.md) accepts continued development after failures.
Shared diagnostic/stream and deployment simplifications follow, with final
[backend acceptance 525](tasks/525-backend-simplification-acceptance.md).
This is planned work; the architecture above describes the current implementation.
Then run [local/deterministic test performance 324–337](tasks/323-test-performance-without-coverage-loss-plan.md)
against the accepted post 525 baseline. Resume [native browser/image acceptance 434](tasks/434-container-browser-hosted-acceptance.md),
then [cloud test performance 339–345](tasks/338-cloud-e2e-performance-plan.md).
[502](tasks/502-simple-agent-development-guidance.md) replaces the proposed guidance receipt gate within the redesign.
Cloud evidence remains separate from local acceptance.

Preserve in-flight work, the full assertion/path inventory and fresh acceptance.
Task 324 establishes measurements; Task 337 verifies actual savings and retained
coverage. Queue changes do not claim implemented speedups.

## Debugging and validation cadence

Coding agents follow [evidence-driven debugging](docs/debugging.md): isolate the first failing boundary, test a falsifiable hypothesis with a focused real reproducer, then affected checks and final full acceptance. Full cloud acceptance is not the default experiment after each edit. Existing local/cloud performance workstreams remain independent.

## Local development

Use Node.js 24 LTS (24.21.0), Corepack, and pnpm 12.5.1. Docker is required for PostgreSQL integration tests and Sandbox-image builds.

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
corepack pnpm --filter vibeeasy-app check
```

For local Worker development, start PostgreSQL and apply migrations:

```bash
corepack pnpm db:up
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm db:migrate
```

Tests create their own database container.

The Auth Worker owns `BETTER_AUTH_SECRET` and human/OAuth auth behavior. The Platform Worker does **not** hold that secret; it validates human sessions through the Auth Worker boundary. Local Worker secrets live in the respective ignored `apps/auth/.dev.vars` and `apps/platform/.dev.vars` files.

Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to the local PostgreSQL URL, then run the documented Auth/Platform local commands. Deployment config requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu.

Dispatch config requires `VIBEEASY_DISPATCH_NAMESPACE` from OpenTofu and `VIBEEASY_APPS_DOMAIN`. Live hosts use the reversible DNS-safe label `prj-<Project payload>` under `apps.vibeeasy.dev` in development/test, `apps.localhost` locally, and `apps.vibeeasy.com` in production configuration. Development traffic routes directly to Dispatch; strict KV route JSON selects the exact immutable deployment candidate. Public Project IDs remain `prj_<payload>`. Production-zone rollout is separate.


[Local development](docs/local-development.md) has the `pnpm dev`, local PostgreSQL, and log-viewing setup details. The current unfinished work is tracked only in the [`tasks/` queue](tasks/README.md); architecture docs intentionally do not duplicate phase/progress status.
