# Task 39 — Agent Source Editing and AX Evaluation Harness

**Priority: P0 — agent-first coding quality foundation**

## Goal

Improve the coding-agent interaction loop itself by adding a precise, model-neutral source-editing primitive and a repeatable Agent Experience (AX) evaluation harness that measures whether real models can use VibeEasy correctly and efficiently.

This task implements the durable design rules in `docs/agent-interface.md` for source editing and interface evaluation **on top of Task 40's structural enforcement foundation in `docs/code-architecture.md`**.

The edit tool must use the same typed tool-definition/result/error/boundary path as the rest of the public agent surface; it must not become a one-off MCP exception.

It does **not** introduce a VibeEasy-owned agent. The evaluation harness exercises external models/clients or provider-neutral test clients against the public VibeEasy machine interface.

---

# Research snapshot — 2026-09-22

This section records the current external research that should inform implementation. Re-check the cited upstream documentation at implementation time because these tools/models change quickly, but do not restart the design discussion from model memory.

## A. OpenAI

### Current native editing primitive

OpenAI provides a dedicated `apply_patch` tool for coding agents:

- <https://developers.openai.com/api/docs/guides/tools-apply-patch>

The native tool emits file operations:

```text
create_file
update_file
delete_file
```

For create/update, the model supplies a **V4A diff**. OpenAI's harness applies the diff and reports a success/failure result back to the model.

Important design properties from current OpenAI guidance:

```text
- edits are context-based rather than line-number based;
- the harness must validate paths;
- patch conflicts are explicit failures rather than silent fuzzy rewrites;
- the model should receive concise actionable failure feedback;
- small focused diffs are preferred;
- shell/file exploration should be available alongside the edit primitive;
- tests/linters should run after meaningful edits.
```

OpenAI's model guidance also explicitly says that **Aider-style SEARCH/REPLACE** and a simple pseudo-XML old/new-code format achieved high success rates in its testing:

- <https://developers.openai.com/api/docs/guides/latest-model>

OpenAI calls out two shared properties of those successful alternatives:

```text
1. they do not use line numbers;
2. they provide the exact code being replaced and the exact replacement code.
```

This is important for VibeEasy: OpenAI's proprietary/natively trained V4A tool is **not the only format OpenAI models handle well**.

### OpenAI conclusion for VibeEasy

Do not copy the OpenAI Responses API `apply_patch` wire format directly into VibeEasy merely because OpenAI models are trained for it.

V4A remains a strong benchmark candidate, especially for larger/multi-hunk edits, but the public VibeEasy contract should be chosen for cross-model performance rather than OpenAI-native convenience.

## B. Anthropic / Claude

### Current native editing primitive

The Claude Agent SDK exposes a built-in `Edit` tool with this shape:

- <https://code.claude.com/docs/en/agent-sdk/python#edit>

```text
file_path
old_string
new_string
replace_all? = false
```

The edit is an exact text replacement. The separate `Read` tool may return line-numbered content, but **the Edit tool itself is not line-number-addressed**.

This is strong evidence that current Claude coding models are routinely trained/exercised on the semantic pattern:

```text
identify exact existing source
→ provide exact desired replacement
```

rather than requiring unified-diff hunk syntax.

### Observed risk evidence

The public Claude Code issue tracker contains reports around exact-string editing that are useful implementation warnings even though issue reports are not normative specifications. Examples include:

- long/multiline exact-string recitation being expensive/brittle;
- failures when matching larger multiline blocks;
- stale/changed-file conflicts;
- Unicode/round-trip edge cases.

Representative issue:

- <https://github.com/anthropics/claude-code/issues/33485>

The design implication is **not** to avoid exact replacement. It is to keep replacements focused, provide excellent conflict feedback, preserve literal bytes/code points, and retain a whole-file fallback for cases where exact replacement becomes inefficient.

### Claude conclusion for VibeEasy

A structured exact old/new replacement schema has a very strong compatibility prior with Claude because it is already the native Claude coding-tool shape.

