# Task 192 — Integrate native workspace runtime and remove legacy SDK code

**Status:** Completed — integrated native runtime and deterministic/local validation; cloud cutover remains Task 193.

**Priority:** P0.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md). **Depends on:** [189](189-sandbox-1-release-image-lifecycle.md), [190](190-sandbox-1-execution-files-processes.md), [191](191-sandbox-1-egress-preview-transport.md).
**Next:** [193 — Cutover and recovery acceptance](193-sandbox-1-cutover-recovery-acceptance.md).

## Goal / task boundary

Make every current VibeEasy workspace consumer use the new native runtime, with the complete deterministic repository gate green and no active preview-SDK compatibility path. This is the integration checkpoint for the preceding bounded migrations, not permission to redesign Project persistence, Auth or deployment products.

Read parent 188's explicit development-breaking authorization. Internal contracts, schema and test fixture shape may change cleanly; all current consumers must change together. No requirement to keep obsolete clients or runtime state working. Preserve the user's product data disposition and core authorization/source/checkpoint invariants.

## Required owners

Read `AGENTS.md`, task template, the three child reports, and active architecture/configuration/testing/local-development docs. Inspect these exact starting owners and their current callers:

- `apps/platform/src/ide/service.ts`, `runtime.ts`, `coordinator-client.ts` and ProjectCoordinator/lease tests.
- `apps/platform/src/sandbox/ide-runtime.ts`, `workspace.ts`, `errors.ts`, `operations.ts`, `deadlines.ts`.
- `sandbox/code-intelligence.ts`, all semantic adapters and generation synchronization tests.
- `sandbox/local-d1.ts`, `development-db-import.ts`, `development-db-snapshots.ts`, `development-db-snapshot-service.ts` and their tests.
- `apps/platform/src/errors.ts`, `observability.ts`, internal compute-control entrypoint, `tests/cloud/providers/operator-worker.ts`/`cloudflare.ts`.
- MCP `server.ts` and tool adapters; REST/preview composition; dashboard workspace/preview consumers.
- `packages/config`, `packages/contracts`, `packages/db`, generated Worker types/config and infrastructure ownership.
- `tests/llm-mcp/fixture.ts`, local browser/Auth fixtures and Sandbox import substitutions; AX/provider/cloud tests.

Use the current application-service → provider path. Native runtime calls must not leak into MCP/REST/UI handlers, and public results must not expose provider IDs, native process objects or untrusted error payloads.

## Milestone 1 — Preparation, generation and recovery integration

Wire source preparation, runtime ensure and passive observation to 189–191's implementation. Remove `getSandbox`, `ISandbox`, old daemon errors and Process assumptions rather than keeping old aliases behind the current service.

### Preparation order

Preserve one ordered path under the existing ProjectCoordinator lease:

```text
authorize Project and derive repository identity
-> resolve native same-Project target
-> establish safe startup/egress policy
-> validate or reconstruct source generation
-> frozen dependency installation when fingerprint requires it
-> exact checkpoint-bound development DB restore / migrations
-> launch/verify dev server only when the operation needs runtime
-> issue preview capability only after the required readiness proof
```

Source/code operations may prepare a cold checkout without starting the dev server. `workspace.status`, process/log observation and passive preview forwarding must remain non-waking. `browser.open` still prepares preview itself; no redundant public ensure call becomes mandatory.

Retain staged Git hydration and interrupted-clone handling from current code. `.git` existence alone does not prove hydration completed. Do not turn an unreadable marker, broken connection or permission failure into 'cold workspace' followed by destructive checkout replacement.

A prepared marker must reflect compatibility with the new runtime/source/dependency/D1 state. Change its schema/runtime version when required; distinguish invalid prepared data in an existing working tree from a proven disposable new physical generation. Do not overwrite unsaved source merely because an older marker exists. The development cutover can discard explicitly classified disposable fixtures; ordinary automatic recovery cannot silently discard arbitrary user edits.

### Fresh-stub reconciliation

Current code captures one Sandbox object for retry and inspect. Replace that dependency with fresh same-logical-Project stub resolution after transport invalidation. Base classification on actual target APIs, not old class names or matching 'timeout' text.

