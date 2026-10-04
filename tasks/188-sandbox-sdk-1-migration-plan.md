# Task 188 — Sandbox SDK 1.0 migration and reset-recovery plan

**Type:** Parent Plan / Acceptance Specification — execute the children, not this file.
**Priority:** P0 — immediate workstream. Tasks 189–192, 195–199 and native closure Tasks 211–213 retain their completed checkpoint records; prerequisite gates closed through operator acceptance in Task 206 and the native gate. Task 193 completed isolated staging acceptance, development-only native cutover/retirement and final public smoke. Parent Task 214 is complete through Task 220: DirectoryBackup + R2 own durable source, R2 retains D1 snapshots, GitHub is absent, and three same-Project physical recovery cycles passed. Tasks [228](228-native-directorybackup-failure-proof.md) and [193](193-sandbox-1-cutover-recovery-acceptance.md) are now closed by explicit operator acceptance. Source-backup corrections, the complete source-backup proof, 1,033-test deterministic check and final 51/51 native aggregate passed; historical native gate failures and intermittent I/O uncertainty remain recorded. This parent migration plan is closed by the same operator acceptance; Task 208 is next under the separate interoperability gate 207. Runtime-plumbing simplification is deferred technical debt, not a migration prerequisite. Do not reopen completed tasks or Task 141.

## Outcome and execution order

Replace the preview Sandbox SDK with the verified 1.0/native Container architecture and prove the existing build/preview/checkpoint workflow plus interruption recovery. This is not a version-only dependency bump.

1. [189 — Release, image and native lifecycle foundation](189-sandbox-1-release-image-lifecycle.md).
2. [190 — Bounded execution, files and process lifecycle](190-sandbox-1-execution-files-processes.md).
3. [191 — Git credential egress and preview transports](191-sandbox-1-egress-preview-transport.md).
4. [192 — Workspace integration and legacy removal](192-sandbox-1-workspace-integration-cleanup.md).
5. [194 — Close the five Sandbox review blockers](194-sandbox-1-review-remediation-gate.md) — parent gate; execute [195](195-sandbox-lease-settlement-certainty.md) → [196](196-sandbox-command-outcome-propagation.md) → [197](197-sandbox-stale-caller-fencing.md) → [198](198-sandbox-managed-role-restart.md) → [199](199-sandbox-native-cancellation-lifetime.md).
6. [211 — Native recovery closure](211-native-recovery-closure-plan.md) — complete through Tasks 212–213.
7. [214 — DirectoryBackup Project source durability and GitHub backend removal](214-r2-source-durability-github-removal.md) — execute Tasks 215–221.
8. [193 — Development cutover and interruption-recovery acceptance](193-sandbox-1-cutover-recovery-acceptance.md) — resume only after Task 214 closes; acceptance-only.

Use one coordinated migration branch based on current main. Children are implementation checkpoints for different runtime boundaries, not independently deployable product releases. Do not deploy half of the migration.

### Post-integration review gate — 2026-10-03

Review at `ad5feaa697ac265b9d361d2e572040549035097e` identified conflict-triggered lease recycling, unknown command outcomes accepted as success, stale Worker continuations without end-to-end fencing, exited-role restart failures and native post-exit cancellation. Task 194 owns the complete findings, concrete regressions and a corrected current recovery description; Tasks 195–199 own the focused fixes. Preserve Task 192's historical report, but do not treat its earlier green suite as proof that these newly identified cases pass. No Task-193 staging deployment, cutover, namespace deletion or retirement before remediation and rebuilt-image validation are complete.

## Human-authorized clean break — overrides older compatibility restrictions

The user explicitly confirmed the product is still in development and permits breaking code, internal interfaces and database/schema changes to obtain a clean migration.