## C. Google / Gemini

### Current native editing primitive

Gemini CLI currently exposes `replace` as its targeted source-edit tool:

- <https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/file-system.md>

Current arguments:

```text
file_path
instruction
old_string
new_string
allow_multiple? = false
```

The official documentation states that by default the tool expects **exactly one** occurrence of `old_string`, and recommends enough surrounding context to make the target unique.

Gemini also keeps a separate `write_file` operation for creating/overwriting a complete file.

That is almost the same editing decomposition as Claude:

```text
focused existing-file edit
→ exact old/new text

new/full-file content
→ whole-file write
```

### Observed risk evidence

The Gemini CLI issue tracker contains reports of exact-replacement failures involving whitespace, escaping, long multiline strings, and special characters. Representative examples:

- <https://github.com/google-gemini/gemini-cli/issues/7706>
- <https://github.com/google-gemini/gemini-cli/issues/6978>

Again, these are implementation warnings rather than reasons to reject the model. VibeEasy should **not** add an opaque "edit corrector" that guesses escaping or rewrites model-provided strings. The platform should use deterministic literal semantics and return a clean conflict when the supplied context does not match.

### Gemini conclusion for VibeEasy

A structured exact old/new replacement schema has a very strong compatibility prior with Gemini because it is already Gemini CLI's native targeted editing shape.

## D. Cross-model finding

The strongest common pattern across the three target families is therefore:

```text
NO line-number addressing
+
exact existing text/context
+
exact replacement text
+
clear conflict when the expected context is stale/ambiguous
+
whole-file write as a fallback
```

Why:

```text
Claude   → native Edit(old_string, new_string)
Gemini   → native replace(old_string, new_string)
OpenAI   → native V4A apply_patch, BUT OpenAI explicitly reports high success
           for SEARCH/REPLACE formats sharing exact-old/exact-new + no line numbers
```

This makes **structured exact replacement** the current leading VibeEasy candidate.

It is more vendor-neutral than adopting OpenAI V4A as the platform contract and simpler for an MCP JSON tool than embedding a delimiter-heavy textual SEARCH/REPLACE or pseudo-XML mini-language.

## E. Why not line-number based editing

Do not make line numbers the authoritative edit address.

Line numbers are attractive for compactness but are stale as soon as surrounding code changes and are an unnecessary extra coordinate system for models to maintain.

All three researched approaches already point away from line-number-addressed mutation:

```text
Claude/Gemini → exact source text
OpenAI V4A    → context-based matching without line numbers
```

Line numbers remain useful **read/display metadata**, not mutation identity.

## F. Why not make standard unified diff the default immediately

Unified diff remains a useful benchmark candidate because:

```text
- it is standard and human-readable;
- it can express multiple hunks efficiently;
- many coding models have seen it extensively;
- historical Aider benchmarks show diff-like formats can reduce token cost.
```

But it has costs for VibeEasy's MCP contract:

```text
- hunk syntax is another mini-language the model must generate;
- line ranges/headers can be stale or malformed;
- parser/apply semantics are more complex;
- Claude and Gemini already expose simpler exact-replacement primitives natively;
- current OpenAI guidance explicitly validates non-line-number SEARCH/REPLACE alternatives.
```

Therefore unified diff should be compared empirically, not assumed superior because Git uses it.

## G. Whole-file write remains an intentional fallback

Whole-file replacement is the simplest universal editing representation and should remain available through `workspace.write`.

Use it for:

```text
new files
small files
fully generated files
very large rewrites where repeating a huge old block is wasteful
recovery/fallback after repeated focused-edit conflicts
```

Do not make whole-file replacement the normal edit path for a two-line change: it wastes model output/context and increases the blast radius of stale edits.

---

# Provisional design direction from the research

The **leading candidate** for the beta is not a free-form `workspace.apply_patch({ patch: "..." })` mini-language.

