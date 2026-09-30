# Task 150 — TypeScript Project-Load Readiness Barrier

**Priority:** P0 — Phase G cloud-acceptance blocker

## Task-size gate — must pass before implementation

One outcome: replace the current `projectInfo`-only semantic synchronization proof with a readiness barrier that cannot mark a Project source generation synchronized before the relevant TypeScript project-loading cycle is complete.

```text
- semantic sidecar synchronization only
- pinned typescript-language-server 6.0.1 / Project-local tsserver
- <=3 milestones
- one readiness/race failure model
- no public contract changes
```

## Goal

Make every generation-changing semantic synchronization wait for a real TypeScript project-load completion signal before setting `synchronizedGeneration`, so first-query and post-config-change semantic results are complete or fail explicitly.

## Why now / dependency

Task 145 introduced generation-aware synchronization for all semantic reads. Real-cloud Task 146 then observed:

```text
code.outline
→ workspace.unavailable
→ internal category semantic_query_project_load_timeout
```

The current bridge uses:

```text
reloadProjects
→ projectInfo(openedFile)
→ synchronizedGeneration = requestedGeneration
```

Upstream research shows `projectInfo` is not defined as a project-load completion barrier. tsserver can answer some requests while configured-project loading is still in progress.

Task 146 must remain open until this prerequisite is fixed and re-proven.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/145-code-intelligence-generation-synchronization-hardening.md
tasks/146-code-intelligence-cloud-acceptance.md
tasks/TEMPLATE.md
docs/external-dependency-research.md
docs/testing.md
apps/platform/semantic/outline-server.mjs
apps/platform/semantic/synchronization.mjs
apps/platform/src/sandbox/code-intelligence.ts
apps/platform/src/sandbox/code-intelligence.test.ts
packages/config/src/policy.ts
```

## Current implementation / starting map

```text
HeadlessIdeService captures source generation N
→ CloudflareCodeIntelligenceRuntime passes N
→ sidecar didOpen current target content
→ createSourceSynchronizer.ensure(N)
    if N advanced: reloadProjects
    projectInfo(target)
    synchronizedGeneration = N
→ semantic query
```

Current gap:

```text
reloadProjects response != project load complete
projectInfo response != normative project load complete
therefore generation may be marked synchronized too early
```

The previous boolean-style `projectLoading === false` check was also unsafe because `projectLoadingStart` can arrive after the reload request returns.

## Current upstream research — revalidate before implementation

Pinned stack:

```text
typescript-language-server 6.0.1
Node 24.21.0
Project-local TypeScript/tsserver
useSyntaxServer = "never"
```

Verify from official source/spec:

```text
- configured-project loading is asynchronous;
- projectLoadingStart / projectLoadingFinish represent the load lifecycle;
- typescript-language-server exposes this lifecycle as LSP work-done progress;
- load cycles can recur after tsconfig/project-setting changes;
- projectInfo is useful for project ownership/config/language-service status but is not a full-load guarantee;
- reloadProjects command completion is not by itself proof that asynchronous loading is finished.
```

Authoritative sources:

```text
typescript-language-server 6.0.1 source:
  src/tsServer/server.ts
  progress/project-loading handling
  execute-command / typescript.tsserverRequest handling

TypeScript src/server/protocol.ts:
  ReloadProjects
  ProjectInfo
  ProjectLoadingStart
  ProjectLoadingFinish

