# Task 146 — Code Intelligence Cloud Acceptance

**Priority:** P0 — final Phase G acceptance

## Task-size gate — must pass before implementation

One outcome: prove the already-implemented Phase G semantic surface and Task-83 result bounds through the deployed real Cloudflare Sandbox/Browser path.

```text
- one focused real-cloud semantic acceptance file
- one small Browser overflow extension
- existing code.* tools only
- no runtime/provider architecture redesign
- no timeout tuning without measured evidence
- no duplicate exhaustive deterministic bound testing
```

This task is an **acceptance task**, not the owner of unrelated runtime reliability or semantic-runtime redesign.

If the cloud run fails before reaching the acceptance assertions because an owning prerequisite is broken, stop, capture evidence, fix that prerequisite in its owning task/path, then rerun Task 146.

Known prerequisite repairs are now explicit:

```text
150 → semantic project-load readiness correctness
151 → generated-app port-readiness failure classification/evidence
153 → exact Git hydration timeout/recovery and deadline correctness
```

## Goal

Prove that the deployed VibeEasy path preserves:

```text
semantic freshness
bounded/truncated semantic results
workspace-relative/provider-neutral output
Browser observation bounds + stale-cursor gap semantics
```

under real Cloudflare runtime conditions.

## Why now / dependency

Run after:

```text
Task 145 — semantic generation synchronization hardening
Task 83  — Browser/code result bounds
Task 150 — TypeScript project-load readiness barrier
Task 151 — dev-server readiness failure evidence
Task 153 — Git workspace hydration timeout and recovery
```

Deterministic unit/runtime/integration tests remain authoritative for:

```text
exact UTF-8 byte arithmetic
schema/default/max validation
manifest metadata
REST/MCP parity
race permutations
normalizer edge cases
memory-safe incremental normalization
```

This task exists only to prove that the **deployed** MCP → Platform Worker → Sandbox/Browser path behaves consistently with those guarantees.

## Required context

Read before editing:

```text
tasks/29-typescript-code-intelligence.md
tasks/145-code-intelligence-generation-synchronization-hardening.md
tasks/83-browser-code-result-bounds.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/external-dependency-research.md

tests/cloud/code-intelligence.cloud.test.ts
tests/cloud/browser-loop.cloud.test.ts
tests/cloud/golden.cloud.test.ts
tests/cloud/mcp.ts
tests/cloud/fixtures.ts

apps/platform/src/sandbox/code-intelligence.ts
apps/platform/semantic/outline-server.mjs
apps/platform/semantic/synchronization.mjs
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/workspace.ts
packages/config/src/policy.ts
current code.* MCP contracts
```

## Current implementation / starting map

Current intended product path:

```text
MCP code.*
→ HeadlessIdeService
→ Project source-generation observation
→ CodeIntelligenceRuntime
→ CloudflareCodeIntelligenceRuntime
→ Project Sandbox semantic sidecar
→ typescript-language-server 6.0.1
→ Project-local TypeScript/tsserver
```

Current Browser path:

```text
MCP browser.*
→ BrowserService
→ Browser Run
→ Project-scoped observer/ring
→ browser.inspect bounded public result
```

Current cloud test implementation already exists:

```text
tests/cloud/code-intelligence.cloud.test.ts
  - all four code.* tools
  - immediate cross-file edit
  - definition/reference freshness
  - outline/reference/diagnostic truncation
  - provider/path isolation

tests/cloud/browser-loop.cloud.test.ts
  - retained-event overflow
  - stale cursor
  - bounded event result
  - gap + truncated semantics
```

Do not duplicate those tests into `golden.cloud.test.ts`.

---

# Completion evidence — 2026-09-29

Task 146 cloud acceptance is complete. The focused semantic test and canonical cloud suite both passed against the deployed test environment. No product or acceptance-test code needed to change.

```text
corepack pnpm test:cloud tests/cloud/code-intelligence.cloud.test.ts
  preflight passed; 1 test file, 1 test passed; 92.81 s

corepack pnpm test:cloud
  preflight passed; 7 test files, 7 tests passed; 993.79 s

deployed releases
  auth: fec29f9cd8e82843932f39df6e9f76dc4c696422
  platform: 925319636cea36cc2690c7c5b33d23294128c9d9
  contract version: 1

wrangler tail api-dev --status error
  connected for both runs; no failed Platform Worker invocations observed
```