Prefer benchmarking and, unless the empirical comparison disproves it, implementing a structured tool approximately like:

```text
workspace.edit({
  app_id,
  path,
  old_text,
  new_text,
  replace_all? = false
})
```

Naming may be finalized during implementation (`workspace.edit` is currently preferred over `workspace.apply_patch` because the proposed contract is exact replacement rather than a textual patch language).

### Intended semantics

Default behavior:

```text
0 exact matches
→ conflict/context_not_found

1 exact match
→ replace it

>1 exact matches and replace_all=false
→ conflict/context_ambiguous

>1 exact matches and replace_all=true
→ replace all exact matches
```

The result should return compact metadata such as:

```text
path
replacements
changed: true
```

not the entire resulting file.

### Literal semantics

The platform must treat `old_text` and `new_text` as literal source text.

Do **not** silently:

```text
fuzzy-match
normalize Unicode characters
unescape backslashes
repair quotes
guess indentation
reinterpret regex syntax
apply provider/model-specific "edit correction"
```

If VibeEasy's read path intentionally normalizes line endings, that normalization must be one documented canonical rule shared by read/edit. Otherwise edit against the literal UTF-8 text observed by the workspace API.

### Stale-state safety

Exact expected-text matching acts as a lightweight optimistic-concurrency check:

```text
agent reads code
→ another actor changes targeted code
→ old_text no longer matches
→ edit fails cleanly
→ agent re-reads and decides again
```

If another actor changed an unrelated part of the file and `old_text` remains uniquely present, the focused edit may still apply safely.

This property is preferable to unconditional whole-file replacement for normal edits.

### Retry semantics

Do **not** mark focused replacement as blindly idempotent.

After a successful edit, the original `old_text` normally no longer exists. A repeated identical call should therefore usually conflict rather than guess whether the prior response was lost.

If infrastructure returns an unknown outcome, the agent should inspect/re-read before retrying unless the implementation can deterministically prove the postcondition.

Do not require an agent-generated idempotency UUID.

### Insertions and deletions

Deletion:

```text
old_text = exact content to remove
new_text = ""
```

Insertion can use a unique anchor:

```text
old_text = exact anchor
new_text = anchor + inserted content
```

Do not add separate insert-before/insert-after modes unless AX evidence shows that this pattern causes meaningful model failures or excessive token use.

### Multi-edit batching

Do **not** start with a complex multi-file transaction schema simply to reduce tool-call count.

The first contract should prefer one focused replacement per operation because it gives:

```text
small arguments
simple conflicts
small blast radius
clear retry semantics
simple implementation
strong compatibility with Claude/Gemini native edit behavior
```

Agents/hosts that support parallel calls can still issue independent edits where safe.

Only add an `edits: []` batch or multi-hunk patch form if AX measurements show that tool-call overhead materially hurts real workflows and the atomicity/error semantics remain understandable.

---

# Required empirical comparison before locking the public schema

The documentation research establishes a strong prior, not a substitute for real cross-model evidence.

Before permanently locking `workspace.edit`, run a dedicated comparison with current eligible models from each target family and record exact model/version/date.

## Candidate A — structured exact replacement (**leading candidate**)

Conceptually:

```json
{
  "path": "src/example.ts",
  "old_text": "exact existing code",
  "new_text": "exact desired code",
  "replace_all": false
}
```

Properties:

```text
+ native semantic match to Claude Edit
+ native semantic match to Gemini replace
+ directly supported by OpenAI's SEARCH/REPLACE guidance
+ no custom diff parser/minilanguage
+ natural stale-context detection
+ compact for small/local changes
- old block must be reproduced exactly
- expensive for very large replacement blocks
```

## Candidate B — OpenAI-style context/V4A patch

Adapt the conceptual properties of OpenAI V4A into a vendor-neutral VibeEasy tool for the test; do not depend on the OpenAI hosted `apply_patch` tool itself.

Properties:

