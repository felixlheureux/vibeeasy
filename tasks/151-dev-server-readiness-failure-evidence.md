# Task 151 — Dev-Server Readiness Failure Evidence

**Priority:** P0 — Task-146 prerequisite reliability/diagnostic fix

## Task-size gate — must pass before implementation

One outcome: make generated-application port-readiness failures preserve enough runtime evidence to distinguish timeout, early exit, and startup failure before the owned process is killed.

```text
- workspace dev-server startup seam only
- Cloudflare Sandbox process readiness/status/output
- <=3 milestones
- one startup-failure evidence model
- no general observability redesign
```

## Goal

When `workspace.ensure` cannot make the generated application ready on port 5173, preserve the actual Cloudflare/process failure class and bounded private startup evidence, map it to correct workspace availability semantics, then clean up the owned process without collapsing the failure to `internal.unexpected`.

## Why now / dependency

Task-146 final cloud acceptance observed:

```text
cloud preflight passed
→ workspace.ensure
→ generated application did not become ready on port 5173 within 60 s
→ public internal.unexpected / inspect_first
→ semantic assertions never ran
```

Current `startDevServer()` does:

```text
sandbox.exec(pnpm dev)
→ waitForPort(5173)
→ catch
→ kill process
→ throw generic Error("Dev server failed to become ready...")
```

That destroys the distinction between early exit, a still-running readiness timeout, provider wait failure, Vite startup error, and HTTP readiness mismatch.

Task 147–149 later owns the repository-wide observability simplification. This task is intentionally narrower so Phase G cloud acceptance can classify its prerequisite failure now.

## Required context

Read:

```text
tasks/146-code-intelligence-cloud-acceptance.md
tasks/141-cold-project-workspace-ensure-reliability.md
tasks/147-private-observability-simplification.md
tasks/TEMPLATE.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/errors.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/ide/service.ts
apps/platform/src/errors.ts
tests/cloud/workspace-cold-ensure.cloud.test.ts
tests/cloud/code-intelligence.cloud.test.ts
```

## Current upstream research — revalidate before implementation

Verify pinned Cloudflare Sandbox SDK behavior from official docs/source/types:

```text
waitForPort(port, { timeout, mode: "http", status })

ProcessReadyTimeoutError
ProcessExitedBeforeReadyError
ProcessAbortedError

process status/listProcesses/getProcess
process output/log APIs
```

Important distinction:

```text
Sandbox portReadyTimeoutMS
  = Sandbox/container API readiness

workspace.devServerReadyTimeoutMs
  = generated application/Vite readiness on port 5173
  current default 60 s
```

Do not change the application timeout just to match the provider container-start default.

## Current implementation / starting map

```text
HeadlessIdeService.ensure
→ WorkspaceRuntime.ensure
→ WorkspaceManager.ensure
→ startDevServer
→ sandbox.exec(pnpm dev)
→ process.waitForPort(5173)
```

The process is VibeEasy-owned and may be killed after failed startup, but evidence must be captured before cleanup.

## Locked decisions / invariants

```text
- waitForPort remains the supported readiness primitive;
- preserve the exact original readiness exception as cause;
- inspect/capture bounded evidence before killing the process;
- distinguish early exit vs readiness timeout where the pinned SDK exposes it;
- private startup evidence never enters public REST/MCP error details;
- unknown provider outcome remains truthful if process state cannot be established;
- diagnostic/output retrieval failure cannot replace the primary readiness failure;
- cleanup failure cannot replace the primary readiness failure;
- no timeout increase without evidence that startup is healthy but legitimately slower;
- do not implement Task-147/148/149 global observability redesign here;
- do not attach full environment/request/provider objects.
```

## Implementation decisions still open

```text
- exact small private startup-evidence shape;
- exact process status API from the pinned SDK;
- bounded startup-output size and existing policy/helper reuse;
- exact VibeEasy mapping for definite early exit vs readiness timeout vs outcome-unknown;
- minimal current diagnostic-context integration pending Tasks 148–149.
```

## Engineering proof obligations

Prove:

```text
- ProcessExitedBeforeReadyError preserves original type/cause;
- readiness timeout with running process is distinguishable from early exit;
- bounded stdout/stderr is captured before kill when available;
- output/status capture failure preserves the primary error;
- kill failure preserves the primary error;
- public response contains no stdout/stderr/provider payload;
- understood startup-readiness failure maps to workspace availability semantics, not internal.unexpected;
- successful startup behavior is unchanged;
- no arbitrary sleep is introduced;
- existing cold-ensure retry/recycle behavior remains intact.
```

# Implementation playbook

## Milestone 1 — classify readiness failures

### Deliverable

`startDevServer` distinguishes the pinned SDK readiness failures and retains the original exception.

Conceptually:

```text
waitForPort fails
→ classify exact SDK failure
→ inspect process state
→ capture bounded output/status
→ cleanup owned process
→ throw typed/wrapped workspace failure preserving cause
```

## Milestone 2 — map workspace semantics + private evidence

### Deliverable

Workspace ensure surfaces a safe workspace availability error while private evidence retains phase, failure kind, process state when known, bounded startup output/category, duration, and original cause.

Use the current mechanism minimally; Tasks 148–149 may later simplify it.

## Milestone 3 — focused cloud ensure proof

### Deliverable

Run a focused real-cloud `workspace.ensure` smoke.

If it fails again, the evidence must answer:

```text
did the process exit?
was it still running at 60 s?
what bounded startup output existed?
what exact waitForPort class occurred?
```

Only then reconsider timeout policy.

## Prohibited shortcuts

```text
- increase devServerReadyTimeoutMs immediately;
- sleep before waitForPort;
- throw a generic replacement Error;
- kill before collecting available evidence;
- return startup logs publicly;
- log the whole process/environment object;
- implement broad observability redesign here.
```

## Failure / recovery cases

```text
process exits before ready
process remains running but readiness times out
status inspection fails
output retrieval fails
kill fails
provider wait outcome unknown
successful cold startup
```

## Tests

```text
ProcessExitedBeforeReadyError classification
ProcessReadyTimeoutError classification
running-vs-exited evidence
bounded output capture
output failure preserves primary
kill failure preserves primary
public response contains no output
workspace.unavailable mapping
success regression
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check

# focused real-cloud workspace.ensure smoke
```

## Acceptance criteria

- [x] readiness failures preserve the original pinned-SDK cause;
- [x] early exit and readiness timeout are distinguishable;
- [x] bounded process evidence is captured before cleanup where available;
- [x] understood readiness failures no longer collapse to generic internal.unexpected;
- [x] public responses remain free of startup output/provider internals;
- [x] successful workspace.ensure behavior is unchanged;
- [x] deterministic tests pass;
- [x] focused cloud ensure succeeds or returns newly classified actionable evidence;
- [x] timeout stays unchanged unless measured evidence justifies a separate change.

Completed on 2026-09-29 in development release `11c3b7c`. Pinned Sandbox SDK `0.13.0-next.751.1` and its matching container image were retained. SDK readiness exceptions remain the causes of canonical workspace errors; process status and at most 4096 bytes of startup output are inspected before cleanup. Structured telemetry records only process state, safe output category/byte count, inspection status, and cleanup status. The 60-second dev-server readiness timeout did not change. `corepack pnpm check` passed. The focused real-cloud cold ensure passed on the deployed release with one fresh Project and three physical Sandbox resets; an error-filtered `wrangler tail api-dev` emitted no error events during the run. No failure occurred in that cloud smoke, so failure classification is proven by focused deterministic tests rather than a live failure.

## Stop condition

Stop when port-readiness failures are diagnosable and correctly mapped. Do not tune cold-start performance or implement the global observability cleanup.

## Non-goals

```text
- No general logger redesign.
- No Sentry/OTel.
- No semantic-runtime changes.
- No timeout increase without evidence.
- No generated-app log exposure to users.
```

## Completion report

Report exactly:

```text
Implemented:
Upstream Sandbox research:
Readiness failure classification:
Private startup evidence:
Public error mapping:
Tests:
Focused cloud evidence:
Timeout decision:
Cleanup behavior:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
