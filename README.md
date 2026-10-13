# VibeEasy Platform

VibeEasy is an agent-first application development platform. Users and agents work with **Projects**; each Project owns managed source, a development workspace, preview/runtime state, checkpoints, deployments, and related provider resources. The software produced by a Project is the generated/customer **application**.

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
| `apps/preview` | Development preview ingress application |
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

## Current diagnostic priority

[Error fidelity and actionable diagnostics](tasks/441-actionable-error-diagnostics-plan.md)
is the immediate priority: preserve original causes through runtime/tools and make
Sentry/Cloudflare failures diagnosable with targeted redaction. The
[current queue](tasks/README.md) starts with442, preserves admitted work and resumes434
and agent guidance after diagnostic acceptance. This is planned implementation;
no runtime or deployed logging improvement is claimed by these documentation changes.

## Priority validation-performance workstream

The requested coverage-preserving performance work is queued under
[Task 323](tasks/323-test-performance-without-coverage-loss-plan.md). Preserve any
already-running task and finish the higher-priority source-integrity, [container browser verification](tasks/428-container-browser-verification-plan.md),
[human-controlled preview on active workspaces](tasks/435-human-controlled-preview-plan.md),
and agent-guidance sequence in the [current queue](tasks/README.md). When that queue
reaches this workstream, start with [Task 324 — baseline and proof inventory](tasks/324-test-performance-baseline-and-proof-inventory.md). Task 323 is the ordered index for Tasks 324–337;
execute one child at a time, not the parent as one large implementation.

The complementary real-cloud track is indexed by
[Task 338 — Cloud E2E Performance](tasks/338-cloud-e2e-performance-plan.md), starting
with [Task 339 — cloud baseline and proof inventory](tasks/339-cloud-e2e-baseline-and-proof-inventory.md)
and continuing through Tasks 340–345. Its hosted acceptance is separate from
Task 337's deterministic/local acceptance. Cloud prerequisites must not block
unrelated local improvements, and neither track substitutes for the other.
Preserve in-flight work and all existing cloud scenarios, freshness and repetitions.

The [current execution queue](tasks/README.md) owns precedence over older next-feature
pointers. The product queue and historical completion evidence remain intact;
resume their applicable sequence after the prioritized work.

These are planned improvements, not implemented speedups. Every consolidation
requires a retained assertion/path map; complete validation and fresh acceptance
remain mandatory. No tests, coverage thresholds or runtime policies are changed
by this planning update.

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

The Auth Worker owns `BETTER_AUTH_SECRET` and human/OAuth auth behavior. The Platform Worker does **not** hold that secret; it uses its own Sandbox preview signing secret and validates human sessions through the Auth Worker boundary. Local Worker secrets live in the respective ignored `apps/auth/.dev.vars` and `apps/platform/.dev.vars` files.

Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to the local PostgreSQL URL, then run the documented Auth/Platform local commands. Deployment config requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu.

Dispatch config requires `VIBEEASY_DISPATCH_NAMESPACE` from OpenTofu and `VIBEEASY_APPS_DOMAIN`. Live hosts use the reversible DNS-safe label `prj-<Project payload>` under `apps.vibeeasy.dev` in development/test, `apps.localhost` locally, and `apps.vibeeasy.com` in production configuration. Development traffic routes directly to Dispatch; strict KV route JSON selects the exact immutable deployment candidate. Public Project IDs remain `prj_<payload>`. Production-zone rollout is separate.


[Local development](docs/local-development.md) has the `pnpm dev`, local PostgreSQL, and log-viewing setup details. The current unfinished work is tracked only in the [`tasks/` queue](tasks/README.md); architecture docs intentionally do not duplicate phase/progress status.