- Proven not-admitted work may use bounded retry within the original deadline.
- Unknown admitted outcome permits fresh **observational** inspection, not replay.
- Ready convergence requires source/runtime/development-DB coherence for the operation, not merely an open port or recorded process. Preserve the special exclusion when DB restore could be incomplete.
- Fresh observation that is unavailable/not-ready retains canonical inspect-first/unknown semantics. It is not an empty workspace, failed permission check or automatic destroy trigger.
- Failed observation retains the initiating cause and bounded reconciliation context. Do not reset timeout budgets or mask the original uncertainty.

Keep the Project lease through the admitted operation and its safe reconciliation. If a local wait expires while remote work might still mutate, prove how fencing or process termination prevents overlap before another operation proceeds. Do not solve lease-timeout races with longer constants or a second lock service.

Add distinguishable A/B-stub regression tests: A fails, B observes, A is never reused, no second prepare/exec is issued. Also cover B failure, expired remaining budget, concurrent requests, source generation change and DB-restore uncertainty.

## Milestone 2 — D1/checkpoints and semantic consumers

### Checkpoint/source pair

Keep existing Git + immutable R2 logical SQL snapshot + PostgreSQL metadata ownership. No native filesystem snapshot or DirectoryBackup substitution.

Audit every export/import/migrate command after the native env/cwd change. Keep the one Project-local D1 persistence root used by the generated Vite runtime and Wrangler tooling. Do not recreate the historical split where the app and migration runner read different SQLite files.

Preserve checkpoint quiescence and ordering: pause/settle runtime mutations, export bounded supported DB state, stage the matching source/PROJECT.md and snapshot metadata, publish source, independently observe remote SHA, then finalize the atomic current pointer and resume runtime. A saved checkpoint with failed runtime resume remains a saved checkpoint, not a request to save again. Lost Git/R2/DB responses require reconciliation; cancellation does not roll back remote writes.

Restore the DB snapshot for the exact checkpoint source SHA before migrations and preview readiness. Verify hash/size/format constraints and safe empty/new-project semantics. Missing or corrupt expected snapshot is not silent empty DB creation. Preserve unsupported virtual-table behavior and no unbounded SQL/file buffering.

### Semantic runtime

Use native managed processes/private ports for the immutable semantic sidecar, while the Project supplies its TypeScript server as before. Preserve source-generation fences, configuration-change invalidation, TypeScript project-load readiness, process cleanup and bounded diagnostics/outline/references/definitions. Rehydrate after physical replacement; rediscover a healthy same-generation sidecar after DO-only restart without duplicate spawning. No semantic reply from an older generation may be accepted as current.

Update all import/runtime substitutes in local Auth/MCP/LLM tests to the new unused-provider boundary; do not leave a fake `@cloudflare/sandbox` export standing in for a package interface that no longer exists. Retain the distinction between local model tool-choice tests and real cloud runtime correctness.

### Schema policy — clean development migration

A Sandbox SDK upgrade does not automatically require PostgreSQL changes. Audit the actual schema. Remove/change obsolete runtime/provider fields only when the new ownership makes them unnecessary; report 'no DB change required' when true.

If needed, update the schema, runtime consumers, fixtures and migration metadata as one change. For a pre-release squash/reset, enumerate every affected local/development database, stop old writers, preserve retained source/checkpoint evidence, reset/replay the canonical history and reseed only owned fixtures. Reconcile external Git/R2/runtime references. Never edit migration files but keep a persistent DB's old migration journal. No production reset or unrelated user/account cleanup.

Native DO schema/namespace lifecycle uses supported provider migrations/recreation, not hand-edited historical DO tags. An old namespace is not automatically readable from the replacement. Prefer reconstructing disposable runtime state from existing durable Project data, not adding a cross-namespace copy service.

## Milestone 3 — Remove residue and prove integrated build

Search code, generated configs, package manifests/lockfile, tests and active docs for the old package version, daemon image COPY/ENTRYPOINT, `ISandbox`, SDK `getSandbox`, `ContainerProxy`, `/errors` imports, legacy `wsConnect`, outbound setters, timeout/env settings and preview-SDK-only mock exports.

