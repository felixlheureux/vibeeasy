# Task 163 — Local Development Logs and Database Commands

**Priority:** P0 — after Task 162, before Task 160; preserve completed/in-flight work

## Goal and boundaries

Make the existing developer loop easy to start, observe and stop through a small pnpm command surface, with readable service logs and explicit local PostgreSQL helpers.

Follow [TEMPLATE.md](TEMPLATE.md). One developer-tooling outcome, two milestones, one owned-process/output-lifecycle model. Extend Task 161's launcher, not a second supervisor. Tasks 159/161/162 and their completion records stay unchanged; Task 160 retains frontend transport/cache ownership. Re-read the branch before editing and implement only remaining gaps.

The user's supplied Wildfire launcher/tailer is a UX reference: service prefixes, show/mute filters, optional keyboard controls and another-terminal log viewing. VibeEasy services are dashboard, API, Auth and local PostgreSQL—not IoT/fire. Do not copy its unbounded file reads, unchecked Docker exit, shell sleeps, automatic migrations or parent-only shutdown.

## Current starting map

Read root/scoped AGENTS, [local development](../docs/local-development.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), and Task 161's implemented startup path.

At review SHA `36f1c26`, root `package.json` already exposes `dev:local` and `dev:dashboard:cloud`. `scripts/dashboard-dev.ts` owns profile validation, fixed-listener checks, readiness, sanitized child environments and shutdown. It uses inherited stdio without service filtering or persisted log viewing. Local PostgreSQL setup is documented but has no pnpm up/log/status/stop helpers.

Inspect `scripts/dashboard-dev.ts`, root/app `package.json`, `packages/config/src/dashboard-development.ts`, `LOCAL_POSTGRES`, `docker/docker-compose.yml`, `.gitignore`, existing logging/redaction utilities, root tooling tests and `tests/local/control-panel-smoke.ts`. Compose currently owns service `postgres` and container `vibeeasy-postgres`; preserve its existing project/volume identity. Do not replace Compose or recreate state under a different project name.

| Applicable rule | Existing owner and proof |
| --- | --- |
| Explicit local/cloud targets | Task-161 launcher/profile; cloud mode never starts local Auth/API/DB or implies its remote services are locally logged |
| Shared configuration and small scripts | Existing config exports and repository-root path resolution; scripts contain no copied ports, DB credentials or second environment loader |
| Bounded private diagnostics and safe lifecycle | One typed service/output owner; deterministic stream/failure tests and an actual local smoke |
| Minimal tests and unchanged frontend | Extend existing runners; no new UI/Form/auth/D1 work, test framework or cloud acceptance environment |

## Command contract

These additions are deliverables, not implemented commands. Keep existing command semantics and forwarding compatible.

| Root command | Required behavior |
| --- | --- |
| `pnpm dev` | Thin alias to `dev:local`; always local, never an implicit cloud target |
| `pnpm dev:local [--show api,auth] [--mute dashboard]` | Ensure only the existing local PostgreSQL service is running/healthy, then use the current launcher for Auth/API/dashboard; filter displayed logs, not launched services |
| `pnpm dev:dashboard:cloud [--show dashboard]` | Existing local dashboard against deployed development; no local DB or remote tail started implicitly |
| `pnpm logs [all|api|auth|dashboard|db] [--mode local|cloud]` | Read recent output and follow in another terminal; default `all`, local mode, last 40 lines per source. Support bounded `--tail`, `--no-follow`, `--help` and plain output |
| `pnpm db:up` | Start/reuse only Compose `postgres`, wait for health with a bounded timeout, preserve data |
| `pnpm db:logs` | Follow local Compose PostgreSQL stdout/stderr with timestamps and a bounded recent tail; support the same tail/no-follow options |
| `pnpm db:status` | Report only the expected local PostgreSQL container/health state |
| `pnpm db:stop` | Explicitly stop only that local database; preserve container volume/data |

`logs db` delegates to `db:logs`'s implementation, not a second database-log path. `logs all` merges available sources with labels; report a missing/stopped DB or absent service truthfully, never start it to obtain logs. An explicitly selected missing source returns an actionable result rather than creating an empty file and pretending a service is running. Cloud mode can show local dashboard output only; reject requests for remote API/Auth/DB output and point to existing explicit `pnpm diagnose`/Wrangler operator tooling. No new remote logging command or database credential access.

