# Task 540 — Derive native runtime input types from image-owned validation schemas

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: Every supported native command/role/generation mode consumes a validated mode-specific type derived from one schema owner; invalid modes/fields never reach effects.
- [x] AC2: Existing optional/null/numeric/error semantics, protected command identity, guest privileges, cancellation, output bounds and role auth remain unchanged through real native execution.
- [x] AC3: The command/role intersection with filler facts and redundant field/type validators is removed; retained custom validation names its actual security/domain invariant.
- [x] AC4: Immutable image dependency/lock and compiler/runner gates work; focused/native/final proof and docs are current without claiming rollout.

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

Completed on `main` from `85b59d2d` (`origin/main`). Task 539 was complete; task 473 source capture remained intact. The fresh run began with the uncommitted task-540 candidate from the prior attempt, no staged changes and no local commits ahead of the remote. The prior failed native checks remain historical evidence, not passes.

- AC1/AC3: `sandbox-native/native-types.mts` owns image-locked Zod 4.5.4 schemas and inferred guest, command launch/control, role and generation mode types. The supervisor dispatches on the parsed internal mode without changing the wire. Removed the command/role intersection and repeated native shape predicates. Protected records, command identity, namespace, receipt, guest UID and role generation checks remain at their existing owners. Native entry tests reject malformed input before runtime state and preserve safe error categories.
- AC2 and investigation: The original `io.runtime.test.ts` fixture reused one admitted Project after deliberate source or role failures. A controlled comparison image restored all three native helper files to committed `HEAD` while retaining the current Worker/test code; its source and stale-role cases reproduced the same `ownership_revoked` failures. The native schema therefore did not cause those failures. The fixture now uses a fresh admitted Project for independent corruption/denial cases, retains live-process and record assertions, explicitly verifies that an unacknowledged failed spawn fences another launch, and keeps post-acknowledgement exit recovery under one owner. After physical reset it renews the settled fixture admission before launching into a new generation. Production admission/retry classification was not relaxed. Semantic phase tracing showed multiple real protocol failure cases complete before the original 60-second aggregate fixture timeout; the complete journey passed with a 120-second test budget. Removed all phase probes afterward.
- AC4: The development image installs the exact image-owned Zod lock beside direct Node `.mts` helpers, isolated from Project source. Platform strict runtime-tooling typecheck, architecture/docs checks and the fixed `native-inputs` runner command cover the image contract. Current documentation describes this ownership without claiming rollout. The schema errors are projected to fixed categories without leaking Zod issues or input; the existing stdin byte bound still precedes parsing. [Official Zod schema/type inference](https://zod.dev/basics) and the installed 4.5.4 integer/tuple implementation informed the migration; no new dependency family or provider call was added.
- Design review: Supervisor owns argv/stdin framing and safe error projection, Zod schemas own input shape, and native command/role owners retain protected records and process authority. Control modes no longer claim fabricated guest fields. The real-image suite retains nonzero, cancellation, output, guest denial, role auth and confinement cases; 489/504 remain the separate hosted acceptance owners. No source-capture or semantic transport implementation changed.
- Verification on final code and image `sha256:04a85e703041e5b4f3f888a063f9388425f58028a56a75473e9904d2152687d8`: focused repaired native cases 8/8; required full `io.runtime.test.ts` 32/32 in 260.47 seconds, 80 owned container creations and zero residue; Platform typecheck passed; `corepack pnpm check --summarize` passed 40/40 tasks with five qualified cache hits (`.turbo/runs/3KppCJJmVP5w0kfqg24u6lu8EW2.json`). The prior 21/29 and 1/6 selected failures were investigated and superseded by these final checks. No cloud test, deployment, migration, infrastructure apply or hosted fixture ran.
- Closeout: Only task evidence and queue/generated view changed after successful code gates; their validation inputs stayed unchanged. Temporary comparison config/image and semantic probes were removed. Metadata checks and remote publication are reported in the delivery result. Open questions: none.