Remove obsolete runtime implementations, duplicate adapters, compatibility flags, stale error tests and no-longer-used dependencies. Preserve historical completed task records. Do not remove security assertions just because their former implementation disappeared: port them to the native seam. Account for every temporary failure and migration scaffold recorded by 189–191; none may remain unowned at completion.

Update the parity guard, native generated types, all local/types/deploy config modes, startup scripts and infrastructure plan together. No handwritten duplicate environment coordinates or competing Wrangler/OpenTofu owner. Keep a deployment/removal runbook for retired provider resources; deleting a config block does not prove cloud resources were deleted. No shared-development cutover in this checkpoint.

Extend typed destroy/recovery telemetry so owned physical reset, fixture cleanup and deliberate operator retirement are distinguishable. Preserve valid operation/error correlation through privileged service bindings. Do not add an automatic destroy recovery path or attribute old Test1's destroy without evidence. Native provider details remain private, with secrets redacted, public results bounded and reporting failures unable to replace the primary outcome.

### Integrated validation

Run the repository's actual scripts, including:

```bash
corepack pnpm --filter @vibeeasy/platform types:check
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
```

Read root package scripts for exact parity, semantic image, starter/D1 and AX command names rather than inventing flags. Run relevant compiled dashboard/Auth browser journeys after ordinary checks; report prerequisite failures, not passing skips. Ensure ordinary checks do not require a cloud token, local model or external SaaS.

Generate a reviewed final coverage matrix with each row from parent 188 tied to changed files and test evidence. Build the complete native custom image and Worker artifacts. A green typecheck alone is insufficient.

## Acceptance criteria

- [x] All application consumers use one native runtime with existing authorization and logical Project selection.
- [x] Preparation, no-wake observation, generation validation and fresh-stub reconciliation are correct and bounded.
- [x] Unknown command/checkpoint outcomes are never blindly replayed; lease/fencing is preserved.
- [x] D1 runtime/migration persistence roots agree; source/snapshot pairing and exact-SHA restore remain valid.
- [x] Semantic generation/readiness/bounds and Browser Run/private-port consumers are integrated.
- [x] Necessary schemas/fixtures move together; any development reset plan is explicit and scoped, or no change is documented.
- [x] Old SDK imports, daemons, compatibility code and obsolete tests are gone from active implementation/docs.
- [x] Config generators, image guard and actual generated types agree; no unresolved cross-child failures remain.
- [x] Full deterministic gate and required local/image/browser checks pass; cloud acceptance remains with 193.

## Stop / report

Report preparation/recovery model, lease proof, D1/checkpoint evidence, semantic integration, complete deletion list, schema decision/reset plan, generated config/image identity, tests and cutover prerequisites. Stop at a clean integrated branch ready for 193. Do not mark the historical Test1 incident solved or deploy production.

## Integration report — 2026-10-02/03

### Preparation, recovery and concurrency

All remaining SDK consumers now use the existing native `SandboxIo` / `WorkspaceSandbox` / freshly resolved `ProjectSandboxStub` path. REST/MCP/dashboard still enter the Headless IDE application service after Project authorization. Startup policy precedes compute admission, staged Git hydration, frozen install, exact-source DB restore/migrations and actual dev HTTP readiness. Source operations need no public ensure ceremony and do not start the app; status/log/process observation remains non-waking.

Prepared/runtime compatibility is version 2, including physical generation and dependency/D1 provenance. Malformed, incompatible or unreadable existing state never authorizes overwriting unsaved source. A promoted clone carries a trusted initialization marker before first checkpoint DB restore; an arbitrary unprepared working tree cannot authorize destructive D1 import. Successful preparation removes initialization provenance. Editing dependency inputs preserves the prepared marker and invalidates only dependencies, avoiding accidental source/DB reconstruction.

A loses contact: no prepare/exec replay; only the readiness phase after completed DB restore/migration may resolve fresh same-Project B and observe marker, physical generation, managed role and actual HTTP response within the original deadline. B failure/not-ready preserves A's cause and bounded reconciliation classification. Expired budget and uncertain restore/hydration never certify readiness. Generic native RPC errors do not prove non-admission.