Use `--show`/`--mute` plus a short service alias map only where useful (`web`→`dashboard`, `postgres`→`db`). Reject unknown flags/services, missing values and invalid bounds before starting processes. Apply inclusion then exclusion consistently; selectors for display never stop a service. Do not copy the reference script's many synonymous flags.

## Milestone 1 — Reuse startup and expose local DB lifecycle

Add thin root entry points over the existing launcher and a small tooling-only Compose helper. Resolve paths from the repository, not an assumed current working directory. Reuse typed profiles/config and existing pnpm/Node execution conventions. Share compose file/service selection across up/log/status/stop; do not duplicate connection secrets or change `db:migrate`'s existing contract.

For local startup, preflight the selected mode, local database target, required configuration and listeners before unnecessary mutations; ensure only the known Compose service is running without forced recreation or volume changes. Prefer Compose's supported health wait to shell sleep loops. Then retain the current migration-journal check and auth/read readiness. Migrations, user admission and resets remain explicit setup steps; missing migrations produce the exact existing local setup instruction. No hidden migrations, reset/down-with-volumes, remote provisioning or infrastructure deployment. First image download and required Docker version are documented.

Validate Docker's selected endpoint/context is an approved local runtime, including normal local Docker Desktop/Colima endpoints. Do not let inherited `DOCKER_HOST`/context, `COMPOSE_FILE`/project selection or environment overrides point a supposedly local command at remote/unrelated resources. Preserve the existing Compose identity; fail actionable when ownership/target cannot be established. Missing Docker is irrelevant to cloud-dashboard mode.

Stopping the development loop stops only its owned application/log-reader children; PostgreSQL remains running and is stopped only by explicit `db:stop`. A failed log viewer stops only itself, not the application or DB. Do not kill unrelated listeners or processes, restart services to attach logging, or turn an output filter into a lifecycle operation.

**Gate:** help/invalid options are side-effect-free; local DB commands select the same service/data; cloud mode never touches Docker/PostgreSQL; startup uses existing profile/readiness/migration safeguards.

## Milestone 2 — Multiplexed output and independent log viewing

Keep one typed service registry for IDs, labels (`[DASH]`, `[API]`, `[AUTH]`, `[DB]`), file naming and valid profile membership, reused by launcher and viewer. Operational display/output bounds have one named tooling/config owner, not contracts or scattered numbers. Avoid a generic logging framework, event bus, daemon, socket server or web UI.

Capture/drain stdout and stderr from owned children, showing readable per-service lines and a startup banner with mode, actual URL/backend/data location and log directory. Preserve stderr severity, startup failures and child exit status. Critical supervisor errors remain visible even when a source is muted. Preserve useful stack/multiline output; do not strip diagnostic meaning or claim a total chronological order across processes. Any disabled child interactive menus must use supported flags/environment and must not break Wrangler/Vite readiness or HMR.

Provide the reference's small interactive controls only on a real TTY: numbered source toggles, show all, mute all, clear display, help and quit. Clear only the terminal, never stored logs. Non-TTY operation requires no raw keyboard mode, forced ANSI or input dependency; honor `NO_COLOR`/plain output and restore terminal settings on every exit. Muting affects display only: continue draining and recording other sources. Service selection and supervisor messages remain readable without color.

Write application output to ignored, restricted local files, separated by profile and run so old/cloud/local data cannot masquerade as current output. Print the resolved directory and selected run in the viewer; do not overwrite an active run or silently join unrelated runs. Use bounded recent-history reads, per-file/retained-run limits and explicit truncation/rotation notices. Limit unterminated lines/buffers and respect backpressure; disk-full/permission errors are visible and cannot turn into unhandled stream errors, unbounded memory or a falsely successful recorder. Preserve final partial lines and UTF-8 split across chunks. Flush owned streams after child pipes close or the bounded shutdown policy completes.

Prefer supported native tail/stream functionality or a maintained dependency already suitable for macOS/Linux, not a naive high-frequency `fs.watchFile` loop. Any custom following must handle bytes actually read, UTF-8 boundaries, partial lines, truncation/replacement and file-descriptor cleanup without duplicate/missing completed lines in the supported cases. Do not add a cross-platform tailing framework solely for this task; document actual OS support. PostgreSQL uses `docker compose logs`, not reads of its data files or a database client. Do not enable SQL statement/query-parameter logging by default.

