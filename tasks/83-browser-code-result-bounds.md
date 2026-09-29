# Task 83 — Browser and Code Result Bounds

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce the Task-78 configured public result limits across already-implemented Browser observation and TypeScript semantic read surfaces without changing their provider/runtime architecture.

```text
- Browser inspect/events + Code outline/references/diagnostics application results
- 2 existing read-only domains sharing one bounded-result invariant
- <=3 milestones
- no provider/session/runtime redesign
```

## Goal

Make every potentially large Browser and Code observation result enforce central beta limits **while producing/normalizing the result**, with truthful truncation/cursor/gap semantics and no transport-only slicing.

## Why now / dependency

Depends on Tasks 72, 75–78. This runs only after the real Browser/Code result shapes exist.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/72-browser-inspect-and-bounded-events.md
tasks/75-typescript-semantic-runtime-and-outline.md
tasks/76-typescript-definition-and-references.md
tasks/77-typescript-diagnostics-and-edit-synchronization.md
tasks/78-beta-quota-policy-foundation.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
actual Browser/Code application-service result builders after Tasks 72/75–77
```

## Locked decisions / invariants

```text
- Task-78 policy is the only tunable product-limit source;
- domain/application result construction owns bounds; MCP/REST adapters merely serialize the already-bounded result;
- bounds are applied incrementally/during normalization wherever the provider result can be streamed/traversed, not after building giant arrays/strings;
- byte limits use encoded bytes where content size matters; count/depth limits are explicit separately;
- truncation is never silent;
- cursors/continuations are used only when stable ordering + query/generation identity make them truthful;
- browser event cursors preserve Task-72 gap/truncation semantics;
- Code reference/diagnostic continuation, **if those tools actually expose continuation**, preserves Task-76/77 Project/query/workspace-generation binding; truncation-only beta results must not grow a cursor mechanism just for this task;
- a max result option from a caller may request **less** than policy max, never more;
- source/DOM/console/diagnostic/symbol strings remain untrusted data;
- no provider/internal identifiers are added as cursor/debug helpers;
- errors/results themselves remain bounded; do not return thousands of validation-field errors for oversized content.
```

## Implementation decisions still open

```text
- exact helper placement for small byte/count budget accounting shared only where the semantic is truly identical;
- exact public default/max fields already introduced by Tasks 72/75–77;
- whether any current provider API supports source-level max limits that can reduce upstream work safely.
```

## Scope

### Expected to change

```text
Browser inspect/event normalization/buffer policy plumbing
Code outline/reference/diagnostic normalization policy plumbing
canonical schemas/default/max validation where values are caller-selectable
focused contract/runtime tests
```

### Do not change in this task

```text
Browser session lifecycle/interaction/screenshot architecture
semantic runtime lifecycle/freshness model
Task-36 snapshot bounds
provider acquisition APIs
```

## Engineering proof obligations

Prove:

```text
- caller cannot exceed policy max by passing a larger limit;
- browser noisy-event/page-summary processing stops/bounds work before unbounded output is materialized;
- stale browser cursor still preserves Task-72 gap semantics under tighter Task-78 limits;
- outline traversal stops at count/depth/text budgets rather than constructing the whole provider tree first;
- if references expose continuation, it remains bound to Project/query/semantic generation and pages cannot collectively expose a different mutable snapshot silently; otherwise explicit truncation remains truthful without inventing pagination;
- diagnostic normalization bounds count + individual message + total text budget before MCP serialization;
- provider results exceeding bounds do not cause Worker memory growth proportional to the full public payload where avoidable;
- both REST/MCP see identical bounded application results;
- normalized manifest marks bounded tools consistently with actual behavior.
```

# Implementation playbook

## Milestone 1 — Browser result policy wiring

### Deliverable

Task-72 event/page observation consumes Task-78 limits for events, text bytes, semantic nodes/depth, and caller-requested max values.

### Implementation direction

Keep bounds where Task 72 owns buffering/normalization. Do not move them to MCP handlers. Overflow must update `truncated`/gap/cursor metadata consistently.

### Validate before continuing

Noisy browser fixtures exceed every bound and prove returned/memory-visible normalized data stays within limits.

## Milestone 2 — Code semantic result policy wiring

### Deliverable

Outline/references/diagnostics consume central count/text/depth/deadline-related result bounds without breaking their Task-75–77 semantic freshness/continuation models.

### Implementation direction

Apply count/text budgets during provider normalization. Preserve Project/query/generation identifiers privately only where continuation already exists and requires validation. Never create continuation state merely for symmetry, and never create a single giant source excerpt/result only to drop it later.

### Validate before continuing

Large outline/reference/diagnostic fixtures hit each limit with explicit truncation/continuation and no external-path/provider leak.

## Milestone 3 — public-contract/default-max regression

### Deliverable

Canonical Zod schemas + normalized MCP manifest encode default/max behavior and reject caller overrides beyond product policy.

### Validate before continuing

REST/MCP parity tests plus manifest tests prove bounded metadata matches runtime behavior.

# Prohibited shortcuts specific to this task

```text
- `.slice(0, max)` in MCP after service returned thousands of items;
- JSON stringify full result to measure bytes, then truncate;
- one generic pagination cursor shared across unrelated browser/code domains;
- plain offset cursor over mutable semantic/browser history without generation/query binding;
- caller `limit` trusted without clamping/rejecting above policy max;
- truncating strings by JS code-unit length when a byte limit is promised;
- adding provider IDs to make cursor state easier.
```

# Failure / recovery cases to implement

```text
caller requests over-max value
noisy browser ring/page summary overflow
cursor becomes stale after ring eviction
huge/deep outline
reference result continuation after semantic generation changes
large diagnostic messages/count
multibyte content at byte boundary
```

# Tests

```text
noisy browser event/page stream bounded during normalization
large outline traversal bound
large reference set with truthful continuation
large diagnostic count/message totals
caller over-max rejection/clamp according to schema contract
UTF-8 byte-bound correctness
REST/MCP identical bounded result
normalized manifest bounded flags agree
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

Update `docs/agent-interface.md` only for durable default/max/cursor semantics that are public. Do not document internal buffer sizes unless they affect the public contract.

# Acceptance criteria

- [x] Browser inspect/events obey Task-78 bounds during buffering/normalization;
- [x] Code outline/references/diagnostics obey Task-78 bounds during normalization;
- [x] truncation/gap/continuation semantics remain explicit and Project-generation-safe;
- [x] callers cannot request beyond hard product limits;
- [x] REST/MCP adapters cannot bypass application-level bounds;
- [x] `corepack pnpm check` is green.

# Stop condition

Stop when high-volume read-only agent surfaces are bounded consistently; Task-36 snapshot bounds remain owned by Tasks 84–87.

# Non-goals

```text
- No browser/session quotas.
- No semantic-runtime redesign.
- No development DB snapshot enforcement.
- No generic pagination framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- bounds applied at:
- byte/count/depth model:
- cursor/generation safety proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
