# Task 472 — Define the bounded saved-source manifest and file policy

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [470](470-remaining-error-visibility-acceptance.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Give every saved source tree one deterministic, bounded identity independent of Git commits and database snapshots.

## Why now / dependency

Execute after 470 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/resource-naming.md](../docs/resource-naming.md)

## Current implementation / starting map

- apps/platform/src/development-source-backups/record.ts — old archive-only internal schema
- packages/config/src/source-archive-policy.ts and policy.ts — existing 4,096-entry / 8 MiB-file / 32 MiB-tree bounds
- apps/platform/src/sandbox/source-backups.ts — current exclusions
- apps/platform/src/sandbox/local-git.ts — current Git-as-authority behavior

**Known-good pattern:** Reuse Zod internal record validation and canonical config exports; do not put R2 keys or provider metadata into public contracts.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Read the parent research for Git status/ls-files and R2 checksums. Recheck filenames/serialization supported by pinned Node 24; do not introduce a canonical-JSON library unless existing bounded deterministic serialization cannot express this fixed schema.
- **Configuration:** QuotaPolicy owns entry/file/tree/manifest limits; code owns format version, SHA-256 and unsafe-path rules. No environment-controlled security bypass.
- **Applicable rules → owner → observable proof:** Internal format is backend-owned; only the later public digest/status schema belongs in contracts (485). Browser-safe limits remain exported from config.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- One canonical sorted manifest represents complete file contents plus executable mode. Derive revision identity with SHA-256 over deterministic serialized bytes; reject duplicate paths and file/directory prefix conflicts before hashing.
- Support empty files and non-ASCII names without Unicode normalization or case-folding collisions. Paths are relative POSIX paths; reject NUL, absolute/traversal/drive paths, unsafe separators, unsupported byte encoding and excessive path bytes. No silent truncation.
- Regular files only in v1; reject symlinks/special files explicitly. Preserve executable mode while stripping setuid/setgid. Include hidden source/config and `.env.example`; exclude actual runtime secret files, `.git`, local D1, dependencies, caches/build output and capture directories by one documented policy.
- Git ignore changes cannot erase a saved file or suppress a required config/lock/migration/asset silently. Platform exclusions are a source persistence policy, not the user's Git staging state. Return the concrete unsupported path/category safely, within diagnostic bounds.

Illustrative canonical entry: `{ path: 'src/main.ts', sha256: '<64 hex>', size: 123, executable: false }`. Names are examples, not authority for a new generic manifest framework.

**Concrete exclusion audit:** start from `SOURCE_BACKUP_EXCLUSIONS` in `sandbox/source-backups.ts`: `node_modules/`, `.wrangler/`, `.vite/`, `.cache/`, `dist/`, `.data/`, `.pnpm-store/`, `.turbo/`. Retain their documented runtime/generated meaning, add `.git` and platform-owned capture/secrets, and specify root-versus-nested matching. Do not copy a pattern that accidentally excludes a source directory with the same basename; test the final policy on all four templates.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/development-source/manifest.ts (new internal owner)
- apps/platform/src/development-source/policy.ts (new only if needed for non-config inclusion semantics)
- packages/config/src/source-archive-policy.ts, policy.ts and public exports

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, human-only active-workspace preview rules, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Specify the internal format and parser

**Deliverable and implementation:** Implement bounded canonical serialization, SHA-256 identity, path/type/mode rules and aggregate entry/byte accounting. Derive count/size policy from the existing source-archive allocation; add an explicit bounded manifest byte allocation derived from those limits. Keep runtime/public revision projection separate.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Centralize the inclusion contract

**Deliverable and implementation:** Move shared exclusions and source-size bounds into one owner consumed by capture/restore/export. Enumerate excluded directory roots and secret filenames, not a vague `gitignore: true`. Add fixtures for assets, hidden config, empty/binary files, lockfiles, migrations and an ignore-file change.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove identity and rejection behavior

**Deliverable and implementation:** Demonstrate equivalent inventory order yields the same revision, one byte/mode/path change yields a different revision, and all bounds reject before oversized buffering. Record format/policy in architecture docs as a defined capability, not enabled autosave.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Duplicate/colliding/escaping or unsupported entry | Reject capture/restore admission with actionable source-policy error; do not publish a reduced tree. |
| Entry, manifest or total byte limit crossed | Retain latest completed revision; expose the exact limit/category and no partial-success claim. |
| Source ignored by Git or marked assume-unchanged | Persistence policy/inventory still decides inclusion; Git metadata cannot certify absence. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/development-source/manifest.test.ts
corepack pnpm --filter @vibeeasy/config test
```

Use fixtures exercising actual canonical parser/serializer rather than snapshots of implementation strings. Hosted transfer proof belongs to 490.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/resource-naming.md](../docs/resource-naming.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (specify the internal format and parser) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (centralize the inclusion contract) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove identity and rejection behavior) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

A deterministic complete-tree format and inclusion policy is proven; do not add storage, scheduling or public status here.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