Unknown errors and command replies keep the Project lease without clean release and stop heartbeats. Persisted expiry/recycle intent blocks new arrivals until native physical shutdown settles. Provider destruction occurs outside the DO storage transaction. A new recycle rechecks durable intent to avoid repeating destruction from a stale pending reply; clearing/granting are durable transactions. Actual workerd/Docker concurrent arrival proof verifies one replacement lease, cold physical compute and stale-token rejection.

### Checkpoint, semantic and schema decisions

Existing Git + immutable logical R2 SQL snapshot + PostgreSQL checkpoint/current-pointer semantics are retained. Native artifact transfer streams exact-size bounded SQL under the original deadline; hash/size/format verification and quiesce/export/publish/independently-observe/finalize/resume behavior stay at their established owners. The complete starter test installs frozen dependencies, migrates and inserts a row, reads it through Vite, exports SQL, inserts another row, restores the verified stream, migrates/restarts and reads the original single row. Wrangler and Vite both use `/workspace/.vibeeasy/d1`.

Semantic consumers already migrated in 190 use the same native managed role/private-port seam; the integrated suite preserves generation fences, TypeScript project-load readiness, bounded results and cleanup. Browser/preview still use the native fixed-port transport and shared authorization boundary, including authenticated HMR proof from 191.

Audited `packages/db` schema: **no PostgreSQL change or reset required**. No runtime/provider field became obsolete; no migration journal, retained Project/checkpoint data or unrelated account was changed. Config preserves applied v1–v5 and appends v6 `deleted_classes: ["Sandbox"]`, because pinned Miniflare includes historical live classes in its wrappers even after bindings/code are removed. Worker types were regenerated through the canonical generator. This lifecycle config is prepared, not deployed: Task 193 must inventory/preserve/dispose the retired namespace data and remove its old container application in supported order. Its handoff explicitly records the destructive namespace implications. ProjectCoordinator/BrowserQuotaLedger are unchanged resources.

### Deletions and fixture migration

Removed remaining `ISandbox`, `getSandboxInstance`/`SandboxInstance`, legacy `retryPreparation` and old daemon error classification, old process assumptions, inert workspace compute-control interface and preview-SDK package export mocks. No SDK compatibility alias, second runtime or automatic error-triggered destroy exists. Removed obsolete `setKeepAlive` fixture members. Node Auth/MCP/LLM fixtures inline the real 1.0 package with only the existing unused Workers runtime boundary substituted. AX fakes now return the required explicit execution outcome, and cloud cleanup fakes assert typed purpose. Historical completed task records remain unchanged.

Typed destruction intent/telemetry distinguishes `owned_test_reset`, `cleanup`, `lease_recovery` and `operator_retirement`, validates correlation and passes it through the privileged service binding. Safe structured telemetry cannot replace the primary outcome. No incident caller attribution is inferred.

### Final parent-188 coverage matrix

| Parent surface | Current owner / integration change | Evidence |
| --- | --- | --- |
| Package/lock/image/parity | Exact 1.0 pair from 189, existing native Dockerfile/supervisor; no daemon | Complete linux/amd64 build; parity/config/root gates; actual native suite |
| Container/runtime/env/export/config/types | `ProjectSandbox`, `runtime.ts`, canonical generator, regenerated types, v6 retired class deletion | Generation config tests in root gate; local startup; native eviction/inactivity/destruction |
| Processes/Git/exec handles | Native supervisor, explicit env/cwd; initialization provenance in `git.ts`; outcome preserved in IDE | Native deadline/group/output tests; Git/source unit tests; AX |
| Files/list/marker IO | Native bytes/atomic source writes; `files.ts` dependency-only invalidation | Files/list bounds/security and native interruption/errno tests; marker preservation |
| Dev and semantic roles | Native same-generation managed roles and private semantic port | Native role/DO-restart/semantic tests; readiness and changed-generation unit tests |
| Git egress/policy | `configureGitAccess` before admission; established `GitEgress` intercept | Native deny-default/DO-reinstallation and credential/path unit proofs |
| Preview/proxy/code port | Existing native DO fetch/WebSocket bridge and private fixed port | Native HTTP isolation/authenticated Vite HMR; preview security tests |
| Workspace/errors/deadlines | `ide-runtime.ts`, `WorkspaceManager`, canonical unknown errors, fresh B observation | A/B ready/not-ready/failure, original-expiry, uncertain-restore, marker/generation tests |
| D1/R2/DB checkpoint pair | Native import/export streamed artifact seam; unchanged checkpoint/recovery services | Complete starter row/export/restore test; real PostgreSQL pairing/unknown publication/restore integration |
| Destroy/operator/fixtures | Typed purpose/correlation and safe event; durable native recycle fence | Attribution unit/root tests; actual concurrent recycle/stale-token test |
| Config/infra/local startup | One canonical native projection; v1–v5 retained, v6 appended; no PostgreSQL reset | Types parity; generated local/types/deploy tests; local browser journey; 193 retirement handoff |
| Unit/runtime/integration/browser/AX/LLM | Real package imported instead of obsolete SDK mocks; required native outcome added to AX | Deterministic gate, Auth/dashboard browser, explicit native suite, 13 AX scenarios; local LLM fixture integration (no model inference claim) |
| Active docs/scripts/migration records | Architecture/code/config/testing/local docs updated; 193 scoped disposition instructions | Docs/conventions/architecture/config checks and diff checks |