Logs are private local developer artifacts, not telemetry. Do not add request bodies, passwords, cookies, authorization headers, `.dev.vars`, credential-bearing commands/URLs or environment dumps; reuse existing safe diagnostics/redaction where relevant without claiming regexes make arbitrary third-party output safe. Keep files out of Git, public assets, Sentry and automatic artifact upload. Strip terminal-control sequences from recorded/plain output without discarding meaningful text.

Preserve/verify owned-process-tree shutdown while plumbing pipes. An exited pnpm parent alone does not prove descendants stopped; a viewer also owns its tail/Compose-follow child. Keep bounded termination escalation, flush/release listeners and report the actual exit result. No broad `pkill`, invented cloud Sandbox supervisor, or a success message merely because a timer elapsed.

**Gate:** filtering/TTY/plain mode, independent viewing, bounded files and failure cleanup work without changing the application/backend behavior or cloud binding selection.

## Focused research and proof

Verify installed Node/pnpm/Compose versions and current official mechanisms: [Compose logs](https://docs.docker.com/reference/cli/docker/compose/logs/), [Compose up/health wait](https://docs.docker.com/reference/cli/docker/compose/up/), [Compose target selection](https://docs.docker.com/reference/cli/docker/compose/), [Node child processes](https://nodejs.org/api/child_process.html), and [Node streams](https://nodejs.org/api/stream.html). Prefer those facilities to recreating a watcher/supervisor. Record only implementation-relevant guarantees and macOS/Linux observations.

Use a few coherent tests rather than one test per requirement:

- Small fixture children plus temporary files prove stdout/stderr labels, filtering without stopping/drain loss, Unicode/partial lines, bounded retention, write failure and a viewer that does not launch applications. Verify no raw-mode/ANSI dependency when redirected and deterministic invalid-option rejection.
- Extend launcher/Compose tests for exact local selection, rejected remote overrides, failed DB health, application failure and Ctrl+C cleanup. A recording process port proves selected arguments, not real Docker or Cloudflare behavior. Check descendants and pending output, not just the parent PID.
- Reuse the real local auth/read smoke after `pnpm dev`: existing admitted user signs in, logs are observable in a second terminal, HMR still works, app/viewer cleanup succeeds and DB/data remain. Prove `db:logs` reads the actual local container and `db:stop` is non-destructive. Keep cloud-mode selection tests isolated; reuse its existing explicit smoke only when changed behavior requires it, with unavailable proof stated honestly.

Do not require SaaS credentials for ordinary checks, add public test endpoints, recreate full provider infrastructure, or turn this into a new browser suite. Do not collect real secrets in test artifacts.

## Verification, documentation and acceptance

Read actual root scripts; run focused tooling tests/typechecks, existing config/architecture/test-convention checks, `corepack pnpm docs:check`, then `corepack pnpm check`. Run real local process/DB evidence separately when its environment is required. Report blocked Docker/platform/cloud evidence, not a passing skip.

Update `docs/local-development.md` with one concise command/mode/data table, initial setup versus repeat launch, filter/keyboard help, log location/retention/privacy, local DB controls, cleanup behavior and troubleshooting. Link from root README and relevant task/scoped-agent context without duplicating commands everywhere. Do not advertise pending commands as working before verification.

- [ ] One existing launcher implements the local alias/startup and retains explicit cloud selection; completed/in-flight task records and frontend/auth/D1 behavior are unchanged.
- [ ] Local DB up/log/status/stop use the existing local Compose identity safely; no implicit migrations, destructive reset or remote target.
- [ ] Service-labelled, filtered output and optional TTY controls keep all owned streams drained; useful supervisor failures remain visible.
- [ ] Independent log viewing is read-only, bounded, profile/run-aware and works for application files and actual Compose DB logs with honest missing/cloud-source reporting.
- [ ] Secret hygiene, plain output, partial-line/UTF-8 handling, stream errors, retention and owned-child shutdown have focused proof without a new framework.
- [ ] Existing real local browser/backend smoke and DB persistence/cleanup remain valid; exact tests and OS/external limitations are reported.
- [ ] Verified commands have one concise documentation owner and root entry points; no unrelated task expansion or component styling changes.

Stop after the developer log/DB command loop works. Report reused/added script owners, command behavior, profile/Compose/run selection, file bounds/privacy, process and real DB/backend proof, exact checks and remaining limitations. No product UI changes, production access, remote DB observability rollout, service restarts menu, generic supervisor or repository-wide logging rewrite.
