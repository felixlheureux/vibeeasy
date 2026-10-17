# Task 540 — Derive native runtime input types from image-owned validation schemas

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P1
**Depends on:** [539](539-standard-semantic-jsonrpc-transport.md)
**Open questions:** none

## Goal

Replace repeated native input field validators and the fabricated command/role intersection with Zod schemas that validate the exact mode and derive its checked input type, without changing native control authority or wire behavior.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `sandbox-native/native-types.mts`, supervisor/command-owner/guest-launcher input consumers; exact image-owned schema/dependency wiring |
| Necessary adjacent changes | Directly coupled unit/native and existing runner registry assertions; strict tooling compiler and docs |
| Excluded work | Source capture 473, protected receipt/namespace mechanics, public API, role lifecycle redesign, generic schema registry or new validation library |
| Environment / publication | Local deterministic/native and Git publication; 489 owns coherent rollout, 504 owns hosted continuation |

Preserve completed 532/535, task 473 and 539. A schema change is not permission to alter process containment, guest UID, filesystem guards, cancellation tombstones or source-save behavior.

## Starting map and required context

- Current native entry: supervisor mode/argv + stdin → `nativeInput` / `guestInput` in `native-types.mts` → command/role owner. Inspect every actual consumer and protected-record decoder separately.
- Existing capability: Platform already declares Zod 4.5.4 in the reviewed lock; `native-io.ts` uses it for returned results. The image helper currently has manual `record`, `string`, `integer` functions, separately written interfaces and a `CommandInput & RoleInput` result containing unused fabricated fields.
- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [reuse decision](../docs/external-dependency-research.md#dependency-and-reuse-decision), [native boundary](../docs/code-architecture.md#native-sandbox-boundary), [testing](../docs/testing.md), 539 and [493](493-agent-workspace-reliability-plan.md).
- Inspect the current installed Zod source/API and [official schema/type inference](https://zod.dev/basics). Use the repository's compatible resolved version, explicitly pinned for the image; no incidental upgrade or dependency lookup through Project source.

Record branch/base/remote, predecessor and pre-existing changes. Task 473's current capture messages are independent contracts; inspect before any shared input change and preserve them.

## Decisions and invariants

| Concern | Locked answer / exact owner / proof |
| --- | --- |
| Dependency / reuse | Reuse Zod with mode-specific schemas and inferred types; no parallel handwritten mirrors, schema engine, global registry or coercion of invalid controls. Keep library files and trusted schemas immutable/image-owned. |
| Wire and modes | Preserve existing argv/stdin entry, required/optional/null distinctions, exact error category and accepted supported inputs. The parser can combine the separately supplied mode with input internally; do not change the public/private wire to make schema authoring easier. Unused role/command fields are not fabricated as trusted facts. |
| Trust / validation | Parsing checks shape only. Platform identity, protected filesystem ownership, namespace/kernel evidence and receipt/generation matching remain their current owners. Validation success cannot establish admission or process settlement. |
| Bounds / diagnostics | Bound input before parsing; preserve numeric/byte limits and safe errors without arbitrary Zod input/issue dumps in telemetry. Retain primary plus cleanup failure and guest secret separation. |
| Runtime | Schemas and imports belong to strict runtime-tooling compiler coverage and direct Node `.mts` image execution. Worker/public DTOs remain separate where their meanings differ. |

Routine cohesive schema/helper layout and package/image installation reuse are delegated; no forced sharing of genuinely different public, guest and protected-record contracts. Apply the [no-open-question contract](../docs/task-authoring.md#no-open-questions).

## Behavior and acceptance

- [ ] AC1: Every supported native command/role/generation mode consumes a validated mode-specific type derived from one schema owner; invalid modes/fields never reach effects.
- [ ] AC2: Existing optional/null/numeric/error semantics, protected command identity, guest privileges, cancellation, output bounds and role auth remain unchanged through real native execution.
- [ ] AC3: The command/role intersection with filler facts and redundant field/type validators is removed; retained custom validation names its actual security/domain invariant.
- [ ] AC4: Immutable image dependency/lock and compiler/runner gates work; focused/native/final proof and docs are current without claiming rollout.

| Scenario / criterion | Expected result | Proof boundary |
| --- | --- | --- |
| Every supported mode, missing/invalid/unknown mode and field boundaries (AC1) | Correct validated shape or existing safe rejection before effect | Table-driven native entry schema tests; assert owned effects rather than re-testing Zod primitives |
| Nonzero, timeout/cancel, guest denial and role-auth launch (AC2) | Existing exact receipts/namespace/secret assertions retained | Existing real native I/O fixture, no fake process proof |
| Forged guest input or protected record (AC2/AC3) | Schema does not grant authority; original ownership checks still reject | Current command-owner/guest fixture and focused decoder cases |

## Implementation plan

### Milestone 1 — Migrate mode validation and coupled consumers

Inventory actual supported mode shapes, install the compatible image-owned Zod dependency and derive their types. Adapt callers exhaustively, retaining wire/errors and real ownership guards. Remove manual shape duplicates as their last caller moves.

### Milestone 2 — Prove native boundaries and remove drift

Add `native-inputs` to the existing fixed runner registry with the command below and a meaningful registry assertion; document it. Run existing native security/auth/output/settlement assertions on the rebuilt image. Review the diff for changed accepted inputs, accidental coercion, leaked diagnostics, source-capture coupling and remaining duplicate types.

## Removal and documentation

Remove superseded native shape predicates and mirror interfaces; keep narrow kernel/filesystem/domain checks that schemas cannot provide. Update native/image code architecture, relevant setup/testing and runner gate documentation. No protected record is trusted merely because it parses; no public provider types or customer dependencies are introduced.

## Verification

```runner-validation
{"checks":["complete","native-inputs"]}
```

| Gate | Exact command / target | Evidence |
| --- | --- | --- |
| Focused | Existing Platform unit runner and current native input/supervisor/command-owner test files; add the smallest schema-entry fixture if needed | AC1/AC3 with nonzero discovery and before-effect rejection |
| Required native | `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/io.runtime.test.ts` | Exact rebuilt image; retained command/role/secret/confinement cases |
| Affected / final | Strict runtime tooling/Platform typecheck, architecture/docs and registry checks; `corepack pnpm check --summarize` | Stable-input cadence and qualified reuse only |
| External | 489/504 existing native failure/guest/continuation assertions | Hosted proof stays explicitly unclaimed here |

Register the new fixed local ID before managed acceptance. Follow [testing cadence](../docs/testing.md#validation-cadence-and-closeout) and [debugging](../docs/debugging.md); required failed/unavailable native checks block completion. No extra full gate for evidence-only closeout.

## Completion and delivery

Follow [delivery](../docs/task-authoring.md#completion-and-git-delivery). Exact subject: `540-schema-validated-native-runtime-inputs`. Verify remote publication and stop at this task unless continuation is authorized.

## Completion record

Not implemented. Record starting state; mode/caller → schema/type/AC and assertion map; exact Zod/image pin and supported API; actual manual code removed and retained trust checks; focused/native/final candidates and results; docs/cleanup/closeout and verified delivery. No open questions at completion; otherwise concrete blocker and next action.