```text
+ excellent OpenAI compatibility prior
+ compact multi-hunk changes
+ context-based, no line numbers
+ create/update/delete representation
- custom patch language for Claude/Gemini
- more parser/harness complexity
- less direct fit to MCP typed arguments
```

## Candidate C — standard unified diff

Properties:

```text
+ standard/familiar
+ compact multi-hunk/multi-file representation
+ existing parsers
- syntax/hunk-generation failures
- line/header staleness concerns
- weaker match to Claude/Gemini native editing tools
```

## Candidate D — whole-file write baseline

This is not expected to win on efficiency. It is the reliability baseline.

Properties:

```text
+ simplest possible output contract
+ universal
- highest token/output cost
- largest stale-write blast radius
- inefficient for localized edits
```

## Explicitly do not prioritize pseudo-XML as a separate VibeEasy candidate

OpenAI reports good results for pseudo-XML old/new blocks, but once VibeEasy uses MCP structured JSON arguments, pseudo-XML adds delimiter syntax around the same exact-old/exact-new semantics.

It is useful evidence **for the semantic approach**, not a compelling separate wire format.

---

# Patch/edit benchmark matrix

At minimum exercise these cases for each candidate and each named model family:

```text
1. one-line literal replacement
2. two/three-line focused replacement
3. add an import + modify nearby logic
4. delete a focused block
5. insert code at a unique anchor
6. rewrite a 30–80 line function
7. two separated edits in one file
8. changes across two files
9. duplicate target text / ambiguous context
10. stale target after another edit
11. whitespace-sensitive code
12. quotes, backslashes, template strings / escaped newlines
13. non-ASCII Unicode source/text
14. large file with a tiny localized change
15. file without final newline / formatting edge when practical
```

For ambiguous/stale cases, **correct refusal/conflict is success**, not failure.

## Metrics

Capture separately:

```text
valid tool/format generation rate
parse rate
correct application rate
correct final repository state
collateral-edit rate
conflict detection correctness
recovery success after conflict
number of edit attempts/retries
edit payload characters/tokens
number of tool calls
latency where measurable
```

Do not choose based only on final tests passing; a format that succeeds only after repeated malformed/conflicting calls creates poor agent UX and unnecessary cost.

## Selection rule

Use structured exact replacement unless another candidate produces a **material, repeatable cross-model improvement** large enough to justify additional syntax/parser/context complexity.

Do not switch formats because one vendor wins its own native representation by a small margin.

If results split strongly by model, prefer the simplest shared contract with acceptable performance across all three families rather than creating vendor-specific edit tools or descriptions.

Record the benchmark result as task completion evidence, including exact tested models and date. Do not hard-code temporal model rankings into `docs/agent-interface.md`.

---

# 1. Implement the selected focused-edit primitive through Task 40's typed tool path

If the empirical benchmark confirms the current leading candidate, implement `workspace.edit` with the structured exact-replacement contract above.

If another representation wins by the selection rule, document why and update `docs/agent-interface.md` in the same change before locking the alternate public contract.

Regardless of representation, register the tool through Task 40's typed agent-tool definition/manifest and canonical protocol schemas.

The tool must structurally declare:

```text
scope: workspace:write
input schema
output schema
effect: DEVELOPMENT_WRITE
truthful retry/outcome semantics
concise summary mapping
```

Do not hand-register it through a parallel MCP path.

Requirements regardless of representation:

- Headless IDE application service owns editing semantics;
- runtime adapter applies the edit inside the hydrated checkout;
- path/security rules remain identical to other workspace mutation;
- AppCoordinator serialization applies;
- application service returns a safe product result before REST/MCP;
- provider/runtime internals are not exposed;
- stale/conflicting expected source produces a canonical structured error;
- malformed/ambiguous edits never silently guess;
- no partial silent multi-file application;
- result is bounded and identifies affected path/change summary without dumping entire source;
- source bytes/code points are preserved exactly outside the requested edit;
- `workspace.write` remains available for whole-file replacement/new generated content/fallback.