The focused test exercised all four `code.*` tools, immediate cross-file freshness, outline/reference/diagnostic bounds and truncation, and public path isolation. The canonical suite also exercised the Browser retained-event overflow and stale-cursor gap assertions. Cloud fixtures completed without reported cleanup failures.

The local `corepack pnpm check` run reached Testcontainers but could not access a container runtime inside the filesystem sandbox. An elevated rerun was rejected. Typechecking completed before that failure; lint, docs, architecture, configuration scan, and Sandbox parity checks passed separately. No timeout was changed.

## Earlier blocking evidence (resolved)

## Prior failed cloud run

Observed:

```text
cloud preflight passed
→ project created
→ workspace.ensure
→ generated application failed to become ready on port 5173 within 60 s
→ acceptance stopped before any code.* assertion
```

Public result:

```text
code: internal.unexpected
retry: inspect_first
error_id: 77943106-3523-407d-98c3-2b31b007f634
```

The fixture reported Project cleanup.

This is a prerequisite/runtime failure, **not** evidence that Task-146 semantic assertions passed or failed.

## Earlier focused semantic runs

Earlier runs progressed past workspace preparation and reached `code.outline`, but observed:

```text
public: workspace.unavailable
private/internal category: semantic_query_project_load_timeout
semantic deadline: 30 s
```

This is a real Phase-G/runtime signal and must not be accepted as cloud success.

## Verification state

Known at the time of this evidence:

```text
corepack pnpm check
  passed before later diagnostic-only edits

focused CloudflareCodeIntelligenceRuntime unit tests
  7/7 passed after diagnostic-category changes

final cloud Task-146 run
  failed before code.* assertions

Browser overflow cloud proof
  unverified

semantic bounds cloud proof
  unverified

canonical cloud suite
  unverified
```

A skipped/unreached assertion is not a pass.

---

# Current upstream research — revalidate before the next repair/rerun

The following findings are part of the task decision record.

## TypeScript language-server / tsserver readiness

Pinned adapter:

```text
typescript-language-server 6.0.1
Node requirement: >=22.22.2
VibeEasy Sandbox image: Node 24.21.0
```

Version compatibility is currently valid.

Official/maintainer evidence establishes:

```text
- tsserver project loading is asynchronous;
- semantic queries can return limited/incomplete results while a project is loading;
- projectLoadingStart / projectLoadingFinish are the intended completeness signal;
- typescript-language-server exposes those events as LSP work-done progress;
- those load cycles can occur throughout server lifetime, including after tsconfig/project-setting changes;
- projectInfo is a semantic-server request, but its protocol contract does not define it as "project fully loaded";
- useSyntaxServer="never" is appropriate for an AI client that needs complete semantic results rather than syntax-server fallback during load.
```

Authoritative material to re-check:

```text
typescript-language-server 6.0.1 source:
  src/tsServer/server.ts

typescript-language-server maintainer discussion:
  "Possible to reliably get full project results from textDocument/references on first query?" (#1067)

typescript-language-server configuration docs:
  initializationOptions.tsserver.useSyntaxServer

TypeScript tsserver protocol:
  projectInfo
  reloadProjects
  projectLoadingStart
  projectLoadingFinish
```

### Implementation consequence

Do **not** treat:

```text
reloadProjects returned
or
projectInfo returned
or
projectLoading === false at one instant
```

as sufficient proof that a new reload cycle is complete.

If the Task-145 synchronization barrier is repaired, it must observe a definitive readiness sequence tied to the requested synchronization attempt, conceptually:

```text
arm readiness observer
→ trigger/reload project state
→ observe relevant loading start
→ observe matching loading finish
→ optional projectInfo sanity check
→ only then mark source generation synchronized
```

Avoid the old boolean race where `projectLoading` is inspected before `projectLoadingStart` arrives.

`projectInfo` remains useful for validation such as:

```text
configFileName present
languageServiceDisabled !== true
```

but not as the sole completeness barrier.

## Cloudflare Sandbox process readiness

Cloudflare documents `waitForPort()` as the supported readiness primitive.

For HTTP mode it polls the configured port/path/status and distinguishes:

```text
ProcessReadyTimeoutError
  process did not become ready before local wait deadline

ProcessExitedBeforeReadyError
  process exited before readiness

ProcessAbortedError
  readiness wait cancelled; process may still be alive
```

For the current/preview process API, the `timeout` passed to `waitForPort()` is a **local readiness wait deadline** and does not itself prove process failure.

Cloudflare also documents process status/log APIs for troubleshooting background processes.

Authoritative material to re-check:

```text
Cloudflare Sandbox SDK — Commands / Processes
Cloudflare Sandbox SDK — Background processes
Cloudflare Sandbox SDK — Sandbox options
```

Important distinction:

```text
Sandbox containerTimeouts.portReadyTimeoutMS
  = Sandbox API/container startup readiness
  default 90 s

VibeEasy workspace.devServerReadyTimeoutMs
  = generated application/Vite readiness on port 5173
  current default 60 s
```

Those are different boundaries.

Do not infer that VibeEasy's dev-server timeout should become 90 s merely because Cloudflare's Sandbox API startup default is 90 s.

### Implementation consequence

On generated-app `waitForPort(5173)` failure, the owning workspace runtime should capture enough private evidence **before killing the process** to distinguish:

```text
process exited
process still running
port never bound
HTTP readiness failing
startup dependency error
Vite/runtime crash
other provider/runtime failure
```

At minimum, when supported by the pinned Sandbox API:

```text
exact waitForPort exception type
process status
bounded stdout tail
bounded stderr tail
phase/timing
```

Then:

```text
kill/cleanup owned process
preserve original error as cause
map to the correct VibeEasy workspace availability semantics
```

Do not collapse this directly to a generic plain `Error` and lose the failure class.

Task 147–149 owns the broader observability simplification. Do not duplicate that refactor inside Task 146.

---

# Locked decisions / invariants

```text
- Task 146 remains an acceptance task;
- do not mark Task 146 complete until the real cloud assertions execute and pass;
- do not weaken cloud assertions because a prerequisite is flaky;
- do not increase semanticReadyTimeoutMs solely because one 30 s timeout occurred;
- do not increase devServerReadyTimeoutMs solely because one 60 s readiness timeout occurred;
- first determine whether the operation is legitimately slow, waiting on the wrong condition, or failed/stuck;
- no fixed sleeps are allowed as TypeScript readiness correctness;
- code.* assertions must run through MCP, not direct Sandbox/LSP calls;
- Browser overflow must run through browser.* product APIs, not direct Browser Run APIs;
- public semantic results remain provider-neutral and workspace-relative;
- internal failure categories are diagnostic evidence only and must not leak into public MCP results;
- raw sidecar/provider output remains private;
- the allowlisted semantic failure category may remain as a low-cardinality diagnostic field, but it must not become the only private evidence once Tasks 148–149 land;
- CloudAcceptanceWorld cleanup remains mandatory;
- external suite unavailable/skipped/unreached is never counted as pass;
- scripts/cleanup-orphaned-container.ts is investigation tooling and its hard-coded target change is not part of Task-146 product acceptance; revert/omit incidental ID changes from the Phase-G task diff.
```

## Implementation decisions still open

Only acceptance-test-local decisions belong here:

```text
- exact smallest fixture size that reliably exceeds each Task-83 semantic limit;
- exact Browser interaction count needed to exceed retained-event capacity without making the test slow/flaky;
- whether the Browser overflow assertion remains in browser-loop.cloud.test.ts or moves into the focused acceptance file if setup duplication becomes smaller;
- exact direct vitest command for iterating the focused cloud file before the canonical suite.
```

Runtime timeout policy, semantic synchronization architecture, and general observability architecture are **not** open Task-146 decisions.

---

# Scope

## Expected to change

```text
tests/cloud/code-intelligence.cloud.test.ts
tests/cloud/browser-loop.cloud.test.ts only for the small overflow/gap assertion
task completion evidence
```

## May change if required for acceptance-test correctness only

```text
small cloud fixture helper reused by both tests
test-only safe assertion helper
```

## Do not change in this task

```text
semantic synchronization architecture
typescript-language-server version
workspace ensure/startup semantics
dev-server readiness timeout
semantic readiness timeout
general telemetry/error architecture
Task-147/148/149 observability work
Browser session/runtime architecture
production D1/deployment paths
generic cloud test framework
```

If a prerequisite fix is required in one of those domains, make/fix it in the owning task/path, prove it deterministically, then return to this acceptance task.

---

# Engineering proof obligations

Prove through the deployed MCP → Platform Worker → Sandbox path:

```text
1. code.outline, code.definition, code.references, and code.diagnostics are exposed and callable.

2. Cross-file freshness:
   file A exports a symbol
   file B imports/uses it
   baseline definition/reference succeeds
   workspace.edit changes A
   immediate definition/reference sees the new source generation
   no fixed sleep

3. Outline bound:
   one intentionally oversized source
   returned symbols <= configured policy
   truncated=true

4. Reference bound:
   one intentionally oversized semantic reference set
   returned locations <= configured policy
   truncated=true

5. Diagnostic bound:
   one intentionally oversized diagnostic set
   returned diagnostics <= configured policy
   truncated=true

6. Provider/path isolation:
   no /workspace/project absolute paths
   no file:// URIs
   no container/provider/internal IDs in public semantic results

7. Browser overflow:
   generate > retained-event capacity through normal browser interaction
   stale cursor returns bounded events
   gap=true
   truncated=true
```

Use the smallest fixtures that reliably cross the configured beta limits.

---

# Explicitly deterministic-only

Do **not** duplicate these in cloud:

```text
exact UTF-8 byte-bound edge cases
every caller-over-max validation case
exact diagnostic-message byte arithmetic
Worker heap/memory proportionality
REST/MCP parity
normalized manifest bounded metadata
every external-location normalization case
every stale-generation race permutation
source-generation coordinator atomicity
semantic reload epoch unit-state-machine cases
```

Those belong to Tasks 83/145 deterministic tests.

---

# Prerequisite failure triage protocol

If the focused cloud test fails **before** a Task-146 assertion, classify before editing.

## A. workspace.ensure / port 5173 failure

Capture:

```text
waitForPort exception class
whether generated process is still alive
process status
bounded stdout/stderr
workspace startup phase durations
request_id / operation_id / error_id
Cloudflare runtime identity if available
```

Interpretation:

```text
ProcessExitedBeforeReadyError
→ investigate generated app/Vite startup failure

ProcessReadyTimeoutError + process still running
→ investigate legitimate slow startup vs hung startup vs HTTP readiness mismatch

provider/container unavailable
→ use existing workspace cold-ensure recovery semantics

generic internal.unexpected with no useful private cause
→ observability deficiency; do not tune timeout from insufficient evidence
```

Do not immediately change the 60 s timeout.

## B. semantic_query_* failure

Use the internal safe category only as the first discriminator:

```text
language_server_initialize_timeout
typescript_version_timeout
tsserver_reload_timeout
tsserver_project_info_timeout
project_load_timeout
semantic_request_timeout
project_not_ready
workspace_typescript_changed
...
```

Then inspect the native/private exception path where available.

For a project-loading failure, capture phase timing separately:

```text
semantic.initialize_ms
semantic.typescript_version_ms
semantic.reload_request_ms
semantic.project_load_start_wait_ms
semantic.project_load_duration_ms
semantic.project_info_ms
semantic.query_ms
```

No source text is needed in those timings.

Do not raise the 30 s semantic timeout until evidence proves the **correct readiness condition** is being awaited and the real cloud project legitimately exceeds the current deadline.

## C. acceptance assertion failure

Only after prerequisites are healthy should Task-146 assertions drive test/product changes.

Examples:

```text
definition still points at old line
→ freshness failure

result exceeds configured count
→ Task-83 bound failure

truncated=false on oversized fixture
→ Task-83 truthfulness failure

absolute path leaks
→ normalization/public-boundary failure

stale Browser cursor gap=false
→ Browser observation correctness failure
```

---

# Implementation playbook

## Milestone 1 — focused semantic deployed-path proof

### Deliverable

`tests/cloud/code-intelligence.cloud.test.ts` proves all four semantic tools plus immediate cross-file freshness.

### Implementation direction

Reuse the existing cloud fixture lifecycle:

```text
OAuth
→ personal workspace
→ projects.create
→ workspace.ensure
→ workspace.write/edit
→ code.* MCP calls
→ CloudAcceptanceWorld cleanup
```

Cross-file sequence:

```text
A.ts exports shared symbol
B.ts imports/uses symbol
definition/reference baseline
edit A.ts so definition moves and references change
immediately call definition/reference
assert new line/reference exists
```

No sleep/poll may be used to make semantic freshness eventually succeed.

### Validate before continuing

Run the focused cloud test directly.

If `workspace.ensure` or semantic initialization fails before the assertions, stop and follow the prerequisite triage protocol.

**Gate:** do not proceed to stress/bounds assertions while baseline real-cloud semantic correctness is failing.

## Milestone 2 — minimal semantic bounds + path isolation

### Deliverable

The same focused cloud test creates one minimal oversized fixture for:

```text
outline
references
diagnostics
```

and asserts:

```text
count <= configured policy
truncated=true
public paths remain workspace-relative
no provider/internal identifiers
```