- Prefer replacing the old path outright, updating all current consumers and deleting dead code/tests. Do not preserve preview-SDK compatibility for hypothetical users.
- No long-lived SDK alias, dual-runtime router, feature-flag matrix, legacy DTO adapter, staged mixed-version product protocol, or zero-downtime requirement.
- Temporary compile/test failures on the migration branch are acceptable while dependent children are being migrated. Report the exact outstanding failures. Do not mute checks, add placeholder success paths, exclude affected tests, or merge/deploy the incomplete branch. The integrated repository must be fully green before cutover.
- Internal types/modules, generated configuration, DO-owned schema and PostgreSQL schema may change when the target design requires it. Current dashboard/MCP/REST consumers must move together. Preserve product/security semantics, not obsolete implementation shape.
- **PostgreSQL baseline reset is now required, not merely permitted.** Task 226 audits the full current schema across all domains, removes no-owner pre-release residue, deletes accumulated Drizzle SQL/meta/journal history and generates one fresh 0000 baseline. Do not retain migration compatibility solely for existing development data. Do not reset unrelated Auth/Project data merely to simplify a runtime change.
- **2026-10-04 clean-cut authorization:** the entire Neon development database is disposable, including Auth/users/sessions/workspaces/admission/Projects/checkpoints/snapshots/deployments/idempotency/provider rows. Task 220 must fully reset it after Task 226 lands, apply only the new baseline, and recreate fresh test/product identities. Persistent local PostgreSQL carrying the old Drizzle journal must also be reset once.
- Historical Test1 incident/task evidence remains documentation, but the live Test1 Project/source/checkpoint/repository/runtime data does not need to survive the cutover. Do not use Test1 as an ad-hoc debugging fixture before the planned reset.
- No production deployment, production database reset, DNS/domain migration, or account-wide infrastructure teardown. Development Auth/account data inside the verified Neon dev database is explicitly included in the reset. Development downtime is acceptable.

This authorization supersedes the earlier draft's blanket no-upgrade/no-DB-change restrictions and compatibility scaffolding. Task 141 remains completed historical evidence.

## Verified starting point and release verification

Repository baseline reviewed: `d131cfc555c82227a8bd20dc90c7d7e190095210`.

- `apps/platform/package.json`: exact `@cloudflare/sandbox@0.13.0-next.751.1`.
- Lockfile: preview SDK transitively brings `@cloudflare/containers@0.3.7` and `capnweb@0.8.0`.
- Dockerfile: Node `24.21.0-bookworm-slim`, pnpm `12.5.1`, Git/curl/procps/tini/CA certificates, starter package cache and immutable semantic tooling; old daemon copied from `/container-server/sandbox` to `/sandbox` and started under tini.
- `container.ts`: extends package `Sandbox`, exports `ContainerProxy`, supplies repository-scoped outbound Git authentication.
- This preview already uses argv and process handles. Official migration examples compare with 0.12 and cannot be applied mechanically.

**Reviewed target: `@cloudflare/sandbox@1.0.0` and matching `cloudflare/sandbox:1.0.0` sandbox-shim.** The npm package listing and upstream source identify 1.0.0. Canonical Cloudflare docs describe native `ctx.container` architecture; old `/1-0-preview/` pages describe another API generation. GitHub `/releases/latest` returned 0.12.10 during research, so the badge alone is not a reliable target selector.

Task 189 must verify the downloadable package, integrity, exports, image manifest/digest and compatible Wrangler/workerd types. No tarball/image execution was performed while authoring this plan. If artifacts or runtime access are unavailable, report the exact blocker rather than silently choosing another generation. The new `durable_object` scheduling policy is public beta despite the package's 1.0.0 version.

Do not downgrade through 0.12.10 automatically. Compare the actual installed preview with the target artifact. Pin the reviewed versions; do not leave `latest`, `next` or ranges for the package/shim pair.

## Target and deployment architecture

```text
MCP / REST / dashboard
  -> existing authorization, application services, ProjectCoordinator lease
  -> narrow VibeEasy-owned runtime boundary
  -> ProjectSandbox native Durable Object, PROJECT_SANDBOX binding
  -> ctx.container + Files + version-matched sandbox-shim
```

`ProjectSandbox` / `PROJECT_SANDBOX` are intended permanent names, not `SandboxV1` compatibility layers. The existing logical Project mapping continues to use its canonical internal Project identity. A deliberate new provider namespace is a new physical/runtime generation, not a new user Project. Do not remap/delete `ProjectCoordinator` or `BrowserQuotaLedger` as collateral cleanup.

### Conflicting upstream cutover documentation

The Sandbox migration pages describe retaining the old class for an irreversible in-place switch. The dedicated Containers scheduling-policy migration guide says an existing application cannot change policy and the replacement needs a **new class and namespace**. Both were current during authoring.

Default to the latter conservative plan: new native class, new namespace and uniquely named container application; one deliberate development cutover after validation. Verify actual current Wrangler/provider requirements in isolated staging. Do not experiment by changing the existing application's policy: Wrangler can activate Worker code before failing container configuration.

This is not a per-Project dual-runtime migration. No copy-on-first-access bridge, background copy service, or runtime fallback to 0.x. Retain old stopped resources only through the short verification/disposition window, then remove them through supported provider/IaC lifecycle operations.