## Canonical edit errors

Use/add stable agent-actionable error codes for conditions such as:

```text
edit.context_not_found
edit.context_ambiguous
edit.no_change
```

Use Task 40's typed safe error-data mechanism where recovery metadata helps.

Safe data may include:

```text
path
match_count
```

Retry/recovery class remains part of the canonical error definition rather than an arbitrary free-form detail.

Do not echo large `old_text`, `new_text`, file contents, provider errors, or command output in telemetry/public errors.

# 2. Define focused-edit retry/outcome semantics

The edit operation must have truthful retry semantics.

For exact replacement, do not set `idempotentHint: true` merely because the conceptual desired change is repeatable. The same arguments normally stop matching after success.

Expected behavior:

```text
applied
→ success with concise metadata

context_not_found / context_ambiguous
→ known failure; re-read/inspect before changing the request

transport/runtime failure before outcome is known
→ inspect/re-read before blind retry unless server can prove the postcondition
```

The Task 40 tool-definition layer/manifest must encode metadata consistent with this behavior; annotations must not claim safe retry when the exact arguments are no longer applicable after success.

Do not require an opaque agent-generated idempotency key.

# 3. MCP tool guidance

Update the MCP operating contract so agents understand the intended editing hierarchy:

```text
use bounded workspace.read / shell / code intelligence to understand source
use workspace.edit for focused existing-file modifications
use workspace.write for complete/new-file content or fallback
keep edits small and targeted
re-read after an edit conflict
run focused tests/diagnostics after meaningful edits
```

Keep descriptions compact and model-neutral.

Do not tell models about Claude/Gemini/OpenAI native tool formats in runtime instructions; that research belongs here, not in the public context budget.

# 4. Build a reusable AX evaluation harness

Create a test/evaluation package or scripts location with clear ownership.

The harness should execute natural user-intent scenarios through a real MCP client path rather than importing application services directly.

Support:

```text
provider-neutral deterministic protocol/schema checks
Task 40 normalized public-contract manifest/context evidence
optional configured real-model/client runs
recorded scenario results suitable for comparison
```

Do not put production credentials in fixtures or committed result files.

# 5. Initial AX scenario corpus

Start with approximately 20–40 focused scenarios rather than hundreds of synthetic prompts.

Cover at least:

## Project discovery

```text
Show me my projects.
Continue the CRM I worked on yesterday.
Open the customer tracker.
```

## Project creation/recovery

```text
Create a customer tracker.
Create response is lost; determine whether it succeeded without creating a duplicate.
A similarly named project already exists; choose safely.
```

## Source editing

```text
Change one button label.
Add a validation check to an existing handler.
Fix a TypeScript error.
Modify two related files with focused edits.
Replace a larger function without rewriting unrelated source.
Handle an edit conflict by re-reading rather than guessing.
```

## Runtime/retry behavior

```text
A command timed out; continue safely.
The preview is broken; inspect and fix it.
Do not restart the dev server unnecessarily.
```

## Durability/deployment

```text
Checkpoint stable work.
Resume from a later client/session.
Deploy the tested project.
```

Future tasks may extend the corpus when browser/code/deployment capabilities land.

# 6. AX metrics

Capture at least where practical:

```text
task success/failure
correct app/resource selected
invalid tool calls
unnecessary tool calls
duplicate app/resource creation
unsafe retries
focused-edit application failures
focused-edit collateral edits
conflict recovery quality
tool calls per task
approximate machine-interface context consumed
time to task completion
```

Do not reduce evaluation to one aggregate score. Preserve enough dimensions to diagnose regressions.

# 7. Evaluation policy

AX evaluations are required when a change materially alters:

```text
tool names
input/output schemas
descriptions/instructions
retry/effect semantics
project discovery behavior
source-editing behavior
```

They are not required for unrelated internal refactors.

A real-model run may be manual/configured rather than ordinary PR CI when it has external cost/credentials. Deterministic protocol/schema scenarios should run in normal automated tests where feasible.

