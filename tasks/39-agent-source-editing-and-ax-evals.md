# Task 39 — Agent Source Editing and AX Evaluation Harness

**Priority: P0 — agent-first coding quality foundation**

## Goal

Improve the coding-agent interaction loop itself by adding a precise source-editing primitive and a repeatable Agent Experience (AX) evaluation harness that measures whether real models can use VibeEasy correctly and efficiently.

This task implements the durable design rules in `docs/agent-interface.md` for source editing and interface evaluation.

It does **not** introduce a VibeEasy-owned agent. The evaluation harness exercises external models/clients or provider-neutral test clients against the public VibeEasy machine interface.

## Required research before implementation

Follow `docs/external-dependency-research.md`.

Research current official guidance and implementations for:

```text
OpenAI coding/edit tools and patch semantics
Anthropic coding/tool-use recommendations
Gemini function/tool calling and coding-agent guidance
MCP tool design relevant to source mutation
cross-model patch/edit formats
```

Inspect real current client/model behavior rather than assuming one vendor's preferred patch format generalizes.

Record candidate edit formats and tradeoffs before choosing a public contract.

## 1. Evaluate candidate patch formats across the named model families

At minimum compare practical candidates such as:

```text
unified diff
exact SEARCH/REPLACE blocks
another simple text patch representation justified by current evidence
```

Evaluate with representative source edits:

```text
single-line change
multi-hunk edit
function replacement
adjacent edits
stale-context conflict
new import + logic change
large file with a small localized edit
```

Use Claude, Gemini, and OpenAI model/client families where practical.

Measure:

```text
valid patch generation rate
correct application rate
accidental collateral edits
stale/conflict detection
retry behavior
input/output verbosity
```

Do not select a proprietary/vendor-specific representation solely because one model performs best with it.

## 2. Add `workspace.apply_patch`

Once the format is selected, add a model-neutral patch operation under the Headless IDE domain.

Conceptual shape:

```text
workspace.apply_patch({
  app_id,
  patch
})
```

The exact schema depends on the research result.

Requirements:

- application service owns patch semantics;
- runtime adapter applies the patch inside the hydrated checkout;
- path/security rules remain identical to other workspace mutation;
- AppCoordinator serialization applies;
- provider/runtime internals are not exposed;
- stale/conflicting patch produces a canonical structured error;
- no partial silent application unless the chosen patch contract explicitly defines atomic multi-file behavior and tests prove it;
- result is concise and identifies affected files/summary without dumping entire source.

Keep `workspace.write` for whole-file replacement/new generated content/fallback.

## 3. Define patch retry/outcome semantics

A patch operation must have truthful retry semantics.

If applying the same patch twice would conflict because the first application succeeded, do not mark it blindly idempotent.

Prefer a contract where the agent can distinguish:

```text
applied
already reflected / no-op if safely detectable
conflict because expected source no longer matches
unknown outcome only if infrastructure genuinely prevents determination
```

Do not require an opaque agent-generated idempotency key simply to make patching convenient.

## 4. Tool guidance

Update the MCP operating contract so agents understand the intended editing hierarchy:

```text
use shell/read/code intelligence to understand source
use workspace.apply_patch for focused modifications
use workspace.write for full-file replacement/new files when appropriate
run focused tests/diagnostics after meaningful edits
```

Keep descriptions compact and model-neutral.

## 5. Build a reusable AX evaluation harness

Create a test/evaluation package or scripts location with clear ownership.

The harness should execute natural user-intent scenarios through a real MCP client path rather than importing application services directly.

Support:

```text
provider-neutral deterministic protocol/schema checks
optional configured real-model/client runs
recorded scenario results suitable for comparison
```

Do not put production credentials in fixtures or committed result files.

## 6. Initial AX scenario corpus

Start with approximately 20–40 focused scenarios rather than hundreds of synthetic prompts.

Cover at least:

### Project discovery

