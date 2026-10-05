# Testing architecture and conventions

This document owns durable testing conventions for `vibeeasy/platform`.

For naming, [`project-vocabulary.md`](project-vocabulary.md) is authoritative. Test fixtures that represent the VibeEasy-owned resource use **Project/project_id/prj_.../project-...** terminology. Application/app remains correct for executable generated software.

The testing goal is not to maximize test types or mocks. It is to make obvious:

```text
what boundary a test proves
where it belongs
what infrastructure it may use
what network/secrets it may access
how fixtures are isolated
which command runs it
```

Central rule:

> **Test at the lowest-cost, highest-fidelity boundary that proves the behavior. Make remote/provider tests explicit.**

Template activation and Project template selection use PostgreSQL integration tests. Fresh Testcontainers apply the committed Drizzle baseline, including its template bootstrap/trigger supplement, and subsequent migrations. The migration test verifies all current schema tables/columns, declared indexes and constraints, source-backup requirements and same-template activation. Project admission tests prove immutable template versions and Project selection. There is no dependency on the deleted pre-release migration journal or publication state.

Workspace unit tests cover internal source/template hydration, interrupted staging cleanup, checkout validation, deadline and local Git failure classification, frozen dependency installation, warm prepared-marker reuse, and fail-closed incompatible-marker preservation. Task 138 owns real-cloud proof after physical Sandbox destruction.
Real-cloud cold acceptance repeats fresh Project creation and physical Sandbox resets because one successful run does not prove intermittent reliability.

Sandbox adapter tests also cover provider admission backoff within one deadline and observational reconciliation after interrupted or disconnected ensure calls. These local tests prove VibeEasy's handling of the provider error contract; they do not replace the fresh-Project cloud reliability run in Task 141.

`corepack pnpm check` includes `corepack pnpm test:starter:live-d1`, a localhost integration proof for the pinned starter toolchain. It copies the starter to a temporary checkout, applies Wrangler local migrations against an isolated persist root, starts Vite, writes through the application's `env.DB`, stops the server, applies a second migration, and verifies a fresh Vite process sees both the new schema and retained row. It needs permission to bind localhost and cleans the temporary checkout after the run. The ordinary gate also uses the starter workerd test and WorkspaceManager ordering tests.

Local D1 CLI fixtures explicitly set `WRANGLER_SEND_METRICS=false` for child Wrangler processes. This is the pinned CLI telemetry switch; disabling it prevents telemetry delivery and agent-skill inspection from extending otherwise completed local commands or introducing public-network dependence. SQL/export, persistence and subprocess deadlines remain unchanged.

The former snapshot cold-start suite is superseded by Task 138. Real-cloud acceptance must destroy physical compute and prove reconstruction from the current DirectoryBackup/R2 checkpoint. The native ProjectSandbox logical Project identity remains stable across disposable physical replacement; local files and managed roles must be reconstructed from durable source and checkpoint metadata. Task 193 owns native real-cloud recovery acceptance.

## Repository task scheduling

pnpm remains the package manager; Turbo is the outer scheduler. Root `typecheck`, `test`, `build` and `check` delegate to the graph in `turbo.json`. Package checks retain dependency-first ordering. Root tooling typechecks wait for all workspace typechecks. Starter workerd tests are independently schedulable; root tests wait for all package lanes and the starter. The repository validation tail (live local D1, conventions, architecture, lint, docs, config and Sandbox version checks) waits for tests, typechecks and the dashboard production build. No application build is required just to import workspace TypeScript source.

The shared outer budget is two tasks. This limits admitted package jobs; ordinary Node/jsdom Vitest invocations additionally share a two-worker inner budget. Auth and Platform aggregates are commandless Turbo `test:lanes` nodes whose unit, PostgreSQL and Worker tasks are admitted independently. Other packages retain their `test` commands through the same aggregate. Workers/workerd concurrency is bounded by the shared Worker policy. Native Docker, public egress, browser/OAuth-host, local LLM and real-cloud acceptance remain explicit commands outside this graph. Their execution cannot be substituted by a cache hit.

Auth identity integration uses fresh PostgreSQL with the current identity-only generated schema and baseline. It proves admitted signup, signin/session/logout, admission recovery and absence of retired Better Auth OAuth/JWT endpoints; dashboard and OAuth browser journeys still exercise real human sessions.

Auth's `test:worker` lane exercises the actual pinned OAuthAuthorizationServer with real workerd KV and cryptography, separately from PostgreSQL integration. External CIMD response bytes are substituted by a bounded fixture outbound service; unexpected egress (including JWKS) fails. A separate compatibility-negative configuration proves missing `global_fetch_strictly_public` disables advertisement and rejects lookup before egress. This lane is included in the ordinary deterministic gate; it is local provider-library evidence, not real-cloud or hosted ChatGPT acceptance.

All tasks use `cache: false`, including ordinary tests and builds. Generated Wrangler configurations, Auth UI fidelity checks, root/shared source imports and dashboard route generation need audited input/output ownership before cache enablement. No remote cache is configured and no provider secrets are forwarded or hashed. Strict environment passthrough is limited to CI, local Docker/Testcontainers selection and metrics controls. This is the final conservative cache policy: execution itself is evidence for runtime, PostgreSQL, native, egress and browser/provider lanes. Pure builds/typechecks also remain uncached until their cross-package/generated inputs, output ownership and environment hashing have a separate audit. No task is currently eligible for cache replay.

Use `corepack pnpm check --dry=json` for discovery and `corepack pnpm check --summarize` for actual timings/outcomes. Summaries under ignored `.turbo/runs/` distinguish executed commands from commandless dependency nodes (for example UI has no test script). Filtering and concurrency overrides are documented in [local development](local-development.md).

### Command graph and isolated acceptance

| Command | Graph / resource class | Prerequisites |
| --- | --- | --- |
| `check` | All typechecks + deterministic tests + dashboard build, then live D1 and static checks | Installed dependencies, local Docker; no public network |
| `typecheck` | Dependency-first workspace types, then tooling types | Installed dependencies |
| `build` | Workspace build scripts | Installed dependencies |
| `test` | Package lanes + starter workerd, then root structural tests | Local PostgreSQL Docker fixtures |
| `test:packages` | Auth/Platform unit + PostgreSQL and other package/app tests, then root structural tests; no workerd tests | Local PostgreSQL Docker fixtures |
| `test:unit` | Auth/Platform named unit tasks and dependency package tests | Installed dependencies |
| `test:integration` | Auth/Platform PostgreSQL tasks and dependency package tests | Local Docker |
| `test:worker` | Platform direct Workers + CLI runtime + starter workerd | Local workerd; no PostgreSQL setup |
| `test:native` | Foundation + DB/fencing Turbo tasks, one at a time | Pinned prebuilt image + Docker + offline store; serial native files |
| `test:native:foundation` | Platform `test:runtime:sandbox:foundation` | Native Docker only; no PostgreSQL/Testcontainers |
| `test:native:db` | Platform `test:runtime:sandbox:db` | Native Docker + real PostgreSQL/Testcontainers migrations |
| `test:egress` | Platform `test:runtime:sandbox:egress` through Turbo | Pinned image + Docker + public HTTPS; no PostgreSQL |
| `test:cloud` | Cloud runner → explicit credential/config preflight → provider acceptance | Dedicated provider credentials; external and uncached |
| `test:auth:browser` / `test:dashboard:local` | Owned Playwright/Auth/PostgreSQL journeys | Docker + installed Chromium; outside default checks |

All graph entries are uncached. Native and egress aliases resolve the same owned fixtures as the existing package commands. `test:packages:run` reuses root tests without importing the default aggregate's workerd prerequisites. CI preparation remains manual-only: checks/types/builds, package/PostgreSQL tests, Worker/local-D1 fixtures and native Docker use separate jobs, with summaries/logs uploaded even on failure. No PR, push, egress, cloud, model, deployment or resource-retirement trigger is enabled. Hosted CI validation is deferred by operator instruction; its two-task package/Worker caps are conservative candidates, not measured hosted-runner claims. The native job admits one outer task and serial files because they share Docker capacity. Developer `check` retains two admitted tasks with useful overlap; native overlap acceptance uses a separate explicit invocation, so its resource costs are additional to the default budget.

A fresh acceptance run uses `--summarize`, zero retries and execution of every task. Keep failure samples and their phase; do not rerun unchanged failures until green. Task 206 owns the repeated-run evidence and process/RSS/load measurements; static policy ceilings do not establish observed totals. The single owned-Project native remediation journey reuses the standalone semantic restart and cancellation mechanism assertions, combines ordinary conflict preservation, actual unknown command observation at preparation/checkpoint consumers, revoked-token rejection and final source usability. Deployed source recovery and incident causality remain separate provider obligations.

Lease-release proofs distinguish a caller attempting release from the coordinator accepting it. Coordinator fixtures must represent admitted effects before simulating lost provider work; an exception or public unknown-outcome code alone is not settlement evidence. Direct workerd tests verify release refusal and persistence, and the native DB lane verifies actual receiver admission, expired ownership, settled rejection, unknown commands and source/checkpoint behavior.