New staging Worker **and container application** names must be distinct from development/production; `--name` alone is not isolation. Never claim an old-code rollback restores startup after an irreversible class conversion. Use a tested native-compatible recovery artifact or recreate an explicitly disposable development target according to the cutover runbook.

## Authoritative research map

- https://www.npmjs.com/package/%40cloudflare/sandbox
- https://github.com/cloudflare/sandbox-sdk/blob/main/packages/sandbox/package.json
- https://developers.cloudflare.com/sandbox/sdk/migrate/
- https://developers.cloudflare.com/sandbox/sdk/migrate/changes-in-1-0/
- https://developers.cloudflare.com/sandbox/sdk/migrate/replace-the-sandbox-class/
- https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/
- https://developers.cloudflare.com/containers/configuration/scheduling-policy/
- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/sandbox/sdk/migrate/commands/
- https://developers.cloudflare.com/sandbox/sdk/migrate/files/
- https://developers.cloudflare.com/sandbox/sdk/migrate/background-processes/
- https://developers.cloudflare.com/sandbox/sdk/migrate/outbound-traffic/
- https://developers.cloudflare.com/sandbox/sdk/migrate/preview-urls/
- https://developers.cloudflare.com/containers/api/durable-object-container/
- https://developers.cloudflare.com/durable-objects/best-practices/error-handling/

Old preview docs are historical input. The target has no SDK-owned daemon, `getSandbox`, `ISandbox`, `ContainerProxy` or old `/errors` export. The package supplies file/storage helpers; native APIs own execution/lifecycle/networking. Implement only the narrow VibeEasy capabilities needed, not the entire removed SDK.

## Coverage matrix — no unowned migration surface

| Surface / current owner | Required outcome | Child |
| --- | --- | --- |
| Package, lockfile, Dockerfile, parity guard | Exact package/shim pair and verified tooling; remove daemon without losing image tools/process reaping | 189 |
| `sandbox/container.ts`, `runtime.ts`, `env.ts`, Worker exports/config/types | Native DO, explicit startup/inactivity, fresh-stub recovery; separate namespace | 189 |
| `processes.ts`, `git.ts`, exec handles | Explicit cwd/env, bounded output, remote process-tree termination and trustworthy outcomes | 190 |
| `files.ts`, listing script and marker IO | Byte/Response API, ENOENT mapping, atomic source replacement, containment and bounded listing | 190 |
| Dev server + semantic sidecar | Minimal generation-aware process ownership, readiness and bounded logs; no duplicate startup after DO restart | 190/192 |
| Git outbound handler + `configureGitAccess` | Native interception; credentials remain outside container and repository-scoped | 191 |
| `proxy.ts`, `preview-app.ts`, code-intelligence port | Native HTTP/WebSocket transport; canonical host/cookie/capability and internal-port isolation | 191 |
| `ide-runtime.ts`, `WorkspaceManager`, error/deadline boundary | Fresh observational reconciliation, no unknown mutation replay, no stale prepared marker | 192 |
| D1 export/import/recovery + R2/DB checkpoint pair | Explicit persistence root, exact-SHA restore, quiescence and atomic pointer semantics | 192 |
| Compute destroy/operator/cloud fixtures | Typed internal intent/correlation and strictly owned cleanup | 189/192/193 |
| Config generators, infrastructure and local commands | One canonical native configuration; validate generated files, no stale legacy fields or double ownership | 189/192 |
| Unit/runtime/integration/cloud/browser/AX/local LLM | Preserve actual behavior proofs; replace dependency-specific mocks, not security assertions | Each / 193 |
| Active docs, package scripts and migration records | One supported runtime, reproducible setup and cleanup; historical tasks unchanged | 192/193 |

Every row requires changed files + proof or a verified not-used finding. Do not add mounts, terminals, code interpreters or generic filesystem snapshots merely because 1.0 offers them. DirectoryBackup is now an explicit persistence requirement owned by Task 214, not incidental Task-188 scope.

## Product and recovery invariants

Prefer retaining public tools/URLs because the SDK upgrade does not require changing them. If a necessary clean internal refactor also changes a public contract, update its single schema, all current consumers and tests in the same migration; do not maintain dead compatibility variants. OAuth authorization, access isolation and capability protection are never optional.

`workspace.ensure` still starts/prepares runtime and returns preview; `browser.open` prepares preview itself. Source operations may prepare cold source according to their existing contract. `workspace.status`, logs/process observation and passive preview proxying must not inadvertently start cold compute.