### Artifacts and verification

The complete custom image uses Node 24.21.0-bookworm-slim, pnpm 12.5.1, Sandbox package/shim 1.0.0 with pinned shim digest `sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06`, Wrangler 4.136.2 and semantic language server 6.0.1. Actual Docker build succeeded (manifest `sha256:f01fa80392f74b479f3d0f4c99710ec1793384fd85e6be09d628369e71a596c7`). Platform/Auth/Preview/Dispatch Worker artifacts build using Wrangler dry-run; dashboard production build is included in `pnpm check`. No Worker was uploaded.

Verified explicit suites: **20/20 native Docker/workerd tests**, compiled Auth browser journey, local dashboard auth/Projects/onboarding smoke (Chromium at 1280×720, 375×812 and 640×360), and **13/13 AX scenarios** (52 tool calls, 3 recovered conflicts, zero unsafe retries). Generated `types:check`, Platform typecheck, conventions and diff checks pass. **Final `corepack pnpm check` passed**: all types, package tests, Platform unit **394**, ordinary workerd **23**, real PostgreSQL integration **130**, root **173**, dashboard **68**, production dashboard build, live starter D1, conventions, architecture, lint (zero errors), docs, config scan and native image parity. Explicit `types:check` and Platform typecheck also passed. No required suite was skipped. Earlier failures were corrected rather than hidden: remaining SDK type/mock consumers; AX missing outcome fields; cleanup purpose assertions; stale dashboard slug assertion (replaced with displayed updated Project name while retaining pagination/deduplication behavior); existing table formatting; native embedded D1 reset-script mistake caught by real-container restore; canonical UUID fixture in the new recycle proof. Docker file concurrency is now serial to avoid shared local capacity contention without changing deadlines/assertions. The deadline/output test emits an immediate over-budget burst before continued output, so truncation does not depend on how many 50ms callbacks fit after native admission overhead; its 1500ms command/2500ms wall bounds and unknown/truncated assertions remain unchanged. Sandbox-denied loopback/Docker/Wrangler checks were rerun with explicit execution permission.

Shared-development scheduling/provider/account correctness, namespace/application retirement, repeated reset/cold recovery and product cloud acceptance remain exclusively Task 193. Historical Test1's cause is still unproven. No cloud deployment, cloud provider-resource deletion, production reset or unrelated data cleanup occurred in 192. Only owned local browser/Docker fixtures were cleaned up.


Final local evidence: `/tmp/task192-check-verified.log`, `/tmp/task192-native-verified.log`, `/tmp/task192-types-check.log`, `/tmp/task192-typecheck-verified.log`, `/tmp/task192-auth-browser.log`, `/tmp/task192-dashboard.log`, `/tmp/task192-ax2.log`, and `/tmp/task192-*-worker.log` / `/tmp/task192-worker-verified.log`. Local test services were stopped after browser verification; the canonical PostgreSQL service remains running. Changes are ready for review and Task 193, without a shared-development cutover.
