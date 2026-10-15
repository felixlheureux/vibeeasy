# Task 492 — Reset development resources and retire DB snapshot storage

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [529](529-workspace-request-budget-acceptance.md)
**Open questions:** none

## Goal

Remove the snapshot storage infrastructure and start development cleanly. **All existing VibeEasy development data and affected resources may be deleted and recreated if simpler**, including old Projects, source/checkpoints, DB snapshots, local/deployed development database contents and build artifacts. A full VibeEasy development stack reset is allowed when the current tooling makes that simpler than selective cleanup. No data export, restore, migration, parallel bucket, legacy state reader or archived documentation is required.

This is not an instruction to preserve old shared artifacts. It is also not a production rollout: identify the development target and keep production/unrelated accounts outside this operation. Keep the operational tooling/credentials/backend needed to execute and track the reset; they are current infrastructure, not a legacy feature.

**Environment distinction:** a Project's Live release or app D1 database hosted in the VibeEasy development environment is still disposable development data for this reset. The separate production environment and unrelated accounts are excluded; do not confuse a dev Project's Live label with that environment boundary.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

Own only the stated outcome and the named implementation/verification boundaries. Adjacent exports, tests and docs may change only to deliver it. Preserve unrelated work, exact fixture ownership and the exclusions in the decisions below.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 clean removal. **Recorded admission:** Planned; executable.
**Parent:** [471](471-background-source-autosave-plan.md). **After:** [529](529-workspace-request-budget-acceptance.md), following 491/503. Its local request-budget gate must pass before this reset; hosted confirmation remains with 504. **Before:** [489](489-source-autosave-clean-development-cutover.md), then [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read AGENTS.md; TEMPLATE.md; docs/{task-authoring,configuration,platform-infrastructure,local-development,resource-naming,testing,debugging}.md; infra/README.md; tasks 491/503/489; and the current source/config rather than stale resource labels.

### Current implementation / confirmed audit

At d8a8ce9346010c7e74fa9b911a58cac2a538dca1:

- apps/platform/scripts/wrangler-config.ts binds DEVELOPMENT_DB_SNAPSHOTS, DEVELOPMENT_SOURCE_BACKUPS and DEPLOYMENT_ARTIFACTS to the same snapshots-dev bucket in development.
- apps/platform/src/development-db-snapshots/service.ts writes SQL objects under development-db/v1/<projectId>/<sha256>.sql.
- infra/modules/cloudflare-platform/main.tf declares cloudflare_r2_bucket.development_db_snapshots with name snapshots-dev/prd and prevent_destroy.
- infra/modules/cloudflare-platform/outputs.tf and infra/environments/{development,production}/outputs.tf expose development_db_snapshot_bucket_name.
- packages/config/src/{policy,contract}.ts owns snapshot-only allocation/timeout/override values; 491 removes the feature settings/binding.
- infra/README.md and docs/platform-infrastructure.md describe the old shared bucket and source/DB snapshot responsibilities.
- The OpenTofu backend bucket vibeeasy-opentofu-state is a separate operational resource. Do not delete the state needed to perform the reset before managed resources are destroyed; preserve coherent management of the replacement.

These are starting owners. Recheck actual deployed bindings, IaC state and prefixes before effect; no runtime inspection or deletion was performed while authoring this task.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: development infrastructure is ready for the new source-only architecture, with the old snapshot resources/data removed. Three coupled boundaries: typed deployment configuration, infrastructure declarations and the actual development reset. At most three milestones. No data-migration mechanism or backward-compatible infrastructure owner. If unrelated infrastructure work appears, split it; do not expand beyond the authorized VibeEasy development reset.

A/B: use current EnvironmentConfig/Wrangler projections, existing scripts/infra.ts/OpenTofu environment roots and documented development rollout tools. C: stop old producers before deletion; inspect actual resource state after unknown delete/apply outcomes. D: resolve exact VibeEasy development account/environment; never infer scope from a bucket name alone or print secrets. E: official R2 deletion requirements and current pinned OpenTofu/provider behavior govern effects. F: no new tuning/retry clocks; resource coordinates retain one canonical owner. G: generated config, reviewed infrastructure plan, actual resource listing and a fresh provisioning check prove removal, not comments or an empty mock.

### Locked decisions / scope

493 expands this same clean reset to retired ProjectCoordinator/ProjectMaintenance development namespaces and state. Consume 503's exact provider-supported retirement inventory, stop old writers and verify actual resource absence. Preserve/recreate the current ProjectSandbox owner and current source/artifact storage. Binding removal or a deleted IaC declaration is not deletion evidence; record actual effects here. Do not build a state migrator or deploy a forwarding class.

1. Prefer a clean replacement of the affected development bucket/Project state over selective object migration. Shared old source/build data may be discarded. Stop old writers, empty/remove the obsolete bucket, provision correctly named current source/artifact storage and regenerate bindings.
2. Use a current semantic infrastructure owner, e.g. project_artifacts and project_artifacts_bucket_name, with environment coordinates from the established config seam. Source revisions and deployment artifacts may share this private storage with separate current bindings/prefixes. Do not recreate a DEVELOPMENT_DB_SNAPSHOTS binding, dev-snapshot table or snapshot-only bucket.
3. Remove obsolete bucket/output/binding names, feature-only environment entries, lifecycle/notification rules and dedicated credentials/permissions where they actually exist. Shared permissions still needed for current R2/source/deployment operations remain current, not a compatibility layer.
4. Remove old feature-specific docs/history copies and incoming links. No archived snapshot instructions, deprecated aliases or future-feature placeholders. If snapshots are reintroduced later, design them against the then-current architecture.
5. The broad dev reset is already authorized. Do not request another approval merely to preserve old dev data. Use current provider/tool approval controls if actually required; do not bypass them.
6. Actual absent/deleted resources, new resource identity and writer shutdown must be evidenced. A removed declaration or state entry alone does not delete a cloud object. Do not conceal partial deletion with success-shaped cleanup.

**Expected to change:** apps/platform/scripts/wrangler-config.ts and generated config/types as required; infra/modules/cloudflare-platform/{main,outputs}.tf; environment-root outputs/current declarations; current infrastructure/config/setup docs; narrow existing config/infra proofs. **May change:** existing reset/deploy command wiring where essential. **Do not change:** production runtime/data, unrelated account resources, or source/production business semantics.

Open choices: exact current resource name and whether a whole dev stack reset is simpler than an affected-resource reset. Retaining/migrating obsolete development data is not a requirement.

### External research

- [Cloudflare R2 delete bucket](https://developers.cloudflare.com/api/resources/r2/subresources/buckets/methods/delete/): deletion requires an empty bucket, no in-progress multipart uploads and no notification rules. Consequence: stop producers and remove these before claiming bucket removal.
- [Cloudflare delete objects](https://developers.cloudflare.com/r2/objects/delete-objects/): use supported bounded deletion/emptying operations; verify final provider state, including paginated listings.
- [OpenTofu resource behavior](https://opentofu.org/docs/language/resources/behavior/): deleting/replacing declarations changes the resource plan. Consequence: inspect the exact development plan and current prevent_destroy handling; no blind state rm that leaves resources orphaned.
- Read installed OpenTofu/Cloudflare provider versions and current scripts/infra.ts command interface before running. No provider upgrade, state migration or compatibility moved-block is required to preserve deleted development data.

## Behavior and acceptance

- [ ] AC1: Exact VibeEasy development reset scope/candidate is recorded; obsolete dev contents need no preservation or migration.
- [ ] AC2: Old producers are stopped and cannot recreate snapshot objects/state.
- [ ] AC3: DB snapshot objects/resources, binding/config/output names and feature-only permissions/rules are actually removed.
- [ ] AC4: Current source/artifact infrastructure is freshly provisioned under the new semantic owner; no parallel legacy bucket/path remains.
- [ ] AC5: IaC state, generated configuration and actual provider state agree; no orphaned or ambiguously deleted resource is called complete.
- [ ] AC6: Obsolete docs/references are deleted or rewritten with valid links; no feature stub/archive/compatibility layer remains.
- [ ] AC7: 489 has the clean target and exact handoff; no production or unrelated-account effect occurred.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery

| Condition | Required action |
| --- | --- |
| Bucket has data from old source/builds as well as DB snapshots | Delete/recreate it under the authorized development reset if simpler; no migration/preservation needed |
| Resource destruction is blocked by provider policy or prevent_destroy | Resolve the documented development resource/config owner; report actual block if permissions reject, never silently orphan |
| Delete/apply response is unknown | Inspect actual resource/state before resuming the same reset |
| Wrong environment/account is selected | Correct the target before mutation; dev-reset authorization is not production authorization |
| Old producer is still running | Stop/disable it before final emptying and prove it cannot recreate the removed state |
| Documentation still points at removed feature owners | Delete/rewrite the obsolete document and repair links; do not add a legacy alias/archive |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Prepare the clean target/configuration

**Deliverable:** current-source configuration and an exact development reset/recreation plan.

Reconcile 491's removed binding/settings with the new source/artifact storage owner. Update module/root outputs and all consuming projections/docs. List the actual account, environment root, resources to destroy and replacements to create. The inventory proves target scope; it is not an object-by-object preservation project.

Run the existing config/infra validation and review the saved development plan. A declaration removal involving prevent_destroy must be handled intentionally in the owning configuration through the documented reset procedure. Do not broadly remove protection from unrelated resources.

### Milestone 2 — Stop old writers and reset development

**Deliverable:** obsolete snapshot storage/data/resources actually absent and new empty infrastructure ready.

Stop the old development Worker/Workflow/container producers through supported control points, including jobs that could recreate old objects. Existing dev work need not be saved: it is deliberately discarded by this authorized reset. Execute the selected development reset, empty/delete the obsolete shared bucket if replacing it, and create the new source/artifact resource through current IaC.

Clear obsolete snapshot-specific cloud/local test resources, configuration entries and permissions using their owners. A full dev reset may recreate accounts/Projects/DB state; do not build a legacy importer to avoid doing so. Preserve only current operational prerequisites required to recreate the stack.

On ambiguous effect results, inspect actual resources and finish the same reset safely. Do not keep retrying a destructive command without checking which parts already completed.

### Milestone 3 — Verify absence and hand off fresh deployment

**Deliverable:** zero active snapshot infrastructure references and a concrete fresh-target handoff to 489.

Check generated Worker bindings and IaC outputs contain only current owners. Verify the old snapshot bucket/prefix/resource identities are gone and the replacement source/artifact bucket uses its current semantic name/configuration. The old shared dev contents may all be discarded; do not retain the old bucket or move its data to preserve legacy state.

Reconcile deployed resource listings, multipart uploads, relevant rules and the updated state. Verify no running old producer can write snapshots again. Pass the new resource identities, clean DB/schema target and exact candidate to 489; development can stay stopped until that fresh deployment is complete.

## Removal and documentation

### Documentation impact

Update infra/README.md and active infrastructure/config/setup docs to the new resource ownership and clean-start commands. Delete obsolete snapshot-specific guides/task-history copies and repair incoming links. Existing Git history is sufficient; do not maintain a legacy archive in the current checkout.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

Use existing runner/command discovery from package.json and scripts/infra.ts. From repo root:

~~~bash
corepack pnpm --filter @vibeeasy/config test
corepack pnpm config:scan
corepack pnpm check:architecture
corepack pnpm docs:check
~~~

Run the existing infrastructure format/validate/plan workflow for the development root and record the exact commands; do not invent an apply flag or target. Assert new generated R2 binding/output names and absence of DEVELOPMENT_DB_SNAPSHOTS. Verify actual provider resource absence/recreation, not just a mock/config test. 489 performs the coherent new deployment/full deterministic gate; 490 verifies hosted normal source and production-database behavior on newly created fixtures.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`492-development-db-snapshot-resource-retirement`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Stop after the clean infrastructure handoff; continue at 489. Report **Implemented; Engineering evidence; Research; Tests; Failure/recovery evidence; Provider/cloud; Docs impact; Deviations; Follow-ups; Debug residues** with actual removed/new resource IDs, selected dev scope, reset commands, provider-state verification and any unresolved block. Do not claim application rollout before 489.