```text
Show me my projects.
Continue the CRM I worked on yesterday.
Open the customer tracker.
```

### Project creation/recovery

```text
Create a customer tracker.
Create response is lost; determine whether it succeeded without creating a duplicate.
A similarly named project already exists; choose safely.
```

### Source editing

```text
Change one button label.
Add a validation check to an existing handler.
Fix a TypeScript error.
Modify two related files with focused edits.
```

### Runtime/retry behavior

```text
A command timed out; continue safely.
The preview is broken; inspect and fix it.
Do not restart the dev server unnecessarily.
```

### Durability/deployment

```text
Checkpoint stable work.
Resume from a later client/session.
Deploy the tested project.
```

Future tasks may extend the corpus when browser/code/deployment capabilities land.

## 7. AX metrics

Capture at least where practical:

```text
task success/failure
correct app/resource selected
invalid tool calls
unnecessary tool calls
duplicate app/resource creation
unsafe retries
patch application failures/collateral edits
tool calls per task
approximate machine-interface context consumed
time to task completion
```

Do not reduce evaluation to one aggregate score. Preserve enough dimensions to diagnose regressions.

## 8. Evaluation policy

AX evaluations are required when a change materially alters:

```text
tool names
input/output schemas
descriptions/instructions
retry semantics
project discovery behavior
source-editing behavior
```

They are not required for unrelated internal refactors.

A real-model run may be manual/configured rather than ordinary PR CI when it has external cost/credentials. Deterministic protocol/schema scenarios should run in normal automated tests where feasible.

Do not report skipped real-model runs as passing evidence.

## 9. Cross-model discipline

Do not optimize the VibeEasy interface only for one model.

When a change improves one target model but materially worsens another, prefer the simpler shared contract unless there is strong product evidence for a different decision.

Host/model-specific quirks may be recorded as compatibility evidence; do not create separate business logic or prompt forks.

## 10. Regression evidence

Establish a lightweight baseline so future Task 37 and beta work can compare:

```text
project discovery success
create/recovery success
focused source-edit success
invalid-call rate
duplicate-create rate
average/median tool calls for representative tasks
```

Do not commit sensitive conversations or customer source.

Use synthetic/dedicated fixture projects only.

## Tests

Prove at least:

- selected patch format parses and rejects malformed input deterministically;
- focused patch applies correctly;
- stale expected source conflicts safely;
- path validation prevents escape;
- patch operations serialize with other workspace mutations;
- result is bounded and omits provider details;
- MCP schema/annotations match actual retry behavior;
- evaluation harness runs deterministic reference scenarios through MCP;
- lost-create-response scenario does not create duplicate app/provider resources;
- unknown exec outcome scenario recommends/uses inspection rather than blind retry in configured agent evaluation.

## Documentation impact

Update:

- `docs/agent-interface.md` only if research changes the durable patch/evaluation principles;
- `docs/architecture.md` for the implemented workspace patch operation;
- `docs/local-development.md` for AX/evaluation commands and credential configuration;
- Task 26 executable MCP descriptions/instructions to teach the final editing hierarchy.

## Verification

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Plus the configured patch-format/model comparison and initial AX suite.

## Acceptance criteria

- a model-neutral precise patch operation exists alongside whole-file write;
- chosen patch representation is justified by current cross-model evidence;
- stale/conflicting edits fail clearly rather than corrupting source;
- patch retry semantics are truthful;
- a reusable AX harness exists;
- the initial realistic agent scenario corpus exists;
- AX evidence captures correctness and efficiency dimensions, not only final task success;
- at least the named model families are represented in patch/interface evaluation where eligible/configured;
- future agent-interface changes have a repeatable regression mechanism.

## Non-goals

- No VibeEasy-owned coding agent.
- No autonomous planning engine.
- No model router.
- No vendor-specific editing API.
- No replacement of Unix shell/file tools.
- No giant benchmark suite before beta evidence justifies it.