The post-native persistence target is now locked by Task 214: PostgreSQL owns authoritative Project/checkpoint metadata and the current pointer; Cloudflare DirectoryBackup + R2 owns durable Project source backups (including local `.git`); the existing D1 snapshot service + R2 owns durable development DB snapshots; Git remains local inside the Sandbox for agent/developer tooling; GitHub is removed from the backend. Task 193 must accept this exact source+D1 recovery model after Tasks 215–221 complete.

Quotas, absolute operation deadlines and ProjectCoordinator fencing stay authoritative. A failed connection permits fresh **observation**, not automatic replay of an admitted command. Reconciliation must not report ready from a process record alone while D1/source restoration is uncertain. The DO and physical container can restart independently; distinguish stale DO memory from lost generation-local files/processes.

## Critical implementation traps

- Native exec starts in `/` unless cwd is provided and does not inherit image/start environment except PATH. Pass explicit safe env/cwd for Git, package installation, Vite, Wrangler/D1 and semantic tools.
- Native output collection can buffer everything and is single-consumption. Drain both streams with producer-side bounds; do not call output after consuming them.
- Killing one native process does not kill all descendants. Preserve remote process-group supervision and bounded shutdown, not only an HTTP wait timeout. Test forks, ignored signals, zombies and held output pipes.
- A timer firing after process exit can raise a native DO error. Own and clean up cancellation timers/listeners; do not hand native exec a permanently armed timeout signal.
- Files writes need explicit parent creation and atomic temporary-file/rename where VibeEasy requires replacement atomicity. Never turn every file/transport error into missing content.
- Rebuild only the process tracking/readiness VibeEasy actually needs. Empty process lists never prove a prior command did not execute.
- Reinstall inactivity/interception/monitor state after DO restart without rehydrating over prepared source or killing healthy processes.
- A native image update does not automatically replace an already running container. Record deployed code and actual runtime generation separately.

## Development data and cleanup policy

No backwards-compatibility exercise is required. The complete pre-cutover Neon development database is explicitly disposable. Task 220 should inventory the verified development target only for safe, attributable deletion—not to select or salvage old rows—then reset/rebuild the entire Neon development database from Task 226's canonical baseline. Reconcile associated exact-owned GitHub/R2/runtime Project resources so orphaned external artifacts are not left behind. Preserve shared infrastructure and production, but do not preserve development Auth/account rows.

PostgreSQL migration files may be regenerated for reset pre-release databases. **Deployed Cloudflare DO migration tags are different:** use supported new/deleted class migrations or explicitly recreate an isolated target; editing old tags is not a provider reset mechanism.

Keep the historical Test1 evidence recorded in this task, but do not preserve its live Project/source/checkpoint data for compatibility. Task 220's deliberate scoped reset is authorized data deletion, not accidental loss. The old daemon does not need to remain installed after the migration. Development downtime and reconnecting clients are acceptable; partial deployment and false success are not.

## Incident carried forward, not explained away

User-supplied summary; `/tmp/vibeeasy-test1-incident-evidence.json` is on the investigator's machine, not fetched here. Project: `prj_01m3zdfk7jfkvvf1kd5z2mgabn` (Test1). UTC, 2026-10-02:

| Time | Reported observation |
| --- | --- |
| 23:47:34.530 | DO storage reset; reference `sdvbe7387u71mm91svo0ln3l`, request `84d84634f57994eb500e9c5fea9bb563` |
| 23:48:34.279 | Last daemon record in investigated window |
| 23:50:27.266 | Several RPCs canceled together |
| 23:51:57.583 | Ensure reconnect failed; error `6eba13f1-4a19-44d6-a067-0d5bd494bee6` |
| 23:57:17.525 | Later explicit destroy; caller not established |
| 23:59:00 | Logical instance inactive |

Fresh Project list/semantic/source/command tests passed; another MCP semantic suite stopped at OAuth before Project creation. No recorded OOM is not proof of no crash. The later destroy cannot explain the earlier reset. Failed-handle reuse is a testable hypothesis, not proven historical causality.

The new architecture removes the old daemon layer but still requires DO/transport recovery. Task 193 must distinguish successful migration, proven interruption recovery, and unresolved historical cause. No fresh-project-only green test establishes that Test1's exact incident is solved.

## Completion

Children report exact versions, changed owners, focused evidence, outstanding integration failures, cleanup and provider limits. Task 192's completion record remains historical; remediation gate 194 now requires Tasks 195–199, their combined regressions and rebuilt-image/full-check evidence before 193. Task 193 still requires real native-runtime/product/recovery evidence before parent completion. Task 141 stays completed; Task 184 stays independently suspended. Task authoring itself changes no dependencies, infrastructure or database.