Project queue cancellation has pure FIFO/deadline/race tests, real Durable Object storage/eviction tests, and Node-driven loopback HTTP/MCP disconnect tests against the pinned workerd. The loopback fixture bundles the production admission helper and coordinator, with test-only inspection routes and no provider or database access. It uses a direct workerd socket to exclude the development proxy from incoming signal behavior, observes the queued ticket before disconnect, and asserts cancellation, holder preservation, later admission and no abandoned action. Cancellation cleanup uses the production `waitUntil` capability; an unrelated diagnostic/background promise must not keep a broken fixture alive. This fixture belongs to the existing `test:worker:cli` Node runtime lane, alongside local D1. Condition polling observes durable state; test deadlines and retries are unchanged.

The loopback fixture also exercises admitted DO-to-DO RPC after a socket reset, with a controlled receiver barrier and a finite stuck-fixture timer. The initiating Worker adds no `waitUntil` lifetime extension. It checks successful settlement and source advance, settled application failure with clean release, and unknown provider outcome with durable effects and release refusal. These short local assertions prove settlement continuity, not natural idle eviction or the provider's full protection window. Existing explicit DO eviction and native inactivity proofs cover persisted fencing and finite helper cleanup separately. Automatic RPC span visibility requires explicit development Cloudflare tracing acceptance; local configuration tests alone do not establish hosted visibility.

Project admission integration tests use real PostgreSQL and an explicit admission barrier. They verify the initial client is closed before waiting, a terminated/non-queryable client cannot poison admitted work, current membership/archive changes prevent runtime access, identity mismatch fails closed, post-admission connection failure releases a clean lease, and a checkpoint finalized while queued is selected fresh. Existing editing/source/checkpoint integration cases exercise the admitted algorithms; the native source-preservation journey also traverses the fresh-scope admission service with real Project authorization, coordination and source I/O. MCP transport lifecycle tests keep started tools unsettled across EOF, cancellation and stream failure and prove their scopes close only after application work settles.

### Investigating native failures

