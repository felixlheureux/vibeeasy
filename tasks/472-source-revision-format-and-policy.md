# Task 472 — Define the bounded saved-source manifest and file policy

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [500](500-website-development-validation.md)
**Open questions:** none

## Goal

Give every saved source tree one deterministic, bounded identity independent of Git commits and database snapshots.

### Why now / dependency

Execute after 500 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/development-source/manifest.ts (new internal owner)
- apps/platform/src/development-source/policy.ts (new only if needed for non-config inclusion semantics)
- packages/config/src/source-archive-policy.ts, policy.ts and public exports

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

A deterministic complete-tree format and inclusion policy is proven; do not add storage, scheduling or public status here.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [500](500-website-development-validation.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/resource-naming.md](../docs/resource-naming.md)

### Current implementation / starting map

- apps/platform/src/development-source-backups/record.ts — old archive-only internal schema
- packages/config/src/source-archive-policy.ts and policy.ts — existing 4,096-entry / 8 MiB-file / 32 MiB-tree bounds
- apps/platform/src/sandbox/source-backups.ts — current exclusions
- apps/platform/src/sandbox/local-git.ts — current Git-as-authority behavior

**Known-good pattern:** Reuse Zod internal record validation and canonical config exports; do not put R2 keys or provider metadata into public contracts.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Read the parent research for Git status/ls-files and R2 checksums. Recheck filenames/serialization supported by pinned Node 24; do not introduce a canonical-JSON library unless existing bounded deterministic serialization cannot express this fixed schema.
- **Configuration:** QuotaPolicy owns entry/file/tree/manifest limits; code owns format version, SHA-256 and unsafe-path rules. No environment-controlled security bypass.
- **Applicable rules → owner → observable proof:** Internal format is backend-owned; only the later public digest/status schema belongs in contracts (485). Browser-safe limits remain exported from config.

### Locked decisions / invariants

- One canonical sorted manifest represents complete file contents plus executable mode. Derive revision identity with SHA-256 over deterministic serialized bytes; reject duplicate paths and file/directory prefix conflicts before hashing.
- Support empty files and non-ASCII names without Unicode normalization or case-folding collisions. Paths are relative POSIX paths; reject NUL, absolute/traversal/drive paths, unsafe separators, unsupported byte encoding and excessive path bytes. No silent truncation.
- Regular files only in v1; reject symlinks/special files explicitly. Preserve executable mode while stripping setuid/setgid. Include hidden source/config and `.env.example`; exclude actual runtime secret files, `.git`, local D1, dependencies, caches/build output and capture directories by one documented policy.
- Git ignore changes cannot erase a saved file or suppress a required config/lock/migration/asset silently. Platform exclusions are a source persistence policy, not the user's Git staging state. Return the concrete unsupported path/category safely, within diagnostic bounds.

Illustrative canonical entry: `{ path: 'src/main.ts', sha256: '<64 hex>', size: 123, executable: false }`. Names are examples, not authority for a new generic manifest framework.

**Concrete exclusion audit:** start from `SOURCE_BACKUP_EXCLUSIONS` in `sandbox/source-backups.ts`: `node_modules/`, `.wrangler/`, `.vite/`, `.cache/`, `dist/`, `.data/`, `.pnpm-store/`, `.turbo/`. Retain their documented runtime/generated meaning, add `.git` and platform-owned capture/secrets, and specify root-versus-nested matching. Do not copy a pattern that accidentally excludes a source directory with the same basename; test the final policy on all four templates.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Equivalent complete source inventories produce the same bounded canonical SHA-256 revision; path, mode or byte changes change its identity, and unsafe or oversized entries are rejected before publication. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (centralize the inclusion contract) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove identity and rejection behavior) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Duplicate/colliding/escaping or unsupported entry | Reject capture/restore admission with actionable source-policy error; do not publish a reduced tree. |
| Entry, manifest or total byte limit crossed | Retain latest completed revision; expose the exact limit/category and no partial-success claim. |
| Source ignored by Git or marked assume-unchanged | Persistence policy/inventory still decides inclusion; Git metadata cannot certify absence. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Specify the internal format and parser

**Deliverable and implementation:** Implement bounded canonical serialization, SHA-256 identity, path/type/mode rules and aggregate entry/byte accounting. Derive count/size policy from the existing source-archive allocation; add an explicit bounded manifest byte allocation derived from those limits. Keep runtime/public revision projection separate.

### Milestone 2 — Centralize the inclusion contract

**Deliverable and implementation:** Move shared exclusions and source-size bounds into one owner consumed by capture/restore/export. Enumerate excluded directory roots and secret filenames, not a vague `gitignore: true`. Add fixtures for assets, hidden config, empty/binary files, lockfiles, migrations and an ignore-file change.

### Milestone 3 — Prove identity and rejection behavior

**Deliverable and implementation:** Demonstrate equivalent inventory order yields the same revision, one byte/mode/path change yields a different revision, and all bounds reject before oversized buffering. Record format/policy in architecture docs as a defined capability, not enabled autosave.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/resource-naming.md](../docs/resource-naming.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/development-source/manifest.test.ts
corepack pnpm --filter @vibeeasy/config test
```

Use fixtures exercising actual canonical parser/serializer rather than snapshots of implementation strings. Hosted transfer proof belongs to 490.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`472-source-revision-format-and-policy`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
