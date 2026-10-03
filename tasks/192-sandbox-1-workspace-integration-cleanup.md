# Task 192 — Integrate native workspace runtime and remove legacy SDK code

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

- [ ] All application consumers use one native runtime with existing authorization and logical Project selection.
- [ ] Preparation, no-wake observation, generation validation and fresh-stub reconciliation are correct and bounded.
- [ ] Unknown command/checkpoint outcomes are never blindly replayed; lease/fencing is preserved.
- [ ] D1 runtime/migration persistence roots agree; source/snapshot pairing and exact-SHA restore remain valid.
- [ ] Semantic generation/readiness/bounds and Browser Run/private-port consumers are integrated.
- [ ] Necessary schemas/fixtures move together; any development reset plan is explicit and scoped, or no change is documented.
- [ ] Old SDK imports, daemons, compatibility code and obsolete tests are gone from active implementation/docs.
- [ ] Config generators, image guard and actual generated types agree; no unresolved cross-child failures remain.
- [ ] Full deterministic gate and required local/image/browser checks pass; cloud acceptance remains with 193.

## Stop / report

Report preparation/recovery model, lease proof, D1/checkpoint evidence, semantic integration, complete deletion list, schema decision/reset plan, generated config/image identity, tests and cutover prerequisites. Stop at a clean integrated branch ready for 193. Do not mark the historical Test1 incident solved or deploy production.