Do not duplicate byte-edge cases from deterministic tests.

### Validate before continuing

Focused cloud semantic file passes end-to-end.

## Milestone 3 — Browser overflow/gap proof + canonical suite

### Deliverable

The Browser cloud test generates slightly more than retained-event capacity and proves:

```text
stale cursor
bounded returned events
gap=true
truncated=true
```

Then run the canonical cloud suite.

### Validate before completion

```bash
corepack pnpm test:cloud
```

Task 146 remains open if the canonical suite does not pass.

---

# Cross-cutting implementation rules

```text
- product assertions go through public MCP tools;
- privileged Cloudflare/GitHub/Postgres fixture operations are for setup/assertion/cleanup only;
- no provider API may manufacture the product result being tested;
- capture failure diagnostics before cleanup;
- keep fixtures intentionally small;
- no arbitrary sleeps for readiness correctness;
- no public exposure of semantic internal failure categories;
- no incidental operational-script ID changes in the task diff.
```

---

# Failure / recovery cases

```text
workspace.ensure prerequisite failure
semantic sidecar initialization failure
workspace TypeScript selection failure
project-load/reload readiness timeout
semantic request timeout
source changes but stale semantic result returned
oversized semantic result
external/absolute path returned
Browser retained-event eviction
cloud cleanup failure after primary assertion failure
```

Correct task behavior:

```text
prerequisite failure
→ capture evidence, leave Task 146 open, fix owner separately

acceptance invariant failure
→ fix owning Phase-G implementation, rerun

cloud config unavailable
→ report unrun, not pass

cleanup failure
→ preserve primary failure + cleanup evidence
```

---

# Tests / verification ladder

During iteration:

```bash
# deterministic regression before cloud
corepack pnpm check

# focused semantic cloud test
# use the repository-supported direct Vitest/cloud invocation

# focused Browser cloud test when changing overflow assertion
# use the repository-supported direct Vitest/cloud invocation
```

Final:

```bash
corepack pnpm test:cloud
```

A final cloud run must reach and pass the actual Task-146 assertions.

Cloud credentials/config unavailable:

```text
report acceptance as unrun
do not mark this task complete
```

---

# Documentation impact

No durable architecture documentation should change merely because the acceptance test was added.

Update durable docs only if a prerequisite repair changes the implemented product contract.

The completion report must distinguish:

```text
deterministic proof
local pinned-image proof
real-cloud proof
unavailable/skipped proof
```

---

# Acceptance criteria

- [x] cloud preflight passes;
- [x] workspace.ensure reaches a ready generated application for the test Project;
- [x] all four existing semantic tools succeed through the deployed real Sandbox path;
- [x] immediate cross-file edit → definition/references proves current-generation synchronization without sleeps;
- [x] outline/references/diagnostics each demonstrate one real bounded+truncated case;
- [x] semantic public output contains no absolute/provider paths;
- [x] Browser overflow preserves configured bounds and stale-cursor gap semantics;
- [x] existing cloud cleanup/diagnostic behavior remains intact;
- [x] no timeout was increased merely to mask an unclassified readiness failure;
- [x] incidental cleanup-script target IDs are absent from the Phase-G acceptance diff;
- [x] canonical cloud suite passes.

---

# Stop condition

Stop when the focused deployed-path proof and canonical cloud suite pass.

If a prerequisite runtime or semantic synchronization bug prevents the test from reaching its assertions:

```text
stop
capture evidence
leave Task 146 unfinished
fix the owning prerequisite separately
return to Task 146
```

Do not turn this acceptance task into:

```text
workspace cold-start redesign
semantic synchronization redesign
observability redesign
timeout tuning exercise
provider stress test
performance benchmark
```

---

# Non-goals

```text
- No semantic performance benchmark.
- No memory benchmark.
- No completion/hover/rename.
- No production D1/deployment acceptance.
- No generic cloud semantic test framework.
- No workspace.ensure redesign.
- No Task-147/148/149 observability implementation.
- No speculative timeout increases.
```

---

# Completion report

Report exactly:

```text
Implemented:
Current blocker status:
Cloud semantic proof:
- baseline:
- cross-file freshness:
- all four tools:
Cloud bound/truncation proof:
- outline:
- references:
- diagnostics:
Browser overflow/gap proof:
Provider/path isolation:
Prerequisite failures encountered:
- workspace.ensure:
- semantic readiness:
Timeout decisions:
Tests:
Failure diagnostics:
Cleanup evidence:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