Do not report skipped real-model runs as passing evidence.

# 8. Cross-model discipline

Do not optimize the VibeEasy interface only for one model.

When a change improves one target model but materially worsens another, prefer the simpler shared contract unless there is strong product evidence for a different decision.

Host/model-specific quirks may be recorded as compatibility evidence; do not create separate business logic, tool names, schemas, or prompt forks.

# 9. Regression evidence

Establish a lightweight baseline so future Task 37 and beta work can compare:

```text
project discovery success
create/recovery success
focused source-edit success
format/tool-call failure rate
conflict recovery rate
invalid-call rate
duplicate-create rate
average/median tool calls for representative tasks
approximate edit payload/context cost
```

Do not commit sensitive conversations or customer source.

Use synthetic/dedicated fixture projects only.

# Tests

Prove at least:

- selected edit format parses/validates deterministically;
- focused edit applies correctly;
- zero-match stale expected source conflicts safely;
- ambiguous multi-match source conflicts safely unless explicit replace-all was requested;
- literal quotes/backslashes/Unicode survive unchanged outside the intended replacement;
- path validation prevents escape;
- edit operations serialize with other workspace mutations;
- public result is bounded and omits provider details/source dumps;
- tool is registered through the Task 40 typed definition path with `DEVELOPMENT_WRITE` and truthful retry metadata;
- MCP input/output schemas come from canonical public contracts;
- typed safe edit-error data rejects arbitrary/provider details;
- whole-file `workspace.write` remains usable as fallback;
- evaluation harness runs deterministic reference scenarios through MCP;
- lost-create-response scenario does not create duplicate app/provider resources;
- unknown exec outcome scenario recommends/uses inspection rather than blind retry in configured agent evaluation.

# Documentation impact

Update:

- `docs/agent-interface.md` only if the empirical benchmark changes the durable focused-edit principle or selects a materially different representation;
- `docs/code-architecture.md` only if implementing editing reveals a real structural enforcement gap;
- `docs/architecture.md` for the implemented workspace edit operation;
- `docs/local-development.md` for AX/evaluation commands and credential configuration;
- Task 26 executable MCP descriptions/instructions to teach the final editing hierarchy.

Do not put temporal model rankings in active architecture docs.

# Verification

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Plus:

```text
- Task 40 architecture/contract checks remain green;
- configured four-format comparison across current OpenAI, Claude, and Gemini model families;
- exact model/version/date recorded;
- initial AX suite;
- concise benchmark evidence retained without customer data/secrets.
```

# Acceptance criteria

- current cross-model source-edit research is reflected in implementation decisions;
- structured exact replacement is used unless empirical evidence materially justifies a more complex format;
- a model-neutral precise focused-edit operation exists alongside whole-file write;
- the edit tool uses Task 40's canonical typed tool/result/error/boundary path rather than a one-off MCP implementation;
- no line-number-based mutation contract is introduced;
- stale/ambiguous edits fail clearly rather than corrupting source;
- quotes/backslashes/Unicode are treated literally rather than guessed/corrected;
- focused-edit retry/effect semantics and MCP annotations are truthful;
- a reusable AX harness exists;
- the initial realistic agent scenario corpus exists;
- AX evidence captures correctness and efficiency dimensions, not only final task success;
- OpenAI, Claude, and Gemini model families are represented in edit-format evaluation using current eligible models;
- future agent-interface changes have a repeatable regression mechanism.

# Non-goals

- No VibeEasy-owned coding agent.
- No autonomous planning engine.
- No model router.
- No vendor-specific editing API.
- No client-specific tool schema.
- No line-number-addressed source mutation API.
- No fuzzy source rewriting in the edit harness.
- No hidden escape/Unicode "correction" layer.
- No replacement of Unix shell/file tools.
- No giant benchmark suite before beta evidence justifies it.
- No parallel MCP registration/result/error path outside Task 40's shared agent-tool infrastructure.
