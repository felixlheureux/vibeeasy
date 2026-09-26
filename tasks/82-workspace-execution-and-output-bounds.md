# Task 82 — Workspace Execution and Output Bounds

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce Task-78 command-duration and stdout/stderr/log bounds at the Headless IDE runtime/application boundary without weakening unknown-outcome semantics.

```text
- existing WorkspaceRuntime/deadline/process helpers + protocol results
- <=3 milestones
- one execution timeout/truncation failure model
- no browser/code/deployment quota work
```

## Goal

Make workspace commands/log reads explicitly bounded in wall time and bytes while preserving inspect-first `execution_outcome=unknown` whenever timeout/disconnect cannot prove whether side effects occurred.

## Why now / dependency

Depends on Task 78 and the existing exec/log runtime.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/78-beta-quota-policy-foundation.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/deadlines.ts
apps/platform/src/sandbox/processes.ts
protocol exec/log result schemas
```

## Current implementation / starting map

Current code already has important foundations:

```text
OperationDeadline provides one absolute operation deadline across workspace preparation + exec;
CloudflareWorkspaceRuntime.exec passes deadline.remainingMs(EXEC_DEFAULT_CAP_MS) into runCommand;
runCommand sets remote process timeout and proc.output maxBytes/timeout;
MAX_OUTPUT_BYTES is currently a fixed 1 MiB constant;
getDevServerLogs reads a stream and stops after a local output threshold;
HeadlessIdeService maps timed_out to execution_outcome=unknown and inspect_first semantics.
```

Preserve and parameterize these mechanisms rather than replacing them with transport timers or `Promise.race` shortcuts.

## Current upstream research — revalidate before implementation

Current Workers/Sandbox execution constraints relevant here:

```text
- Worker HTTP wall time itself is not the product command deadline; connected requests can run a long time;
- provider/process timeouts must be explicit product bounds;
- Sandbox process/output APIs support bounded wait/output mechanisms in the pinned SDK;
- a local Worker timeout/disconnect does not prove a remote process failed to start or stopped;
- Workers have 128 MiB isolate memory, so accumulating large output strings before truncation is unsafe even when response bodies are otherwise not size-limited.
```

Reference current Workers limits and pinned `@cloudflare/sandbox` process APIs/source before changing timeout/output handling.

Implementation research (pinned `@cloudflare/sandbox` `0.13.0-next.751.1`): the installed `readProcessOutput` source uses one retained-byte counter for stdout and stderr together, even though the current API page describes `maxBytes` per stream side. Task 82 follows the pinned combined behavior. `output()` uses a local wait that does not terminate the process; `exec({ timeout })` supplies the remote lifetime bound. Log replay has no byte-limit option, so the reader stops and cancels after the product byte budget.

## Locked decisions / invariants

```text
- Task-78 product policy owns command wall-time/output/log limits;
- one absolute operation deadline begins before workspace preparation and is shared through retries/preparation/exec; retries never reset the budget;
- process remote timeout and local wait timeout are distinct but both bounded by the same remaining product deadline/headroom;
- timeout/disconnect/ambiguous wait never means "command definitely did not run";
- inspect-first unknown-outcome semantics remain for potentially started side-effectful commands;
- no automatic rerun of a timed-out command;
- output limits are byte limits, not JS character counts;
- capture is bounded at the provider/stream layer where possible; do not receive unlimited output and truncate only afterward;
- stdout/stderr truncation semantics are explicit and deterministic;
- logs are observation-only and must not wake compute;
- provider process IDs remain internal even if needed to read/kill/wait;
- generic telemetry never stores stdout/stderr/log bodies.
```

## Implementation decisions still open

```text
- exact Task-78 defaults/max values replacing EXEC_DEFAULT_CAP_MS/MAX_OUTPUT_BYTES;
- whether stdout/stderr share one combined byte budget or independent budgets (document semantics clearly);
- exact local wait headroom beyond remote timeout within the absolute operation deadline;
- whether dev-server logs expose line+byte range/cursor now or retain one bounded tail/replay result until a later log-cursor need is proven.
```

## Scope

### Expected to change

```text
apps/platform/src/sandbox/deadlines.ts / policy plumbing
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/ide service/result mapping only if protocol fields need truthful clarification
canonical protocol schemas/tests
focused runtime tests
```

### Do not change in this task

```text
browser/code/deployment limits
process scheduler/background-job model
workspace.exec argv/public authority model
Sandbox lifecycle
```

## External research questions

Before coding inspect the exact pinned Sandbox process types/source and answer:

```text
1. Does process `output({maxBytes})` enforce bytes while provider streams/captures, and are stdout/stderr combined or individually bounded?
2. What exactly do `timedOut`, `ProcessWaitTimeoutError`, remote command timeout, and `proc.kill()` prove about process termination/outcome?
3. Can log replay/stream options bound history at source, or must VibeEasy stop/cancel a stream after a byte budget?
4. What cancellation API is required when VibeEasy stops reading a log stream so the connection/resources are released?
```

## Engineering proof obligations

Prove:

```text
- preparation consuming most of the deadline leaves only the remaining budget for command execution; retries cannot reset it;
- a remote command timeout and a local wait timeout both map to unknown/inspect-first unless the provider proves a definitive completed result;
- a late process completion after caller-side timeout cannot be relabeled completed for the original call silently;
- stdout/stderr output never exceeds configured bytes in returned data and `truncated` is true when content was omitted;
- multibyte UTF-8 content is bounded according to encoded bytes without splitting/decoding corruption where provider APIs permit;
- log collection stops/cancels once its byte bound is reached rather than continuing to buffer discarded data;
- no output body is emitted into telemetry/error diagnostics;
- configured values are consumed from Task 78 through the authoritative runtime composition, not raw Env reads.
```

# Implementation playbook

## Milestone 1 — central-policy absolute command deadline

### Deliverable

Existing `OperationDeadline` uses Task-78 command/operation policy and remains one deadline across prepare/retry/exec/wait.

### Implementation direction

Parameterize composition rather than deleting the current deadline abstraction. Ensure every retry obtains `remainingMs()` from the same deadline. Do not use `Promise.race(setTimeout)` as the only cancellation mechanism when the remote process has its own timeout API.

### Validate before continuing

Fake-clock/runtime tests consume time during preparation/retry and prove command receives only remaining budget; timeout remains unknown-outcome.

## Milestone 2 — provider-layer command output bounds

### Deliverable

`runCommand` returns output bounded according to policy with truthful truncation and no extra memory accumulation.

### Implementation direction

Use Sandbox `proc.output` max-byte support when its pinned semantics are verified. Normalize provider timeout/truncation fields but preserve outcome distinction. Kill on wait-timeout only as cleanup; successful `kill()` after timeout does not retroactively prove whether earlier side effects occurred.

### Validate before continuing

Runtime tests cover huge stdout, huge stderr, mixed/multibyte output, command timeout, wait timeout, and normal completion.

## Milestone 3 — dev-server log bound

### Deliverable

Observation-only logs stop collecting at the configured byte bound and expose truncation safely.

### Implementation direction

Cancel/release stream reader after reaching bound. Bound while appending bytes/chunks, not using final `string.length` after decoded output has already grown. Preserve no-wake semantics.

### Validate before continuing

Noisy log fixture remains memory/bound safe and reader cleanup occurs.

# Prohibited shortcuts specific to this task

```text
- new timeout for every preparation retry;
- `Promise.race` timeout that leaves an unbounded remote process with no provider timeout;
- treat successful `proc.kill()` as proof the timed-out command had no side effects;
- collect unlimited stdout/stderr/logs then `.slice()` the final string;
- byte limit implemented with JS UTF-16 `.length` only;
- swallow process/output wait failures into exit_code=0/ordinary failure;
- copy stdout/stderr to telemetry for debugging;
- arbitrary output polling sleeps.
```

# Failure / recovery cases to implement

```text
preparation consumes deadline
remote process exceeds timeout
local output wait exceeds deadline
process result arrives after caller timed out
stdout/stderr exceeds byte bound
multibyte output at truncation boundary
logs exceed byte bound
runtime/provider disconnect with uncertain command outcome
```

# Tests

```text
one absolute deadline across prepare/retries/exec
timeout/disconnect unknown outcome
bounded stdout/stderr with truncated=true
multibyte output remains valid
bounded logs stop stream consumption
no silent truncation
retry metadata remains inspect-first
no customer output in telemetry
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Acceptance criteria

- [x] command duration is bounded by one central-policy absolute deadline;
- [x] preparation/retries do not reset the deadline;
- [x] timeout/ambiguous provider failures preserve unknown-outcome semantics;
- [x] command/log outputs are bounded during capture/streaming, not only after collection;
- [x] truncation is explicit and byte-correct;
- [x] generic telemetry never ingests customer output;
- [x] `corepack pnpm check` is green.

# Stop condition

Stop when workspace execution/output cost is bounded; do not touch browser/code/deployment limits.

# Non-goals

```text
- No command scheduler.
- No browser/code quotas.
- No automatic retry of uncertain commands.
- No general persistent log service.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- absolute-deadline path reused:
- provider timeout/outcome mapping:
- byte-bound capture proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
