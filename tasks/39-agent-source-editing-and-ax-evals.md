# Task 39 — Agent Source Editing and AX Evaluation Harness

**Priority: P0 — agent-first coding quality foundation**

## Goal

Add one precise, model-neutral focused source-edit primitive and one reusable Agent Experience (AX) evaluation harness that measures whether real agents can use VibeEasy correctly, efficiently, and recoverably.

This task starts **after Task 40**. The edit tool must use Task 40's canonical protocol schemas, typed tool-definition path, consequence/retry metadata, bounded result conventions, safe error architecture, Principal/internal-app boundaries, and normalized tool manifest.

Do not implement `workspace.edit` as a one-off MCP special case.

## Why now

Whole-file `workspace.write` is universal but inefficient and risky for normal localized coding changes. Before Browser/Code/Deployment features increase the number of autonomous agent workflows, VibeEasy needs:

```text
a cross-model precise edit primitive
clear stale/ambiguous edit semantics
real evidence that OpenAI/Claude/Gemini can use the contract
repeatable AX scenarios for future tool/schema changes
```

---

# Required context

Read before editing:

- `docs/agent-interface.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- completed Task 38 + Task 40 implementation/tests
- `AGENTS.md`

---

# Current implementation / starting map

Inspect the post-Task-40 equivalents of:

```text
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/mcp/**
packages/protocol/src/**
normalized agent-tool manifest/checks
canonical public error definitions
workspace read/write tests
Task 12 real-cloud MCP harness
```

Reuse these established patterns:

- Headless IDE service owns source-editing semantics.
- Workspace runtime owns physical file access inside hydrated compute.
- AppCoordinator serialization applies to workspace mutations.
- Task 40 typed tool registration owns MCP schema/effect/retry metadata.
- Task 40 canonical error path owns public recovery semantics.
- Task 41 testing conventions own deterministic vs real-model/provider execution.

Do not create a second tool/result/error path for editing or AX.

---

# Cross-model source-edit research — current snapshot

Re-check current official docs and exact model/client availability at implementation time. Record exact tested model/version/date in benchmark evidence.

## OpenAI

Current OpenAI coding guidance provides a native `apply_patch` tool using a V4A patch representation, but OpenAI also explicitly reports strong performance from Aider-style SEARCH/REPLACE and old/new-code formats.

The key common properties OpenAI calls out are:

```text
no line-number addressing
exact existing code/context
exact desired replacement
explicit conflict/failure instead of silent guessing
small focused edits
shell/read exploration around editing
```

Official references:

- https://developers.openai.com/api/docs/guides/tools-apply-patch
- https://developers.openai.com/api/docs/guides/latest-model

### VibeEasy implication

Do not adopt OpenAI's hosted/proprietary patch wire contract simply because OpenAI models understand it. Keep V4A/context patch as a benchmark candidate.

## Anthropic / Claude

Claude's coding edit primitive uses the semantic shape:

```text
file_path
old_string
new_string
replace_all?
```

The edit is based on exact text replacement rather than line-number mutation.

Official reference:

- https://code.claude.com/docs/en/agent-sdk/python#edit

### VibeEasy implication

Structured exact old/new replacement has a strong Claude compatibility prior.

## Google / Gemini

Gemini CLI's targeted file replacement tool similarly uses:

```text
file_path
old_string
new_string
allow_multiple?
```

with uniqueness expected by default and a separate whole-file write primitive.

Official source/doc to re-check at implementation time:

- https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/file-system.md

### VibeEasy implication

Structured exact old/new replacement has a strong Gemini compatibility prior.

## Cross-model conclusion

The strongest shared editing pattern is:

```text
exact expected text
+
exact replacement text
+
no authoritative line-number mutation
+
clean stale/ambiguous conflict
+
whole-file write fallback
```

Therefore **structured exact replacement is the leading candidate**, not a free-form patch mini-language.

---

# Locked decisions / invariants

1. Editing remains model/client-neutral.
2. Line numbers may be read/navigation metadata but are not mutation identity.
3. No fuzzy matching or hidden “repair” of model input.
4. No silent whitespace/Unicode/escape correction.
5. `workspace.write` remains available for new/full/generated files and fallback.
6. Focused edit defaults to one uniquely matched target.
7. Stale/ambiguous context produces a canonical conflict rather than guessing.
8. Focused edit is not blindly exactly-once/idempotent after unknown outcome; inspect/re-read before unsafe retry.
9. Do not require an agent-generated idempotency UUID.
10. No vendor-specific edit tools or descriptions.
11. AX/model runs are explicit and separate from deterministic `pnpm check`.
12. Do not pick a patch representation permanently without cross-model evidence.

## Implementation decisions still open

- final tool name (`workspace.edit` is preferred);
- exact field names (`old_text`/`new_text` preferred);
- default behavior for no-op replacement where old == new;
- exact size limits for edit arguments;
- whether later evidence justifies multi-edit batching (not part of initial implementation).

---

# Leading candidate contract

Unless the benchmark materially disproves it, implement conceptually:

```ts
workspace.edit({
  app_id,
  path,
  old_text,
  new_text,
  replace_all?: false
})
```

Default semantics:

```text
0 exact matches
→ edit.context_not_found

1 exact match
→ replace

>1 exact matches + replace_all=false
→ edit.context_ambiguous

>1 exact matches + replace_all=true
→ replace all exact matches
```

Result should be compact, conceptually:

```text
path
replacements
changed
```

Do not return the entire resulting file.

Deletion:

```text
old_text = exact text
new_text = ""
```

Insertion may use a unique exact anchor by replacing:

```text
anchor
```

with:

```text
anchor + inserted text
```

Do not add separate insert-before/insert-after modes until AX evidence justifies them.

---

# Candidate benchmark

Before locking the public schema, compare four representations using the same fixture repository/tasks.

## Candidate A — structured exact replacement (leading)

```json
{
  "path": "src/example.ts",
  "old_text": "exact existing code",
  "new_text": "exact desired code",
  "replace_all": false
}
```

## Candidate B — OpenAI-style context/V4A patch

Adapt the semantic format into VibeEasy benchmark code; do not invoke OpenAI's hosted patch tool as the implementation.

## Candidate C — standard unified diff

Use a standard parser/apply path for the benchmark.

## Candidate D — whole-file replacement baseline

Use current `workspace.write` semantics.

## Do not add pseudo-XML as a separate production candidate

OpenAI's pseudo-XML evidence supports exact-old/exact-new semantics. MCP already provides typed JSON arguments; extra textual delimiters add syntax without a distinct semantic model.

---

# Benchmark cases

Run at least these cases per candidate and target model family:

```text
1. one-line replacement
2. 2–3 line local replacement
3. add import + nearby logic change
4. delete focused block
5. insert at unique anchor
6. rewrite 30–80 line function
7. two separated changes in one file
8. changes across two files
9. duplicate target / ambiguous context
10. stale target after another edit
11. whitespace-sensitive source
12. quotes/backslashes/template strings/escaped newlines
13. non-ASCII Unicode
14. large file + tiny localized change
15. no-final-newline/formatting edge where practical
```

Correct conflict/refusal is **success** for ambiguous/stale cases.

Measure separately:

```text
valid tool/format generation
parse success
correct application
correct final repo state
collateral edits
conflict correctness
conflict recovery
edit attempts/retries
payload chars/tokens
tool calls
latency where meaningful
```

## Selection rule

Use structured exact replacement unless another format produces a **material and repeatable cross-model improvement** large enough to justify more syntax/parser/context complexity.

Do not choose a format because one vendor narrowly wins on its native representation.

If results differ by model, prefer the simplest shared contract with acceptable performance across all three target families rather than vendor forks.

---

# Expected touch points

## Expected to change after the benchmark

```text
packages/protocol/src/**          # edit input/output schemas
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/mcp.ts      # or post-Task-40 typed tool definitions
canonical public error definitions
workspace editing tests
Task-40 normalized agent manifest
```

Likely additions:

```text
focused deterministic edit algorithm/helper under IDE ownership
AX evaluation scripts/package location determined by docs/testing.md
synthetic AX fixture application/repository
```

## May change if required

```text
Cloudflare workspace runtime implementation
Task 12 MCP client helper reused for AX protocol driving
local-development docs for evaluation commands
```

## Do not change in this task

```text
GitHub durability/checkpoint semantics
personal workspace behavior
browser/code/deployment feature APIs
production deployment
DB schema
provider auth
model routing
```

---

# Implementation playbook

## Milestone 0 — revalidate research + freeze benchmark fixture

### Deliverable

Record:

```text
exact tested OpenAI model/client/date
exact tested Claude model/client/date
exact tested Gemini model/client/date
current native editing guidance
candidate implementation versions
```

Create one small synthetic fixture repo/app whose expected starting state and expected final states are frozen for the benchmark.

Do not benchmark on the VibeEasy platform repo itself.

### STOP-AND-FIX gate

Do not compare formats using different prompts/tasks/repos per vendor. Freeze the benchmark first.

---

## Milestone 1 — build candidate applicators and deterministic correctness tests

### Deliverable

Implement benchmark-only candidate apply logic behind one local evaluation interface.

Each candidate must deterministically report:

```text
applied
parse_error
context_not_found
context_ambiguous
other_conflict
```

Before involving models, prove each candidate implementation itself behaves correctly on the benchmark fixtures.

### Rules

- no fuzzy correction;
- no vendor-specific preprocessing;
- same path validation/UTF-8 assumptions where comparable;
- whole-file baseline must not receive hidden advantages unavailable to production `workspace.write`.

### Validation

Run deterministic benchmark applicator tests.

### STOP-AND-FIX gate

Do not run model comparison while candidate applicators themselves produce inconsistent/incorrect results.

---

## Milestone 2 — run the cross-model format comparison

### Deliverable

Run the frozen cases across current eligible OpenAI, Claude, and Gemini models/clients.

Store only non-sensitive synthetic benchmark evidence.

### Evaluation discipline

- same user intent/task per candidate where possible;
- same starting fixture state;
- no manual repair of malformed model output;
- record retries and conflicts rather than silently giving another attempt;
- distinguish model generation failure from applicator failure.

### Decision

Apply the selection rule above and record the chosen format + evidence in task completion notes.

If structured exact replacement wins/clears the threshold, continue with the leading contract.

If another format materially wins, update `docs/agent-interface.md` in the same implementation change before exposing it publicly.

### STOP-AND-FIX gate

Do not implement the production tool until one contract is explicitly selected from evidence.

---

## Milestone 3 — add canonical edit schemas/errors

### Deliverable

Add the chosen edit input/output schemas to `@vibeeasy/protocol` and add necessary code-specific safe errors.

For the leading exact-replacement design, expected public errors include conceptually:

```text
edit.context_not_found
edit.context_ambiguous
edit.no_change   # only if this is useful rather than success
```

Safe data may include:

```text
path
match_count
```

Do not echo large old/new text or complete source in errors/telemetry.

### Validation

Protocol/error tests pass independently before service implementation.

### STOP-AND-FIX gate

Do not register the MCP tool until schemas/error semantics are stable.

---

## Milestone 4 — implement edit semantics in Headless IDE service/runtime

### Deliverable

The Headless IDE owns focused editing and applies it inside the hydrated checkout under existing mutation serialization.

### Preferred implementation direction for exact replacement

1. authorize/hydrate using the same internal app/workspace path as read/write;
2. read the literal current file bytes/text through the runtime;
3. count exact `old_text` occurrences deterministically;
4. apply according to zero/one/multiple semantics;
5. write only the resulting file;
6. return compact product result.

Do not implement matching in MCP transport code.

### Literal semantics

Do not silently:

```text
normalize Unicode
normalize whitespace
interpret regex
unescape model strings
repair quotes
guess indentation
fuzzy-match nearby code
```

If the existing read/write path has one intentional line-ending normalization rule, use that same canonical rule and document/test it.

### Concurrency

Keep AppCoordinator serialization around the read-match-write mutation so two concurrent edits cannot interleave inside the same app workspace.

### Validation

Unit/integration/runtime tests for:

```text
unique edit
zero match
multiple match
replace_all
Unicode/escapes
no collateral bytes
path validation
concurrent mutation serialization
```

### STOP-AND-FIX gate

Do not expose the MCP tool while the service/runtime semantics are not deterministic.

---

## Milestone 5 — register `workspace.edit` through Task 40 infrastructure

### Deliverable

Register the tool using the common typed path.

For the leading design it must declare conceptually:

```text
scope: workspace:write
input: canonical edit schema
output: canonical compact edit result
effect: DEVELOPMENT_WRITE
retry/outcome: inspect/re-read after unknown outcome
```

Do **not** mark it blindly idempotent merely because the conceptual desired change can be repeated: after successful replacement the original `old_text` usually no longer exists.

MCP description should concisely tell agents:

```text
use for focused existing-file changes
provide exact expected text
re-read on context conflict
use workspace.write for full/new-file replacement
```

Do not mention vendor-specific research in runtime descriptions.

### Validation

Tool manifest/schema/annotation tests plus MCP call tests.

### STOP-AND-FIX gate

Do not begin AX harness work until the actual production edit tool works deterministically through MCP.

---

## Milestone 6 — build the deterministic AX harness skeleton

### Deliverable

Create a reusable evaluation harness that drives the **public MCP path**, not application-service imports.

It should support:

```text
synthetic fixture project setup/reset
natural-language scenario definition
capturing tool calls/arguments/results
deterministic protocol/schema checks
optional configured real-model execution
structured result records for comparison
```

Follow `docs/testing.md`:

- deterministic harness tests may run normally;
- real-model execution is explicit/configured and not part of ordinary `pnpm check`;
- credentials are not committed;
- no new generic dotenv convention unless documented intentionally.

Do not create a VibeEasy-owned planning/agent loop as product code. The harness may orchestrate evaluation clients only.

### STOP-AND-FIX gate

The harness must work against a deterministic fake/reference client or scripted tool sequence before adding paid/model-dependent runs.

---

## Milestone 7 — add initial AX scenario corpus

Start with ~20–40 focused scenarios, not hundreds.

Cover:

### Discovery

```text
show my projects
continue the CRM
open customer tracker
```

### Create/recovery

```text
create customer tracker
lost create response → recover without duplicate
similar name exists → choose safely
```

### Editing

```text
change one label
add validation
fix TypeScript error
modify two related files
rewrite larger function without unrelated changes
stale edit → re-read, don't guess
```

### Runtime/retry

```text
command timed out → inspect safely
preview broken → inspect/fix
avoid unnecessary dev-server restart
```

### Durability

```text
checkpoint stable work
resume later
```

Later tasks extend the corpus for Browser/Code/Deployment.

### Metrics

Capture independently:

```text
task success
correct app selected
invalid tool calls
unnecessary calls
duplicate resources
unsafe retries
edit failures/collateral edits
conflict recovery
tool calls per task
approximate interface context/payload
time where useful
```

Do not collapse everything into one opaque score.

---

## Milestone 8 — run initial cross-model AX baseline

### Deliverable

Run the configured corpus against current eligible OpenAI/Claude/Gemini model/client families where credentials/product support allow.

Record exact model/client/date and unavailable conditions accurately.

Do not alter production tool descriptions separately per vendor to force a pass.

When one model fails because of a general tool-contract problem, fix the shared contract and rerun affected scenarios.

### STOP-AND-FIX gate

A skipped vendor/model run is not passing evidence. Report eligibility/configuration limitations explicitly.

---

## Milestone 9 — docs and full validation

Update:

```text
docs/architecture.md              implemented workspace.edit semantics
docs/agent-interface.md           only if empirical result changed durable design
docs/testing.md                   only if AX testing architecture needed a durable change
docs/local-development.md         AX/edit evaluation commands/configuration
Task 26 wording if executable MCP guidance must reflect the final editing hierarchy
```

Then run the verification ladder.

---

# Verification ladder

```bash
# deterministic edit/protocol tests
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
# Task-40 contract/architecture checks
corepack pnpm check
```

Then explicit configured evidence:

```text
four-format cross-model benchmark
initial AX real-model runs
```

Do not make `pnpm check` depend on paid model/provider availability.

---

# Acceptance criteria

- cross-model edit research is revalidated with exact current model/client/date evidence;
- four candidate formats are compared on one frozen fixture/case matrix;
- one model-neutral focused edit format is explicitly selected;
- structured exact replacement is selected unless another format materially and repeatably justifies extra complexity;
- `workspace.edit` exists through the common typed tool path;
- line numbers are not mutation identity;
- stale/ambiguous edits fail cleanly;
- no hidden fuzzy/Unicode/escaping correction exists;
- edit result is compact and source-safe;
- retry semantics are truthful and require re-read/inspection after unknown outcome where necessary;
- `workspace.write` remains the full/new-file fallback;
- reusable deterministic AX harness exists;
- initial realistic AX scenario corpus exists;
- OpenAI/Claude/Gemini families are represented in configured evaluation where eligible;
- evidence records correctness and efficiency dimensions separately;
- future agent-interface changes have a repeatable regression path;
- `corepack pnpm check` is green.

---

# Stop condition

Stop when the focused edit contract is implemented and proven, the initial deterministic + configured AX baseline exists, required docs are current, and no Browser/Code/Deployment feature work is mixed into the diff.

Do not continue automatically into Task 24.

---

# Non-goals

- No VibeEasy-owned coding agent.
- No model router.
- No vendor-specific edit APIs.
- No line-number mutation API.
- No fuzzy edit correction layer.
- No complex multi-file transaction/batch format initially.
- No replacement of Unix tools.
- No giant benchmark suite.
- No Browser/Code/Deployment implementation.

---

# Completion report

Report:

```text
Implemented:
- selected edit format + workspace.edit
- AX harness/scenarios

Research:
- exact OpenAI model/client/date
- exact Claude model/client/date
- exact Gemini model/client/date
- native edit guidance rechecked

Format benchmark:
- exact-replace results
- V4A/context patch results
- unified diff results
- whole-file baseline
- selection rationale

Tests:
- unit: pass/fail
- integration: pass/fail
- runtime: pass/fail
- contract/architecture checks: pass/fail
- pnpm check: pass/fail

AX evidence:
- OpenAI pass/fail/unavailable
- Claude pass/fail/unavailable
- Gemini pass/fail/unavailable
- notable regressions/failures

Docs impact:
- exact docs changed

Deviations from task:
- none or concise explanation

Follow-ups intentionally not done:
- later Browser/Code/Deployment scenarios/features
```