Apply the [timeout investigation policy](#11-async-behavior-timeout-failures-and-flake-policy) below. Native diagnostics additionally distinguish admission, launch, helper acknowledgement, input pumping, output drain, process exit and cleanup. Use the existing test-only phase observer with fixed names and safe state flags; exclude source, argv, credentials and raw provider bodies. Observers must preserve stream consumption, signals, ownership and assertions, and be restored in cleanup. Save the failed invocation and receipt-verified owned-resource cleanup result.

Check the fixture's claimed failure point against the pinned SDK and official API:

- [Files](https://developers.cloudflare.com/sandbox/reference/files/) opens a destination before consuming a stream, so a stream failure can leave partial effects. Enqueuing bytes and immediately erroring a ReadableStream [resets its queue](https://streams.spec.whatwg.org/#readable-stream-default-controller-error); it does not prove interruption after transfer. The interrupted-write fixture uses pull-driven delivery without prefetch and requires the first SDK stdin write before its second read fails.
- [DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/) uses a verified replacement protocol. A lost-response injection must first observe the real operation complete, retain production admission/settlement behavior and then lose its return. Inspect coordinator state before and after relevant operations rather than attributing an already-set recycle flag to the last call. Neither an RPC rejection nor the outer test timeout proves helper exit or absence of side effects.

Replacement fixtures must release their finite compute keepalive before deliberate destruction and assert a clean coordinator boundary before injecting restore-response loss. Destruction racing an admitted keepalive exercises interruption fencing and may legitimately request recycle; that is a different condition. The native fixture proves this separately with a controlled barrier around actual destruction and the real alarm/admission path. [Alarm deletion](https://developers.cloudflare.com/durable-objects/api/alarms/#deletealarm) unsets a scheduled alarm; do not treat it or a sleep as proof that an already-admitted effect has settled, or clear a recycle flag to make a restore test pass.

Source-backup fixtures retain each complete callback, exact R2 cleanup and physical destruction as one owned continuation. Vitest cancellation blocks later fixture-native admission; it does not cancel or settle an already-admitted RPC. The file's settlement hook drains those continuations before the imported lease cleanup. If that hook expires, subsequent fixture admission stays closed while work remains outstanding. Fault decorators use the production DirectoryBackup instance and bounded native commands, preserving helper-exit tracking; decorators are restored only after `perform` settles. Fixed-label phase observations do not change operation deadlines. Run diagnosis with `--disableConsoleIntercept` when the pinned Workers plugin does not forward intercepted console messages.

Compound native template proofs separate interrupted cold materialization, warm source preservation, repeated exact-SHA materialization, inspected commit loss with an explicit retry, and inspected promotion loss without replay into independent owned cases. Each keeps the existing 30-second test and operation budgets; splitting the journeys retains their real native assertions without increasing a global clock or changing file scheduling.

Rejected-source retention proof uses an explicit earlier ready receipt, its exact object identity and verified bytes, plus proof that the rejected operation never called the SDK backup method. A file-wide bucket-prefix snapshot is not an ownership assertion: storage is shared by tests within a file, and another test's delayed cleanup can legitimately change it.

Record unknowns and failed gates in the owning task. An isolated pass is evidence about that condition, not the earlier root cause or a passing aggregate. A newly added happy-path test passing does not waive existing failures in a required suite, and an unfinished native gate must not be reported as task completion.

## Shared ordinary Vitest policy

[`vitest.shared.ts`](../vitest.shared.ts) owns ordinary Node/jsdom defaults. Contracts, Config, DB, Dispatch, Auth unit/integration, Platform unit/integration, dashboard and root configs compose it with `mergeConfig`; package scripts select explicit configs. Keep test selectors, aliases, setup and provider fixtures in the owning config. The shared policy intentionally contains no setup/global-setup arrays, so composition cannot duplicate fixture lifecycle. The reporter stays on the invocation root; dashboard inline projects inherit the shared test policy through `extends: true`.

Ordinary invocations use the forks pool, at most two workers, parallel files, isolated test files, cleared mock calls and restored spies before each test, zero retries and the default reporter with unsuppressed failure diagnostics. The deterministic deadlines remain 5 seconds per test, 10 seconds per hook and 10 seconds for teardown. Individual tests may retain existing explicit budgets for the mechanism they prove; do not raise whole-suite deadlines to compensate for load.

The two-worker budget applies across the dashboard's Node and jsdom projects, not separately to each. Combined with Turbo's two admitted tasks it bounds an ordinary Node/jsdom cohort to four workers while retaining file/task overlap. One-file DB/Dispatch suites naturally use one worker. Auth's PostgreSQL integration config retains its existing serial files because its database fixture is a distinct resource class. Platform's PostgreSQL integration stays in its own config with its owned Testcontainers global setup and the ordinary two-worker ceiling; pure unit configs have no database setup.

Choose a different ordinary worker budget only with measured file counts, runtime/resource costs and overlapped evidence. Runtime/workerd, native Docker and external acceptance retain their mechanism-specific configs and budgets; those lanes must not inherit Node pool settings for uniformity. The broader runtime/native architecture and repeated reliability gate remain separate tasks. Measurements and exact before/after discovery evidence live in [Task 203](../tasks/203-shared-vitest-policy.md).

## Worker and integration lane ownership

[`vitest.worker.shared.ts`](../vitest.worker.shared.ts) reuses ordinary isolation, mock hygiene, zero retries and short deadlines without selecting the Node pool. The Workers plugin owns that pool. Direct Worker lanes admit at most two isolated workerd processes with parallel files; Platform retains its existing 30-second runtime test budget and starter retains the ordinary deadline. With two outer tasks, two simultaneous direct Worker lanes can admit four workerd processes. Node-driven Wrangler CLI tests are a separate visible task: each synchronous CLI child settles before the next starts. They use plain Vitest and no PostgreSQL setup. This is a test-runner policy, not deployed RuntimeConfig or an environment knob.

Every Auth/Platform test has one selector owner; the root resource-ownership regression rejects omissions and duplicate discovery. Support files are fixture code, not tests.

| Resource class | Owned selectors | Setup / command |
| --- | --- | --- |
| Auth Node | `apps/auth/tests/**/*.test.ts`, excluding integration | Shared Node policy; `test:unit` |
| Auth PostgreSQL | `apps/auth/tests/**/*.integration.test.ts` | Auth Testcontainers migrations; `test:integration`; serial files share Auth state |
| Platform Node | `apps/platform/src/**/*.test.ts` | Shared Node policy; `test:unit`; includes fake Browser Run adapter tests |
| Platform PostgreSQL | `apps/platform/tests/integration/**/*.integration.test.ts`, excluding OAuth browser | Platform Testcontainers migrations; `test:integration`; every selected file consumes `databaseUrl` |
| Platform direct Worker | `apps/platform/tests/runtime/*.runtime.test.ts` | Workers plugin, no DB global setup; `test:worker`; DO eviction/storage, R2 and Worker routing |
| Platform Node-driven runtime | `apps/platform/tests/runtime-node/*.runtime.test.ts` | Plain Node driving pinned Wrangler local D1 and actual workerd HTTP cancellation; no DB global setup; `test:worker:cli` |
| Browser-backed | `apps/platform/tests/integration/oauth-browser.integration.test.ts` | PostgreSQL plus owned Playwright browser; explicit root `test:auth:browser` |
| Native foundation | Native cancellation, development-db, io, network, project-sandbox and source-backups files | Native container setup only; serial files, offline image, receipt-owned cleanup |
| Native DB/fencing | Native lease-settlement and stale-caller files, including the real source/D1/PostgreSQL checkpoint journey | Same native fixture plus real PostgreSQL migrations; serial files |
| External egress | `apps/platform/tests/runtime/native-egress/*.runtime.test.ts` | Explicit egress config, Docker setup only; no inherited PostgreSQL |
| External cloud | `tests/cloud/**/*.cloud.test.ts` | Explicit cloud preflight/provider fixture; outside ordinary package selectors |

Root `test:worker` schedules Platform direct/CLI lanes and starter D1 runtime independently through Turbo. Root `test:unit` and `test:integration` select Auth/Platform's named lanes; other cheap packages remain under their package `test` aggregate. Package-local Auth/Platform `test` uses the same Turbo aggregate and outer budget. Platform `test:runtime` remains an alias for direct `test:worker`. Default `test`/`check` include all deterministic lanes; no test logic, deadline or retry semantics change when a file moves.

Cloudflare's [integration harness](https://developers.cloudflare.com/workers/testing/test-harness/) runs production build output from a Node runner. It is appropriate for whole-Worker journeys, not a mechanical replacement for direct DO/R2/D1 internals or PostgreSQL application-service integration. Current runtime suites retain the plugin and exact APIs they exercise. Production-build/hosted journey adoption remains with Task 193 acceptance. Current [isolation guidance](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/) describes per-file storage and parallel workerd execution; pinned implementation and measured process costs are recorded in Task 204.

## 1. Test tiers

### Unit

Purpose:

```text
pure/domain/application logic
small transport mapping/validation
canonical error/result behavior
provider adapter logic provable with deterministic local inputs
```

Convention:

```text
*.test.ts
```

Rules:

```text
no PostgreSQL/Testcontainers
no real provider/network access
no browser
no workerd unless runtime semantics are actually under test
```

Use small explicit fakes for narrow VibeEasy-owned ports. Do not mock internal business logic merely to make the test look isolated.

### Local integration

Purpose:

```text
application service + real PostgreSQL
multiple local modules working together
OAuth/database behavior
whole-Worker HTTP integration when that boundary matters
```

Convention:

```text
*.integration.test.ts
```

Platform integration suites live under:

```text
apps/platform/tests/integration/
```

Use real PostgreSQL through Testcontainers for database-backed integration. Apply the committed baseline to an empty database; subsequent schema changes add migrations to this new history. Never reuse a persistent database carrying the deleted pre-release journal as an integration fixture.

Do not contact real GitHub/Cloudflare/Neon/provider APIs from ordinary integration tests.

### Local LLM agent acceptance (explicit only)

`corepack pnpm test:llm:mcp:local` runs `tests/llm-mcp/*.llm.test.ts`
through `vitest.llm-mcp.config.ts`. It requires developer-installed llama.cpp/llama-server,
an explicitly supplied Qwen3 4B Instruct 2507 Q4_K_M GGUF, and Docker/Testcontainers.
It is excluded from ordinary `test`, `check`, and CI. Ordinary checks typecheck
the harness and run its deterministic parser/lifecycle tests and real local
Auth/OAuth/MCP fixture integration test without llama.cpp or model weights.

The model chooses custom functions through llama.cpp's documented
`/v1/chat/completions` API. The official MCP client discovers the real descriptions
and input schemas and executes the model's structured calls over localhost HTTP
with real Auth-issued OAuth credentials kept in memory. Transport aliases replace
`.` with `_`, reject collisions, and map back to exact MCP identities. This
measures model tool use. OAuth-host interoperability is a separate MCP Inspector
acceptance tier.

Owned localhost Auth/Platform listeners and migrated disposable PostgreSQL isolate
the run. Project rows use the established read-fixture seed pattern; provisioning
is outside this proof. Only the unused Sandbox import boundary is substituted.
A separate deterministic client and PostgreSQL verify list, name-to-public-ID
search/inspect, a DB-only rename with a real write-scoped token, and a denied
rename with unchanged state. Final model prose is never correctness proof.

Function definitions use actual MCP discovery, with no test-only description hints.
The default `focused` profile includes actual server instructions. The explicit
`--profile no-instructions` variant omits them. `--profile discovery` exposes the
broader discovered `projects.*` catalog without instructions; execution remains
confined to the scenario's safe operations and rejects any other choice before
provider access. This diagnostic records discovery weaknesses for Task 178.

The serial multi-turn loop appends the exact assistant call message and one
bounded real result per tool-call ID. It prefers structured content and preserves
canonical errors. Malformed calls/JSON, unknown aliases, invented fields, missing
calls, repeated denied mutations, truncated inference and mismatched real HTTP
calls fail without repair or semantic retries. An eight-call budget is enforced
before execution, with at most nine inference turns and one three-minute absolute
scenario deadline. Responses are bounded during reading to 2 MiB; requests/history
and each model-visible tool result are bounded to 128 KiB.

The local tooling constants belong to `tests/llm-mcp/config.ts`, including an
8192-token owned load context and 2048 output tokens. Each run owns one
loopback-only child on a dynamically chosen port; it polls `/health` within a
two-minute load budget, then proves a synthetic structured call and second-turn
tool result before starting the product fixture. Logs retain at most 16 KiB while
draining; failures report safe categories rather than arbitrary server text.
Cleanup sends SIGTERM to the exact child, waits five seconds, then escalates to
SIGKILL only for that child and verifies exit. It never reuses or kills a
developer-owned server. Interrupted startup/probe is cancelled; in-flight Vitest
scenarios settle within their absolute deadline before teardown. No inference
retry, daemon, model download or global lifecycle lock exists.
Safe output reports runtime version, model basename/hash, template handler when
reported, machine/context, tool names, inference metrics and durations. It omits
credentials, arguments, tool output, model prose and hidden reasoning. Missing
prerequisites fail preflight and are not passes. See
[local setup and cleanup](local-development.md#local-llm-mcp-acceptance).

### Reference MCP OAuth host acceptance (explicit only)

`corepack pnpm test:mcp:oauth-host` currently runs pinned official MCP Inspector 2.9.0
against canonical deployed development Auth/MCP. Inspector #2517 is fixed on `v2/main`
by merged PR #2572, but 2.9.0 predates that fix; keep this pin until the first tagged
supported release containing #2572 is verified. It is excluded from ordinary
checks and unattended CI. A dedicated admitted account and browser sign-in/consent
are required; absent prerequisites or denied authorization are failures, never
passing skips. No local LLM or injected bearer token is involved.

Each run proves an empty isolated OAuth store and an auth-required negative
preflight, completes Inspector-managed browser/loopback OAuth, then validates
stored-auth-only initialization, tools/list and canonical structured projects.list.
A later use-stored-auth call checks Inspector's reuse/refresh path without
claiming an independently observed refresh grant. Inspector 2.9.0's listing and
use-stored-auth helpers miss issuer-scoped tokens; the native stored-auth-only
path passed in development, while the full gate fails explicitly. Upstream PR
#2572 fixes those helpers and is merged, so Task 184 now waits only for a tagged
supported Inspector release containing that fix, after which the same gate is rerun. Empty Project lists are valid;
this read acceptance does not create destructive fixtures or assert account
membership through a second database path.

OAuth state, installed-client configuration and the encrypted file secret store
are isolated from developer configuration/keychain. Child time and output bounds,
signal handling and owned-directory cleanup prevent unbounded collection or
credential artifacts. Raw diagnostics, signed URLs and Project content are not
logged. Deterministic tests prove parser rejection, phase order, isolation and
cleanup after interrupted/failed authorization or reuse, without external access;
these are runner evidence, not real OAuth interoperability. See
[setup and limits](local-development.md#reference-mcp-oauth-host-acceptance).

### Cloudflare runtime

The Platform runtime lane includes actual local Workflow instances in addition
to Durable Objects. Isolated test-only Workflow classes execute real steps and
controlled retries, proving duplicate/concurrent create convergence, lost-create
response inspection, named-step restart cache reuse, termination races and
absent-state handling. Fault decorators lose responses only after the real
effect. Each fixture deletes its exact instance and disposes its introspector;
no public network or database is required. Deleting retained state tests absence
handling, not elapsed provider retention or cloud scheduling. Parameters and
status use the production control module; no mock create/get substitutes for
runtime identity semantics. Configuration projection and pure identity/payload
checks run in their existing deterministic lanes.

Purpose:

```text
workerd-specific behavior
Durable Objects
Worker bindings/runtime APIs
host/routing/runtime behavior a Node test cannot prove faithfully
```

Convention:

```text
*.runtime.test.ts
```

Use `@cloudflare/vitest-plugin` under the owning application runtime test directory.

Do not move ordinary application logic to runtime tests solely because production happens to run on Cloudflare.

Source-backup foundation tests use real DO storage and local R2 for receipt failure injection and gateway grant isolation, plus real PostgreSQL for immutable source metadata and constraints. The explicit native foundation lane additionally exercises the pinned DirectoryBackup/shim archive, integrity, abort/binding failures, DO restart, multipart interruption and lost-return reconciliation. It runs with native internet disabled; simulated callbacks in receipt tests prove only VibeEasy state transitions, not archive/provider mechanics. The development bucket lifecycle is verified separately with a read-only provider inspection. Native source-runtime proof additionally uses real local Git to commit dirty source, retain unchanged clean HEAD, reject/delete artifacts after dirty/HEAD mutation, preserve Git history and source through physical compute replacement, inspect a lost restore response, reject existing targets and retain failed-validation source. Pinned shim protocol acknowledgement injection proves cancellation before replacement leaves the target unchanged and cancellation after verification acknowledgement completes replacement. Local Docker proof restores the runtime-created Project root and checks that an image-layer tooling target fails with EXDEV unchanged. Fixtures create their Project roots explicitly; passive observation tests retain cold compute. Native hydration proof runs the authoritative WorkspaceManager with GitHub policy access throwing, checks exact checkpoint restore and remote-free local Git after physical replacement, and preserves active dirty source. PostgreSQL tests cover repository-free operations, lease-time source selection and invalid checkpoint rejection. Service edit and bounded-read suites use this integration lane with real PostgreSQL rather than handwritten query doubles. Real-cloud recovery remains a later acceptance gate.

### Provider contract

Purpose:

```text
prove one narrow external-provider behavior that mocks/local runtime cannot establish
```

Potential convention:

```text
*.provider.test.ts
```

Provider tests are explicit and opt-in. They are not normal `pnpm check` work.

`corepack pnpm test:provider:d1` is the focused production-D1 contract gate. It uses the existing Doppler `test` credential/account loader, fails preflight for missing or production configuration, and creates one Project-owned `-test` D1 through the actual adapter/service and an isolated PostgreSQL Testcontainer. Its private creation receipt is retained while the product create response is deliberately discarded. It proves concurrent first creates, exact-name recovery, duplicate-name rejection, partial-filter semantics, exact UUID/configuration and a query. Private receipts remain outside the disposable database on unresolved failure, and fixture requests have a ten-second ceiling within the existing sixty-second proof budget. Teardown validates the receipt-owned UUID/name, deletes that exact database and verifies absence before removing local ownership records; it never selects cleanup targets by inventory/name. The explicit fixture has a 60-second test budget, retry zero, and stays outside deterministic lanes. Local integration separately proves concurrent claims, real PostgreSQL persistence rejection, identity/configuration conflicts and restrictive cleanup ownership; its narrow provider fault seam is not cloud evidence.

Use them only when a focused provider contract adds evidence beyond the broader real-cloud acceptance suite.

### Real-cloud acceptance

Purpose:

```text
prove the deployed VibeEasy product across public interfaces and real providers
```

Convention:

```text
*.cloud.test.ts
```

Placement:

```text
tests/cloud/
```

The public journey is black-box. Privileged provider/database helpers are fixture/operator code only; they may not substitute for product behavior.

Owned OAuth fixture identities are recorded before admission/signup/client registration can fail, so failure cleanup retains the exact test identity. Native development-D1 recovery acceptance checks the actual account, container application scheduling policy and `PROJECT_SANDBOX` namespace binding before creating fixtures. The existing D1 recovery suite repeats three physical replacements of one owned logical Project, checks the ready PostgreSQL source/snapshot pair against immutable source-backup metadata and the exact R2 object, verifies discarded dirty source/D1 rows and runs semantics, source reads, typecheck/build and real preview after each replacement. This is a bounded regression sample; it does not prove DO-only interruption, lost RPC response or historical incident causality.

The real-cloud OAuth fixture registers a public client through Cloudflare `/oauth/register`, then uses the official MCP SDK for discovery, S256 PKCE, state and token exchange. Chromium submits the real sign-in form through Enter in the password field and the provider-bound consent form; it verifies the Secure HttpOnly consent binding and its consumption before returning the owned callback to the SDK. Only human session cookies enter the REST/session checks. An explicit local OAuth browser case exercises this same fixture against the real Auth Worker, KV and PostgreSQL before deployment. Cloud discovery assertions use the Auth-origin issuer and Platform's path-specific `/.well-known/oauth-protected-resource/mcp`; no JWKS endpoint is expected. Synthetic DCR and local CIMD evidence do not replace fresh hosted ChatGPT acceptance.

ProjectMaintenance workerd tests prove retirement-only deadlines, deferred physical vetoes without epoch coverage, captured-epoch races and same-intent replay across lost responses/eviction. Checkpoint integration uses real PostgreSQL and proves the pre-quiescence veto never prepares, captures or restarts managed roles. The cloud preview/HMR suite observes an open socket across the retirement/retry window without HTTP activity postponing it, checks that no checkpoint was created, then verifies HTTP assets, interactive admission and a source hot update. This bounded sample does not promise zero-loss durability.

The separate development process-lifecycle suite runs two sequential fresh owned
Projects and stops on the first failure, including cleanup. Each journey proves
cold preview readiness, one physical replacement, semantic-role restart, and one
checkpoint with a changed dev-role token and resumed preview. Independent source-backup/R2,
PostgreSQL and bounded private R2 inspection verify the exact source/snapshot pair
and the synthetic D1 marker. The shipped image's private identity helper exercises
controlled exit/zombie/PID-reuse observations; this is decision-path evidence, not
an observed kernel-race frequency or historical root-cause claim. Uncertain
checkpoints are inspected without replay. Compute and recorded source/snapshot object absence must be
verified before durable ownership cleanup. This narrow suite does not execute the
three-cycle recovery or inactivity acceptance.

## 2. Project-native fixture semantics

Any fixture representing the VibeEasy-owned resource uses Project terminology:

```text
project_id
prj_...
Project fixture
Project repository
Project workspace
Project deployment
```

Managed Project source repository fixtures follow the canonical naming helpers/conventions (`project-<Project token>`), not legacy `app-*` Project names.

The source checkout fixture root is:

```text
/workspace/project
```

Tests should use the canonical `PROJECT_DIR` constant/path contract where applicable rather than embedding `/workspace/project`.

Project coordination fixtures use `ProjectCoordinator` / `PROJECT_COORDINATOR`.

Do not rename true application fixtures such as a React/Hono/Vite generated application, application process, application HTTP response, or Workers-for-Platforms User Worker merely because the Project domain changed names.

## 3. Repository placement

Prefer colocated unit tests where practical.

Non-colocated tiers use plural `tests/`:

```text
apps/platform/
├── src/
│   └── ...foo.test.ts
└── tests/
    ├── integration/
    └── runtime/

tests/
├── cloud/
└── root-focused tests
```

Support code belongs beside the tier/domain that owns it rather than generic root dumping grounds.

Avoid generic:

```text
tests/helpers/
tests/utils/
test-utils.ts
```

unless there is a real cross-suite ownership case.

## 4. File naming

Use `.test.ts` consistently; JSX-based UI tests use `.test.tsx` under the explicit DOM test configuration described in [Control-panel tests](#control-panel-tests).

Tier suffixes:

```text
foo.test.ts
foo.integration.test.ts
foo.runtime.test.ts
foo.provider.test.ts
foo.cloud.test.ts
```

Describe behavior/outcome, not private method names, when a user/domain concept is clearer.

## 5. Library ownership

Use the smallest established tool matching the boundary:

```text
Vitest
@cloudflare/vitest-plugin
wrangler/createTestHarness where whole Worker behavior is needed
@testcontainers/postgresql
Playwright for browser-visible behavior
Official MCP TypeScript SDK
Octokit/official provider SDK where direct provider proof is required
MSW/@msw/cloudflare when deterministic outbound interception is required
```

Do not add overlapping test/mocking frameworks without a concrete unmet need.

## 6. Network policy

`corepack pnpm check` must be deterministic with respect to external SaaS availability.

Ordinary local/CI tiers must not call:

```text
DirectoryBackup/R2
Cloudflare remote API
Neon remote control/data plane
OpenAI/Anthropic/Google model APIs
arbitrary internet services
```

Real network/provider access belongs only to explicit provider/cloud acceptance commands with typed configuration/preflight.

If a command promises real provider acceptance, missing required configuration is a failing preflight—not a passing skip disguised as success.

## 7. Secrets and configuration

Keep domains separate:

```text
Local Worker runtime
  apps/auth/.dev.vars
  apps/platform/.dev.vars

Ordinary unit/integration/runtime tests
  deterministic dummy bindings/config; no provider-secret dotenv

Real-cloud acceptance
  .env.cloud locally / CI secret injection

Deployed Worker
  Cloudflare secret/binding/var management
```

Do not create a family of `.env.test` / `.env.integration` / `.env.runtime` secret conventions.

Remote/provider suites use one typed config loader; do not scatter raw `process.env` reads through fixtures/tests.

Never commit credentials, cookies, DB URLs with passwords, private keys, provider tokens, `.dev.vars`, `.env.cloud`, or generated secrets.

## 8. Fakes vs real dependencies

Rule:

> **Mock at a narrow boundary VibeEasy owns; use the real dependency when that dependency's behavior is the thing under test.**

Examples:

```text
application-service unit test
  → fake narrow WorkspaceRuntime

PostgreSQL integration
  → real PostgreSQL Testcontainer

Worker runtime
  → real workerd binding/DO semantics

provider contract/cloud acceptance
  → real provider
```

Do not mock PostgreSQL/Drizzle for behavior whose correctness depends on transaction/constraint/isolation/query semantics.

Do not call real providers from a unit test merely because the adapter makes it easy.

## 9. PostgreSQL integration isolation

Missing-file regression coverage uses the real native descriptor-pinned read,
ProjectCoordinator storage and PostgreSQL authorization. Both a missing read
and an edit of a missing file must return `workspace.file_not_found`, release
the lease, preserve the physical generation and admit the next operation
immediately. A separate integration case keeps runtime exceptions outside the
settled absence path, even when their public code resembles a not-found error.

Workerd coverage proves that queue epochs survive eviction, reject callers from
before state recovery, preserve monotonic lease/source generations and isolate
Projects. Helper coverage proves a cancelled queued caller cannot run its action.


A suite may reuse one PostgreSQL Testcontainer for efficiency, but test data is not shared state.

Each test owns unique Project/user/deployment/etc. rows and must not depend on execution order.

Prefer unique fixture IDs/names and scoped cleanup rather than global truncate/reset patterns that make parallel tests fragile.

Migrations come from the committed migration directory.

The canonical schema uses `projects` / `project_id`; tests must not recreate legacy `apps` / `app_id` Project persistence.

## 10. Runtime isolation

Cloudflare runtime tests use the Workers Vitest isolation/storage model.

Use non-sensitive test bindings.

When testing Project workspace coordination, use the canonical `PROJECT_COORDINATOR` / `ProjectCoordinator` contract.

When testing Project source/runtime paths, use `/workspace/project`.

## 11. Async behavior, timeout failures and flake policy

Do not use arbitrary sleeps when a condition can be observed.

Prefer:

```text
expect.poll
Playwright web-first assertions / auto-waiting
provider-specific bounded polling
real readiness/status events/endpoints
phase-specific completion signals
```

A timeout is a **safety bound**, not synchronization logic and not a diagnosis.

### Timeout failure policy — investigate before changing any timeout

**Changing a timeout is not a first-line fix.** A test timing out means only that one clock expired before an expected condition completed. It does not establish whether the cause is a product defect, deadlock, race, leaked resource, wrong readiness condition, fixture/setup problem, machine contention, provider latency, test-observation bug, or a genuinely undersized bound.

When a timeout fails, keep the original bound while investigating and identify **which clock actually expired**:

```text
product/runtime operation deadline
test assertion / observation timeout
fixture setup or teardown timeout
whole-test / hook timeout
provider/SDK request timeout
outer suite / process deadline
```

Do not treat these as interchangeable. In particular:

```text
raising a Vitest testTimeout
≠ fixing a product operation that is stuck

raising a Playwright test timeout
≠ improving browser synchronization

raising a product RuntimeConfig deadline
≠ fixing a test harness that observes the wrong condition
```

#### Mandatory investigation sequence

Before changing any timeout value:

1. **Preserve the first failing evidence.** Record the exact test, phase, elapsed time, owning operation, safe error/correlation identifier, cleanup result and relevant resource state. Do not erase the useful sample with blind retries.
2. **Locate the blocked phase.** Add or use bounded phase timing/diagnostics around setup, admission, provider call, readiness, output drain, cleanup, assertion, etc. Diagnose the smallest operation that did not settle.
3. **Reproduce narrowly without changing the timeout.** After owned cleanup, run the focused case unchanged. One focused unchanged rerun can distinguish a deterministic failure from an intermittent one; repeated reruns until green are not evidence.
4. **Compare isolation versus normal scheduling when load is plausible.** If a case passes alone but fails under the normal Turbo/Vitest overlap, inspect fixture ownership, worker/process counts, CPU/memory/Docker/provider contention and leaked resources. Do not immediately serialize the suite or enlarge the clock.
5. **Inspect the actual awaited condition.** Confirm the test is waiting for the product invariant, not a sleep, stale process record, dashboard status, missing event, wrong selector or incidental implementation detail.
6. **Research the owning external dependency when material.** Check the repository's pinned version/configuration, current official documentation, relevant changelog and authoritative source/types. Do not infer provider timing semantics from one observed run or from model memory.
7. **Classify the cause before proposing a bound change:**

```text
product/runtime correctness defect
test/fixture correctness defect
resource leak or contention
provider/runtime behavior with known documented semantics
legitimate correct operation whose measured latency exceeds the current bound
still unknown
```

If the cause is still **unknown**, increasing the timeout is not an accepted fix.

For mutations with an uncertain side-effect outcome, follow the normal inspect/reconcile rule before any rerun. A test timeout never makes replay safe.

#### Timeout-change gate

A timeout may be increased only when the investigation shows that **all applicable conditions** are true:

```text
- the path is functionally correct and the awaited condition is the right invariant;
- no unresolved deadlock/race/leak/cleanup/provider-outcome defect is being hidden;
- successful unchanged runs or official provider/runtime evidence show legitimate work can approach/exceed the old bound;
- the changed timeout is the narrowest owner of the actual wait, not a broad suite/global clock;
- product deadlines, assertion/observation budgets and harness deadlines remain separate concepts;
- stuck/failure regressions still terminate at their owning inner bound;
- the task/report records old value, new value, measured evidence and why the old value was invalid.
```

A valid example is a bounded **test observation** budget proven too small for a correct multi-stage UI startup while the product operation deadlines stay unchanged. Another valid case is a provider operation whose documented/pinned behavior establishes a larger legitimate completion envelope. In both cases, the evidence comes **before** the number change.

#### Prohibited timeout "fixes"

Do not:

```text
increase a timeout immediately after the first failure
double/10x a timeout "because CI/cloud/Docker is slow"
raise a global/whole-suite timeout to cover one slow phase
set timeout = 0 / disable the bound to make a test pass
change a production/runtime deadline solely because a test exceeded its harness budget
add sleeps before/after an operation instead of observing readiness
add blanket retries or rerun-until-green loops
serialize/constrain workers solely to hide an unexplained race or resource leak
treat a longer timeout as proof the original failure was performance-only
hide an unknown provider/mutation outcome behind a longer wait
```

Do not add blanket retries to hide flakiness.

Provider eventual consistency may use bounded condition polling only when the provider actually has eventual semantics; keep one outer safety deadline and poll the real condition.

Current upstream references for runner semantics:

- Vitest test/hook timeout configuration: https://vitest.dev/guide/cli and https://vitest.dev/config/hooktimeout
- Playwright timeout scopes: https://playwright.dev/docs/test-timeouts
- Playwright auto-waiting/web-first assertions: https://playwright.dev/docs/actionability
- Cloudflare Workers Vitest isolation/concurrency: https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/
- Cloudflare Workers Vitest debugging: https://developers.cloudflare.com/workers/testing/vitest-integration/debugging/

These sources describe runner/provider mechanisms. They do not define VibeEasy product latency targets; those require repository-specific evidence and the correct configuration owner.

## 12. Browser tests

`corepack pnpm test:auth:browser` runs `apps/platform/tests/integration/oauth-browser.integration.test.ts` with Playwright Chromium, migrated Testcontainers PostgreSQL and the actual bundled Auth Worker in Miniflare/workerd. The fixture uses real KV, crypto, Hyperdrive and Better Auth sessions. Only external CIMD response bytes and owned HTTPS callbacks are substituted. Browser-native form submissions prove Origin/referrer/CSP behavior, CIMD and public/confidential DCR, safe client display, login/signup switching, credential/admission failures, lost-navigation session recovery, explicit returning-user consent, binding-cookie attributes/clearance, approve/deny and provider code/token exchange/reuse rejection. The focused Auth integration suite additionally proves invalid client/redirect/scope/resource, metadata outages and tampered/unbound/reused handles. Platform MCP authentication is separately proved through the actual bundled Platform/Auth Workers in one workerd fixture with a real `AUTH` Service Binding, PostgreSQL and provider KV. This covers canonical two-origin discovery, provider-issued S256 tokens, Principal/scopes, denied mutations and foreign ownership, expiry/audience faults in exact owned KV records, validator failure as 503, refresh and revocation. The local LLM fixture uses the same two real Workers over owned localhost listeners. Narrow protocol/DB-lifecycle fixtures substitute only the Auth capability and do not claim provider acceptance. Existing legacy cancellation proof still verifies durable started-tool settlement. No hosted ChatGPT or deployed TLS claim is made. Fixtures clean their worker, contexts, listener, recorded users/admissions and personal Workspaces. Docker/browser prerequisites fail rather than skip; no credential traces or screenshots are retained.

`corepack pnpm test:dashboard:local` exercises the real built React dashboard through the dashboard Worker, Platform facade/identity and Auth/database. It proves SPA credential validation, login/signup/logout without document navigation, host-only HttpOnly cookies, safe credential errors and account/cache isolation at desktop/mobile viewports. It also loses login/logout acknowledgements after real backend commits and proves identity inspection without duplicate mutations, including cross-tab logout. Owned PostgreSQL Project read fixtures avoid provider provisioning; browser reads still use real authorization and business services. No credentials or browser traces are reported. The same journey verifies Project/Development status badges in light/dark themes, desktop/mobile/zoom-equivalent reflow, compiled semantic token colors, text contrast, border/fill distinction and long-label wrapping. Ready/stopped/error observations are explicitly controlled frontend fixtures; they prove presentation, while the cold observation and archived Project reads use real services. The separate OAuth browser runner retains Auth-native MCP/OAuth continuity. Ordinary Worker/UI tests prove bounded validation, unsafe-cookie rejection, duplicate submit prevention, unknown-outcome inspection, background verification stability and delayed-account fencing.

The local dashboard journey also reviews the Projects list and selected Project at desktop, narrow-screen and zoom-equivalent widths: search/clear, pagination, server-owned archive filtering, active-only-empty recovery, lifecycle placement, keyboard focus, table scrolling, mobile navigation and page overflow. Owned database fixtures without repositories prove safe preview failure/tab cleanup and status inspection before retry; successful provider-backed preview is separate cloud evidence. DOM tests cover pending observations without invented status, retained rows/focus during refresh, preview success and unknown-outcome recovery.

The same local journey reviews both empty-account and dedicated-route onboarding at 1280×720, 375×812 and 640×360 (200% zoom-equivalent reflow). It exercises all assistant choices with keyboard focus, native setup disclosures, actual clipboard writes and return navigation. A temporary synthetic long connection URL checks text wrapping and page overflow, then restores the configured value before clipboard acceptance; it is layout fixture evidence, not another supported connection endpoint. DOM tests cover clipboard failure/retry and delayed feedback after guide replacement. Viewport emulation does not establish native-mobile or hosted-assistant interoperability.

`corepack pnpm test:cloud tests/cloud/control-panel.cloud.test.ts` verifies the deployed dashboard's real SPA signup, logout and login journey with an owned admitted user and personal Workspace. It checks 204 credential responses, the canonical authenticated identity contract, absence of document navigation, HttpOnly/Secure session cookies, preview-origin isolation, cross-origin sign-out rejection and final session revocation. The fixture owns database cleanup; cloud preflight and browser prerequisites must pass explicitly.

Playwright is a capability, not a separate architecture tier.

Use it when browser-visible behavior is the invariant:

```text
rendered generated application
HMR behavior
preview origin/cookie isolation
Browser Run interactions/observation
control-panel behavior
```

Use isolated contexts and user-visible locators where practical.

Do not add a browser merely to call HTTP APIs that Vitest/fetch can test more cheaply.

Browser artifacts may contain customer/application data, cookies, tokens, or URLs. Treat traces/screenshots/videos as sensitive; keep/upload only in trusted access-controlled debugging contexts.

## 13. Real-cloud fixture ownership and safety

Real-cloud acceptance can create/mutate external resources. It must fail closed before destructive work unless the selected environment explicitly permits destructive tests and is not production.

Every real run uses a unique run identity and registers ownership as resources are created.

Provider cleanup uses recorded stable identities/ownership—not names alone.

Project-owned fixtures should be recognizable through canonical Project/E2E naming, for example an E2E-run-specific Project whose managed repo still uses the production `project-<Project token>` convention when created through the product path.

Trusted fixture helpers that directly create provider-only test resources follow `docs/resource-naming.md` (`e2e-<run-token>-<role>`).

Do not create legacy names such as:

```text
app-cloud-...
vibeeasy/project-<uuid>
```

for Project resources.

### Failure diagnostics before cleanup

If a cloud test fails, capture safe bounded diagnostics **before** destructive teardown where the ephemeral resource contains needed evidence.

Redact secrets/tokens/cookies/DB credentials/source/customer data according to observability policy.
Regression tests for failures assert both sides: public REST/MCP responses remain safe, while private diagnostics retain useful exception type, stack/cause, phase, and correlation. For Browser Run, assert that page/input text is absent while safe provider type and stack frames remain. A diagnostic capture failure must not change the product response.

Then guarantee teardown in `finally`/equivalent cleanup paths. Cleanup failure is reported separately and never silently ignored.

## 14. Real-cloud Project journey

The final development-loop acceptance is Project-native:

```text
create/select Project
verify managed Project repository
ensure real Sandbox for that Project
hydrate /workspace/project from vibeeasy/dev
start generated application
load rendered preview
edit Project source
observe updated application/HMR
checkpoint
verify durable remote development source
destroy physical Sandbox
recover Project workspace
verify checkpointed source restored
```

Destructive recovery proof:

```text
make uncheckpointed source edit
→ verify it is visible
→ destroy physical Sandbox
→ recover same Project
→ uncheckpointed edit is gone
```

`tests/cloud/workspace-git-recovery.cloud.test.ts` is the focused beta Git recovery gate. It verifies the PostgreSQL source-backup identity and exact R2 object size, destroys only Project compute, then checks the restored SHA, source, clean remote-free branch and preview. Run it explicitly with `corepack pnpm test:cloud tests/cloud/workspace-git-recovery.cloud.test.ts`; it is outside the deterministic `pnpm check` suite.

Do not call local Wrangler, Docker build, bundle success, or mocked tests “real cloud acceptance.”

## 15. Production acceptance

Before production deployment is considered complete, real acceptance proves the implemented production architecture:

```text
exact durable Project source selection
clean exact-SHA build
production resource/migration behavior
immutable deployment-specific WfP candidate publication
health exact candidate
atomic projects.active_deployment_id cutover
production dispatch to the selected application candidate
failed deployment preserves previous active production application
unknown/lost-response cases converge without duplicate/destructive effects
```

## 16. Deterministic Agent Experience evaluation

AX is an interface regression layer, not a requirement for paid/local model inference.

The normal AX harness uses deterministic scripted/reference clients against the public MCP path and stable fixtures.

Representative scenarios:

```text
Project list/search/select
Project create convergence/recovery
read → edit
stale edit → inspect → retry
ambiguous edit recovery
edit → exec/test
edit → checkpoint
Project brief missing/stale edit recovery → checkpoint → fresh-client source read
whole-file fallback
avoid unnecessary write
unknown-outcome recovery
```

Normal AX/`pnpm check` must not require OpenAI/Anthropic/Gemini/local-model credentials.

Real hosted-client interoperability is a separate deployed acceptance concern when eligible clients/accounts/environments exist.

## 17. Assertions

Assert the contract at the boundary under test:

```text
public/domain result
state transition
HTTP/MCP schema
real DB constraint/transaction behavior
runtime binding/DO behavior
user-visible browser result
provider truth in provider-only assertions
```

Avoid giant unstable snapshots of provider payloads/DOM.

Prefer stable error codes/retry classifications/structured recovery metadata over exact error prose unless prose itself is the UX contract.

## 18. Commands and CI

Package-local deterministic tiers should remain explicit (`test:unit`, `test:integration`, `test:runtime` or their current package equivalents).

`corepack pnpm check` remains the deterministic repository gate and includes architecture/documentation/convention checks as currently configured.

Real provider/cloud suites remain explicit and outside ordinary checks.

When test architecture, fixture policy, runtime tiering, cloud acceptance behavior, or commands change, update this document in the same change.

## Control-panel tests

**Adoption:** Task 159 established separate Node Worker and jsdom TSX Vitest projects, root discovery, architecture fixtures, and a production build gate. Task 160 added transport, identity and cache-race fixtures plus a local Chromium two-account journey through the real dashboard Worker, Platform, Auth and PostgreSQL. [Frontend architecture](control-panel-frontend.md) owns implementation/UI conventions.

Minimize redundant tests, not fidelity. Each test proves a distinct observable behaviour at the lowest useful boundary. No tests for unchanged shadcn primitives, hook internals, CSS class strings, huge DOM snapshots, or coverage percentages introduced just to reward boilerplate. Do not weaken existing meaningful checks or reproduce backend business rules in mocks.

| Boundary | Purpose |
| --- | --- |
| Type/architecture checks | Shared strictness, exports/browser separation, required CLI/dependency setup, transport/config/query ownership; valid and invalid fixtures, including TSX/aliases |
| Vitest + Testing Library + MSW | Focused rendered failure states, malformed responses, cancellation/races, forms and recovery; real Router/Query/client/shared schemas, HTTP interception only |
| Playwright + actual backend | A few coherent journeys through built browser UI → BFF → Platform → Auth/database; deployed smoke for real topology/provider guarantees |

Use `.test.tsx` for JSX-based UI cases in a separately configured DOM environment; pure tests stay `.test.ts`, with existing tier suffixes for integration/runtime/cloud cases. Declare exact runner globs, provider setup and cleanup under the owning app/tier. Root commands must discover the new tests and structural checks; production build validation and the browser command must be explicit. Reuse the existing Playwright/cloud runner rather than adding a parallel E2E framework.

Create fresh QueryClient/router/provider state per case, cancel outstanding work, reset MSW handlers and fail on unexpected application requests. Do not mock Query, Router, schema validation or the API helper that the test claims to exercise. Use real shared schemas for fixtures; include invalid payloads deliberately to prove boundary rejection.

The control-panel DOM setup owns a finite 3-second Testing Library async observation budget. Full App startup includes identity verification, Router invalidation, private-scope readiness and a subsequent product read; under overlapping workspace runners, correct HTTP responses and DOM commits can exceed the library's 1-second default. This is a test observation bound, not a product latency promise or a Vitest test/hook timeout. Preserve the shared Node/jsdom worker budget, parallel files, failure diagnostics and assertions; a dashboard worker cap alone did not resolve the measured startup waits. Diagnose missing, cancelled, erroneous and late reads before changing this budget. Run `corepack pnpm --filter @vibeeasy/control-panel test` for focused behavior and the unprefixed `corepack pnpm check` for overlapping acceptance. The Project mount/unmount regression also proves cancellation and isolation from a released late response, and verifies a genuinely absent result still rejects using the configured default wait. Deferred HTTP fixtures must be released in owned cleanup, including after assertion failure.

For Projects, begin with one sign-in/list/search/paginate/open/reload/back journey and one account-isolation journey. Exercise direct creation in the first journey only if that UI exists; otherwise use normal public product operations to create the fixture and prove the dashboard observes it. A user A logout → user B login journey must show no A data. Controlled delayed-response tests additionally prove old reads/mutation callbacks cannot affect the new scope. Reuse these journeys across tasks rather than duplicating login/cookie proofs on every page.

Keep focused failure coverage for successful-empty versus error/search-empty, rapid search with old response last, malformed/non-JSON data, auth expiry versus outage/permission error, lost creation response without another POST, partial-page retry, and boundary reset. Verify UI behaviour and observable effects, not exact hook calls or incidental wording. Test request count only when it proves absence of duplicate side effects.

All-mocked `/api/*` responses are **frontend fixture evidence**, not backend integration. The real journey uses the real transport, BFF routes, Platform service/auth and database. A local fixture may replace a narrow external-provider boundary, but must document that substitution; it may not replace Platform business logic or mint fake product success. Use existing test users/contexts and ownership-scoped cleanup. No new public test-only endpoints. Ordinary checks remain independent of external SaaS; explicit deployed tests fail preflight when required configuration is missing.

Use roles/labels, user-event, web-first assertions and controlled deferred responses rather than sleeps or blanket retries. Test semantic navigation, keyboard focus, labelled inputs/dialogs, narrow viewport/zoom and built assets under actual Worker CSP/headers. Axe supplements, not replaces, keyboard/browser review. Browser credentials/traces/screenshots are sensitive and must not enter public artifacts. State which browser engine and viewport were exercised; viewport emulation alone is not native-mobile compatibility proof.

Record commands, actual frontend/backend components used, substitutions, passed/failed/blocked evidence, fixture cleanup and CI trigger coverage. A manually runnable test or manual-only workflow is not automatic push/PR enforcement; track CI repair separately without claiming it completed.

Directory-list unit tests execute the actual in-container producer with a narrow filesystem iterator and assert shallow traversal, lookahead/entry/UTF-8 JSON bounds and error mapping. PostgreSQL plus actual MCP SDK HTTP integration proves shared REST/MCP results and authorization; deterministic AX navigates root and child directories and refuses absence conclusions from truncated listings. Linux/provider proof remains explicit and must verify descriptor-based path handling and the pinned Sandbox argv process mechanism; unit fakes alone do not prove those assumptions.

## Native Container foundation suite

`apps/platform/vitest.sandbox-native.config.ts` owns the DB-free foundation files in `tests/runtime/native/`, while `vitest.sandbox-native-db.config.ts` owns its two PostgreSQL/fencing files; ordinary direct Worker tests remain in `tests/runtime/*.runtime.test.ts`; Node-driven Wrangler CLI tests live in `tests/runtime-node/*.runtime.test.ts`. The dedicated fixture exports the permanent ProjectSandbox class without product routes. Run instructions are in `local-development.md`. Absent Docker/image is a failing preflight, not a skipped pass or hidden image build.

The deterministic worker fixture retains the production class but shadows only native `start()` to force `enableInternet:false` on every startup. A fixed-address HTTPS probe checks denial without public DNS. The local egress sidecar can accept a TCP handshake before upstream routing, so TCP connection alone is not proof of internet reachability. Git interception uses a fixed address and the actual handler. Dependencies are installed exclusively from the image's canonical prefetched starter store with frozen offline mode. Setup assertions require a completed, successful, untruncated command receipt; exit-zero unknown outcomes cannot authorize later assertions.

Deterministic native correctness, public-internet acceptance and real cloud/provider acceptance are separate boundaries. Both native and egress Turbo lanes are explicit and uncached, outside the ordinary gate. Image construction/prefetch is a separate online prerequisite; running deterministic native correctness requires no npmjs.org, GitHub or Cloudflare connectivity. Task 193 owns deployed provider behavior.

The real fixture proves concurrent native startup, a 1.0 Files/shim exchange, graceful DO eviction around retained container files, durable finite holds and inactivity shutdown. Inactivity requires the DO to become inactive: probes evict between observations and wait longer than the fixture's timeout. Active RPC polling or retained abort timers can prevent shutdown. No native monitor is held open. The I/O fixture additionally proves combined output bounds, real TERM/KILL group shutdown, retained pipes, exact nonzero versus timeout results, source descriptor confinement, Files/shim atomic-write interruption and errno classification, bounded listing, duplicate role admission and role recovery/replacement. Native egress acceptance and authenticated HTTP/WebSocket HMR use separate selectors with the actual local image; cloud-account behavior remains Task 193 acceptance.

This pinned Miniflare leaves an egress proxy after native main-container destruction. The fixture subscribes to live Docker creation events before tests start: a never-started owned marker container proves subscription readiness and is immediately removed. Docker's retrospective history retains only 256 events and cannot establish cleanup ownership across this exec-heavy suite. The bounded recorder retains stable creation IDs, associates main ownership with its unique image tag, and associates a proxy with that recorded main name, including proxy-before-main creation. Cleanup awaits the observer's exit, inspects the recorded stable ID/name/image before removal, then removes the run image tag. Observer loss, malformed/incomplete records or recording bounds fail acceptance; they do not become a clean teardown. Unrelated local containers are never selected by a broad name prefix. The native suite retains file-local serialization for shared Docker capacity and stays separate from the default overlapping repository gate; it adds no default worker cap or retry.

Native file failure assertions run against the actual DO instance and container through `runInDurableObject`, while successful source transfers and role operations exercise RPC. This avoids the pinned test plugin reporting expected RPC method rejections as unhandled remote errors; no global error filter or ignored rejection is installed. Ordinary provider-boundary tests inline the 1.0 package so the established `cloudflare:workers` Node test alias applies to its WorkerEntrypoint import.

The native image semantic smoke uses the canonical starter manifest, frozen lockfile and package policy prefetched into the image, installs with `--offline`, and verifies workspace TypeScript 5.9.3 before exercising the baked bridge, source edits and managed-role restart. The starter D1 and HMR fixtures also install offline; missing package bytes or pnpm policy metadata fail without downloading. A synthetic one-package semantic lock was rejected by pinned pnpm 12.5.1 for missing offline policy metadata; the canonical prefetched lock installs with networking disabled. Production dependency installation is unchanged. A running managed role is also tested against native inactivity shutdown.

Public HTTPS egress is separate explicit acceptance: run `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:egress`. It uses the same real native image, receiver admission and receipt-verified Docker cleanup, retains the bounded registry curl including `--show-error`, and asserts HTTP 200. The local native correctness selector does not include it. Its config composes only the native plugin/image, container ownership setup and registry probe; it imports no deterministic-native config, starter data or PostgreSQL/Testcontainers setup. Success requires a result receipt with exit code zero, no timeout/truncation, completed execution and HTTP 200. A TLS/registry failure in this command remains a failed network acceptance result; it is not evidence of a process/filesystem concurrency cause.

The explicit `@vibeeasy/platform test:runtime:sandbox` suite also proves native networking with owned Docker/workerd fixtures: retained source, cold preview without wakeup, streamed POST/query/cookie/header behavior, fixed private ports, and actual Vite HMR through signed Project-cookie authorization. The Vite fixture consumes the starter's committed package/lock/pnpm policy and performs frozen offline installation using the image cache. The explicit native suite is separate from ordinary checks. It uses Vite without the D1 plugin to isolate transport; full generated-application/D1/cloud acceptance remains Task 193. Narrow unit tests cover preview request trust boundaries and non-replayed preview mutations, stalled bounded semantic responses, and bidirectional bridge failure cleanup. No unit result substitutes for real DirectoryBackup/R2 checkpoint or deployed Cloudflare acceptance.

Task 192's native integration suite additionally installs the complete generated starter, verifies Vite and Wrangler share the local D1 persistence root, exports streamed bounded SQL, restores it and confirms the same row through the restarted application. The explicit Docker suite runs files serially because they share local Docker capacity; command deadlines and assertions remain unchanged. It also proves native physical shutdown precedes replacement Project lease admission. Node-only API/Auth/MCP/LLM fixtures import the real pinned Sandbox package with only the unused `cloudflare:workers` runtime boundary substituted; obsolete SDK exports are not mocked. Model tool-choice proof remains separate from actual provider correctness.

Task 195 adds an owned native source-preservation journey through `HeadlessIdeService`, real PostgreSQL authorization/repository lookup, the real ProjectCoordinator and descriptor-pinned native source I/O. Only the native DB/fencing lane reuses the integration suite's isolated PostgreSQL/Testcontainers setup and migrations. This regression supplies already-initialized source through a narrow runtime port; it does not claim Git hydration or cloud acceptance. Missing/ambiguous/no-op edits preserve unsaved bytes and physical generation, leave no abandoned lease queue and do not advance source generation. Deterministic service tests use the real lease transitions and advance a logical clock past the former expiry; helper tests prove unknown-work protection, primary-error preservation during heartbeat/release failure and stale-token cleanup isolation. Browser operations retain their separate coordinator helper; service tests prove missing/ambiguous targets release ownership before subsequent IDE work on the same Project. They do not share the IDE settlement classifier.

Task 196 injects exit-zero, non-timeout unknown commands at preparation, local-D1, import/export, SQL inspection/staging, Git, listing and readiness consumers. These cases assert blocked later effects and preserved evidence. PostgreSQL checkpoint/restore regressions prove no false staging/cutover or preview restart and preservation of already-ready metadata. Native I/O also requires the exact exit-zero/non-timeout unknown result from an owned detached descendant retaining pipes, with explicit descendant cleanup; this is mechanism evidence, not historical incident attribution.

Task 197 adds deterministic heartbeat-false and heartbeat-rejection barriers, recipient admission and unknown durable-effect tests under workerd, and an owned native stale-caller suite. It pauses A before subsequent effects, admits B after safe recycle, evicts both Durable Objects, then proves A cannot write, execute, prepare compute, alter roles/holds or destroy B. A native process waiting on a guest-file barrier proves B remains blocked while already-admitted work runs. Real PostgreSQL tests verify exact source/snapshot pairing, current-pointer isolation and read-only recognition of a committed response loss. The durable-effect race uses a deterministic narrow provider port; this is not real R2 or cloud acceptance. Persisted unresolved admissions remain fail-closed after receiver loss; restart or physical destruction is not settlement proof. Task 193 retains real-cloud acceptance.

Task 198 adds native exited-role restart, pre-admission spawn failure and post-acknowledgement application exit, concurrent replacement/reuse, and corrupt/missing identity preservation. The image semantic journey terminates the application process without deleting its role record before requesting a new semantic generation. Role cleanup is token checked; stale tokens cannot signal a replacement. Source and files in the local D1 persistence root survive role retirement. These local lifecycle proofs do not establish cloud acceptance or hostile-root filesystem isolation.

Task 199 adds controlled exit/pipe/deadline barriers at the native exec seam, including the actual pinned Files parser and its cleanup kill path. It covers immediate exit, launch cancellation/rejection, rejected exit observation, post-exit byte overflow, pending stdout/stderr and bounded file-pin cleanup. The explicit native cancellation fixture observes a real process exit, holds actual stdout/stderr bytes behind an owned consumer barrier, expires the original drain deadline without forwarding abort/kill, and verifies another Files exchange on the same DO. The barrier is released in cleanup. This workerd was observed to close exposed pipes at parent exit even when a descendant retains guest descriptors; the consumer stall is explicit fault injection, not a claim that native pipes naturally remain open. The existing native I/O suite separately proves live remote deadlines and TERM/KILL group settlement. Local native evidence does not establish Test1 causality or deployed Cloudflare behavior.

Task 193 cloud acceptance loads MCP tool schemas before source/D1 recovery calls. With the pinned client, this exercises advertised output validation as well as structured-value assertions. The native command adapter maps its framed receipt to the six-field public command result; native RPC setup fixtures require native framing, while IDE setup fixtures validate the strict public schema. Both require a zero exit, no timeout/truncation, and completed certainty. Semantic cloud acceptance follows diagnostics with source reads and real commands, checks generation-owned role restart, and observes idle compute through the provider instance API rather than readiness probes that refresh activity. Native instance diagnostics use the documented paginated `instances-v2` API because the pinned Wrangler instance command rejects native application IDs. These explicit provider suites remain outside deterministic checks.

Real-cloud fixture teardown removes each owned Project's recorded development snapshot objects through a private loopback operator using the deployed target's verified R2 binding. It verifies object absence before deleting PostgreSQL snapshot/Project ownership rows; an unknown deletion retains those rows for inspection. Cleanup selectors and counts are bounded, and no bucket-wide deletion or public operator endpoint is used. Native instance observation uses the bounded `instances-v2` API because pinned Wrangler's CLI rejects native 32-hex application IDs. Provider metadata is diagnostic evidence, never Project ownership or routing truth.

Native foundation and DB/fencing use disjoint literal selectors and share only the image, starter payload and native setup composition. Root `test:native` schedules both uncached Turbo tasks with concurrency one; the package `test:runtime:sandbox` runs the same lanes sequentially and stops on failure. Foundation includes development **D1** proof without a PostgreSQL fixture. Both keep retry zero and the existing 30-second default test budget. Lifecycle and source-I/O diagnostics record fixed phase names, elapsed time and completion/failure, never source, command arguments or native output. Test-only native-seam observation preserves stream consumption, cancellation and production admission. Raw lifecycle exec/Files phases have individual ten-second deadlines through the existing guarded helpers. Product source/readiness/supervision deadlines remain unchanged.

Template admission tests use real PostgreSQL; architecture checks reject GitHub clients and repository reads. They prove capacity races, rollback, committed-response replay, immutable selection and missing-source rejection. Activation tests keep catalog changes inside an outer transaction with savepoints for deliberate constraint failures, so parallel fixtures retain the normal starter catalog. Native offline bootstrap proof uses the actual bundled manifest and Git, exercises interrupted staging and no-clobber promotion, and checks that preparation preserves unsaved source. This is local Docker/workerd evidence, not a deployed recovery claim.


Production migration proof uses ordinary Node tests for committed file identity,
path/link/count/UTF-8 bounds and the actual SQLite authorizer; real PostgreSQL
tests own provenance, drift, duplicate delivery and unresolved-effect fencing,
including committed pre-admission claims and interrupted runner dispatch. Their
narrow executor substitute separates admission attempts from provider applies.
`test:provider:d1` additionally runs the pinned official CLI against receipt-owned
disposable D1, proving replay, additive compatibility, preserved production rows
and partial ledger truth. It is explicit, outside ordinary checks, and fails
credential preflight.

The same explicit provider gate includes `production-d1-binding.provider.test.ts`.
It requires Account → Workers Scripts → Edit permission as well as D1
Write and fails read preflight before mutation when they are absent. It uses real
PostgreSQL readiness and official remote migrations, then creates a receipt-owned
disposable namespace/User Worker and workers.dev dispatcher to query `env.DB`.
It checks explicit replacement of a stale D1 binding, settings identity and
retained rows across distinct deployment candidates. The fixture waits for SQL-free marked GET readiness on the exact candidate URL/method, then performs a single unmarked database read; mutation and SQL retries remain disabled. These disposable provider uploads do not prove
product release orchestration/activation. Local integration separately proves
missing/foreign/stale provenance rejection and metadata/settings failure cases.
The fixture owns exact returned database/namespace identities and dispatcher
upload receipts; unresolved effects retain the private receipt for inspection.

The separate `@vibeeasy/platform test:runtime:migrations` native lane needs a
prebuilt `vibeeasy-production-migrations-native:local` linux/amd64 image from
`apps/platform/Migrations.Dockerfile`. It restores a real DirectoryBackup via the
actual R2 gateway, verifies immutable migration bytes after mutable edits and
rejects corrupt integrity. It also runs the production runner admission method
against real workerd SQLite storage, proving duplicate exclusion, response loss,
exact receipt identity and replay protection after explicit DO eviction. Only
compute/provider execution is substituted for these admission cases; they do
not claim real D1 effects. The fixture disables internet only at native startup,
uses no D1 credential and reuses receipt-owned Docker event cleanup. The image
build is an explicit online prerequisite; source proof is offline. This lane is
not implicitly included in the ProjectSandbox aggregate or default gate.

## Explicit checkpoint release-intent proof

The PostgreSQL checkpoint suite verifies atomic ready-pair/release/desired-pointer
commit, rollback on real deployment-insert permission failure, checkpoint release
uniqueness and same-Project constraints, independent-connection finalization races,
queued supersession and ready-history replay without pointer rewind. Automatic
reasons cannot create or promote a release. A joined PostgreSQL/Miniflare test
observes committed intent before the actual Workflow create, loses that real
response and reconciles by exact ID through WorkflowControl; its fixture owns and
deletes the instance and disposes the local Worker. No provider account is used.
MCP/REST and AX proof require public deployment identity/state and truthful
production consequence within the existing context budgets. The Workflow receiver
remains fail-closed until domain phases are implemented; these tests establish
handoff and intent, not publication or hosted release acceptance.

## Automatic checkpoint proof

ProjectMaintenance scheduler tests live in the ordinary workerd lane and use Cloudflare's runDurableObjectAlarm/evictDurableObject helpers with real SQLite storage. Explicit delivery keeps fixture alarms in the future to avoid competing wall-clock invocation. A narrow private-checkpoint binding seam proves retirement-only deadlines, durable pending intent before RPC, veto/deferred retries without epoch coverage, repeat failure/restart, newer activity during awaits and conservative dirtiness after resumed writers; it does not prove checkpoint artifacts. Real PostgreSQL checkpoint/admission tests prove active Project checks, one current source+D1 pair, ready-intent replay and activity-mark failure before effects. The explicit native DB lane additionally delivers a maintenance alarm through the real automatic application service and native DirectoryBackup/local D1/R2/PostgreSQL path, preserving the manual checkpoint/replay proof. Native fixture substitution is confined to the private binding call and offline container networking; no protocol implementation is mocked. Scheduler/native fixtures own their alarm cleanup. A skipped native path is not acceptance.

Idle-retirement proof uses deterministic physical-lifecycle races plus real workerd/SQLite scheduler state. It covers newer activity during checkpoint and after coverage, active native work/requests/streams/sockets/holds, clean retirement without recapture and lost destroy response across restart. PostgreSQL integration checks that the retirement continuation runs only after verified current-pair finalization, keeps controlled writers quiesced on unknown destruction and replays without new artifacts. Two independently owned native DB cases physically retire through the production checkpoint/lifecycle owners and restore exact automatic source plus D1, or prove an uncheckpointed file is lost on unexpected destruction while the durable pair remains unchanged. Each retains the existing 240-second test bound and performs one complete cold recovery. Private binding invocation and offline networking are explicit fixture substitutions; hosted scheduling is separate evidence.

Deployment orchestration integration runs the actual production Workflow receiver,
runner and DeploymentService in local workerd with Hyperdrive connected to the owned
PostgreSQL Testcontainer. Only narrow phase-provider ports are deterministic fakes.
It proves safe automatic retry, named-step restart, PostgreSQL success reuse after
cache reset, exact-effect reconciliation and complete-versus-superseded truth.
Fixtures delete their exact Workflow instance, dispose Miniflare and close scoped DB
clients. Node-only transport suites use import-only Cloudflare class/error shims;
those shims are not Workflow evidence. PostgreSQL state-machine proof includes a real
trigger rejection after provider success, independently connected duplicate callbacks,
cancellation/supersession gates and unresolved-effect preservation. Hosted queue
scheduling, retention, production providers and full release acceptance remain explicit
later gates.