typescript-language-server maintainer discussions on reliable first-query/full-project results
```

## Locked decisions / invariants

```text
- Project source generation remains the VibeEasy freshness token;
- semantic generation advances only after a proved readiness barrier;
- no fixed sleep/poll delay establishes semantic completeness;
- "currently loading = false" at one instant is not a synchronization barrier;
- readiness observation must be armed before the action that may trigger loading;
- the relevant load start→finish cycle, or another stronger officially supported pinned mechanism, must be tied to the synchronization attempt;
- projectInfo may remain as a post-load sanity check, not the sole completeness proof;
- if no trustworthy completion proof exists for a case, fail unavailable rather than claim current semantics;
- process loss during synchronization invalidates the attempt;
- synchronizedGeneration changes only after synchronization succeeds;
- outline/definition/references/diagnostics share the same synchronizer;
- no public contract changes.
```

## Implementation decisions still open

```text
- exact load-cycle epoch/latch representation;
- exact progress token/epoch matching rule;
- exact behavior when reloadProjects legitimately causes no load cycle;
- exact post-finish projectInfo sanity check;
- small private phase timings used to diagnose cloud behavior.
```

The no-load-cycle case must be resolved from pinned upstream behavior, not guessed.

## Engineering proof obligations

Prove:

```text
- waiter is armed before reload trigger;
- reload response arriving before projectLoadingStart does not unblock the query;
- matching projectLoadingStart → projectLoadingFinish completes synchronization;
- unrelated/old finish events cannot satisfy a newer attempt;
- tsconfig/project-config change re-establishes readiness before results;
- cold first query does not claim completeness early;
- process death mid-barrier fails explicitly;
- synchronizedGeneration stays unchanged on timeout/failure;
- all four semantic tools use the same synchronization primitive;
- no fixed sleeps exist in correctness tests.
```

# Implementation playbook

## Milestone 1 — explicit project-load lifecycle tracker

### Deliverable

A small sidecar-local epoch/token-aware readiness primitive can arm a waiter before reload/open operations and resolve it only from the matching completed load lifecycle.

### Validate before continuing

Deterministic race test:

```text
reload response
→ delayed projectLoadingStart
→ matching projectLoadingFinish
```

The semantic query must remain blocked until finish.

## Milestone 2 — integrate generation synchronization

### Deliverable

`createSourceSynchronizer.ensure()` uses the readiness primitive and only advances `synchronizedGeneration` after load completion plus required projectInfo validation.

### Validate before continuing

Cover same-generation reuse, new generation, config change, timeout, stale generation, and process failure.

## Milestone 3 — pinned-image + focused cloud baseline

### Deliverable

Rebuild the actual Sandbox image and prove:

```text
cold first outline
cross-file edit → immediate definition/references
tsconfig change → immediate semantic query
process restart → current semantic query
```

Then run only the minimal Task-146 semantic baseline in cloud before returning to full Task 146.

## Prohibited shortcuts

```text
- increase semanticReadyTimeoutMs before proving the readiness condition;
- sleep after reloadProjects;
- mark generation synchronized after reloadProjects returns;
- mark generation synchronized after projectInfo alone;
- check projectLoading=false once and proceed;
- restart the language server for every query;
- reintroduce long-held Project mutation leases;
- add a generic LSP event framework.
```

## Failure / recovery cases

```text
loading start after reload response
multiple load cycles
stale/unrelated finish event
no relevant load cycle
load exceeds deadline
language server exits mid-load
workspace TypeScript changes
stale source generation
```

Every case ends in proved-current or explicit unavailable/stale—never guessed success.

## Tests

```text
delayed projectLoadingStart race
matching start/finish token
stale finish ignored
generation unchanged on failure
cold first-query readiness
post-tsconfig readiness
cross-file edit freshness
process restart
no-sleep correctness
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check

# rebuild actual Sandbox image
# run focused semantic cloud baseline
```

## Acceptance criteria

- [x] generation synchronization uses a real project-load completion barrier;
- [x] delayed loading-start race is covered deterministically;
- [x] projectInfo is not the sole completeness proof;
- [x] synchronizedGeneration advances only after readiness succeeds;
- [x] cold first-query and post-config semantics are complete or explicitly unavailable;
- [x] pinned-image smoke passes without sleeps;
- [x] focused real-cloud semantic baseline passes;
- [x] full deterministic gate is green.

Completion evidence: the pinned image returned current symbols on cold load, after a source edit, after a tsconfig edit, and after process restart. The deployed MCP code-intelligence test passed on its second run, including immediate cross-file definition/references. Its first run returned explicit `workspace.unavailable` on cold outline; the cloud fixture cleaned up. No timeout was increased. The first-run failure category was not captured, so recurrence remains a diagnostic follow-up under Task 146.

## Stop condition

Stop when readiness is correct and the focused real-cloud semantic baseline succeeds. Do not implement Task-146 bounds assertions or unrelated timeout tuning.

## Non-goals

```text
- No new code.* tools.
- No timeout increase as primary fix.
- No observability redesign.
- No multi-language framework.
- No Browser changes.
```

## Completion report

Report exactly:

```text
Implemented:
Upstream research:
- pinned source/spec checked:
- readiness guarantee used:
Readiness state machine:
Race proof:
Generation proof:
Tests:
Pinned-image evidence:
Focused cloud evidence:
Timeout decision:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
