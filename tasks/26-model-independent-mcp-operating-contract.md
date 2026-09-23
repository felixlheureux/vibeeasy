# Task 26 — Model-Independent MCP Operating Contract

**Priority: P0 — core product requirement**

## Goal

Make VibeEasy understandable and safely operable by an arbitrary capable MCP-connected coding agent **from the public MCP contract itself**, without a hidden VibeEasy-owned system prompt or client-specific workflow logic.

This task does not add an agent. It makes the server teach the workflow through:

```text
MCP server instructions
+ concise tool descriptions
+ canonical schemas
+ typed effect/retry metadata
+ compact structured results
+ canonical recovery errors
```

Task 37 remains the late complete-surface audit. This task establishes the operating contract for the surface that exists after Tasks 24–25 and the early foundation Tasks 38–40/39.

---

# Required context

Read before editing:

- `docs/agent-interface.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- Task 24 implemented auth/personal-workspace contract
- Task 25 implemented project lifecycle
- Task 38 canonical schemas/context baseline
- Task 40 typed agent-tool registry/manifest
- Task 39 AX harness and `workspace.edit`

Inspect current code after those tasks land. Do not implement against the pre-foundation file shapes copied into this task.

---

# Current implementation / starting map

## Inspect first after prerequisites

```text
apps/platform/src/mcp/server.ts
apps/platform/src/mcp/**
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
packages/protocol/src/**
Task 40 typed tool-definition/manifest implementation
Task 39 AX harness/scenario corpus
apps/platform/src/auth/options.ts
apps/platform/src/auth/pages.ts
focused MCP protocol tests
```

## Current pre-task server shape

Today `mcp/server.ts` constructs roughly:

```ts
new McpServer({
  name: "vibeeasy",
  version: "0.1.0",
});
```

with no server-level `instructions` option.

The current MCP v2 SDK supports server instructions directly through:

```ts
new McpServer(
  { name, version },
  { instructions: "..." }
)
```

That is the implementation mechanism to use unless the installed package changes.

---

# Current MCP research — 2026-09-23

Pinned/current architecture uses MCP v2 and the modern 2026-07-28 profile from Tasks 24/38.

## Server instructions are a standard MCP field

Current MCP TypeScript SDK guidance explicitly defines server instructions for **cross-tool relationships, workflow ordering, and constraints**, and says they should not duplicate information already in tool descriptions.

The SDK exposes them through `McpServer` `ServerOptions.instructions`.

For modern 2026-07-28 clients, instructions are advertised in `server/discover`; official clients expose them through `client.getInstructions()` after connection. The same server option also maps to legacy initialization when such an era is intentionally served.

Official references:

- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md
- https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/server/server/mcp.html
- https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions
- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/packages/server/src/server/server.ts

### Implementation consequence

Use the standard `instructions` server option. Do not create:

```text
VibeEasy prompt endpoint
custom MCP resource solely for instructions
client-specific hidden prompt
prompt concatenation service
```

## Modern protocol language

The current VibeEasy beta profile is modern MCP 2026-07-28. Durable docs/task language should prefer:

```text
connect/discover tools and server guidance
```

over assuming an `initialize` handshake.

Protocol tests should use the official MCP client configured for the supported modern profile and inspect `getInstructions()` / `listTools()` rather than hand-authoring `server/discover` JSON.

## Instructions are guidance, not enforcement

Clients **may** inject server instructions into model context; VibeEasy cannot rely on them for security/correctness.

All authorization, scope enforcement, path validation, retries/idempotency, serialization, quotas, trust boundaries, and consequence handling remain deterministic server behavior.

---

# Locked decisions / invariants

1. No core workflow depends on a VibeEasy-owned private prompt.
2. Standard MCP server instructions contain only **cross-tool workflow knowledge**.
3. Tool descriptions contain operation-local guidance only.
4. Schemas/results/errors carry facts; prose does not compensate for bad schemas.
5. Do not teach agents to manage `workspace_id`, user identity, provider IDs, Git branches/SHA, runtime IDs, or opaque retry keys that VibeEasy derives.
6. `app_id` remains explicit after a project is selected.
7. Shell remains the general-purpose coding tool; semantic MCP tools exist where they add platform/semantic value.
8. Security and correctness remain server-side.
9. Instructions remain concise and measured against Task 38's context baseline.
10. Task 36 has not landed yet at this point in the queue: **do not claim local DB snapshot durability as currently implemented**. Task 36 must later update the executable operating guidance when that behavior becomes true.
11. No vendor-specific Claude/Gemini/ChatGPT instruction forks.

## Implementation decisions still open

- exact instruction wording after examining the post-Task-25/39 tool surface;
- exact character/token budget threshold, derived from Task 38 baseline/AX evidence;
- whether deployment read scope is already present later; do not add future scopes pre-emptively here.

---

# Expected touch points

## Expected to change

```text
apps/platform/src/mcp/server.ts or Task-40 composition equivalent
Task-40 typed agent tool definitions for apps/workspace tools
focused MCP protocol/contract tests
Task-39 AX fixtures/results
possibly auth consent copy if scope wording needs correction
```

## May change if justified

```text
packages/protocol result/error schemas only if a missing structured recovery fact is discovered
agent-contract manifest expected data
```

## Do not change in this task

```text
database schema
project lifecycle semantics
workspace runtime semantics
source editing mechanics
preview routing
browser/code/deployment implementations
provider adapters
idempotency architecture
```

If a schema/business problem is discovered, fix it only if it is a small direct prerequisite; otherwise update the owning task rather than hiding a redesign in instructions.

---

# Implementation playbook

## Milestone 0 — inspect the final post-25 MCP surface and freeze a baseline

### Deliverable

From Task 40's normalized tool manifest + Task 38's context measurement, record:

```text
current tool names
required fields
current descriptions
current effect/retry classes
current server instruction size (zero if absent)
current total tool/discovery payload size
```

Run representative Task 39 AX scenarios **before** changing guidance:

```text
show my projects
continue my CRM
create a customer tracker
make a focused edit
checkpoint stable work
handle unknown exec outcome
```

Record where models make workflow mistakes attributable to missing/unclear guidance.

### STOP-AND-FIX gate

Do not write instructions from imagination before inspecting the actual public surface and baseline agent failures.

---

## Milestone 1 — add one concise standard MCP server-instructions string

### Deliverable

Pass a single platform-authored instruction string through the supported MCP server option.

### Content ownership

Instructions should cover only cross-tool rules such as:

```text
PROJECT RECOVERY
- If the user refers to an existing project, list/search first.
- Create only when a new project is intended or no intended project exists.
- Once selected, use explicit app_id for project-specific work.

WORKSPACE
- workspace.ensure opens/recovers the selected development environment and gives the live preview.
- Do not restart the canonical dev server after routine edits.

CODING
- Use shell for ordinary search/Git/build/test operations.
- Prefer bounded reads and semantic tools when they reduce context.
- Use workspace.edit for focused existing-file changes; workspace.write for complete/new files.

VERIFICATION
- Run focused checks after meaningful changes.
- Fix observable failures before reporting completion when practical.

DURABILITY — CURRENT AT TASK 26
- workspace edits are live but uncheckpointed work can disappear after physical compute loss.
- workspace.checkpoint makes the currently implemented durable source checkpoint recoverable.

RETRY
- Respect canonical retry/recovery classes.
- If workspace.exec outcome is unknown, inspect before retrying a side-effectful command.
- Recover creates through project discovery/product semantics; do not invent opaque retry tokens.
```

Do **not** mention:

```text
R2
Miniflare
.wrangler/state
GitHub branch names
Sandbox IDs
workspace IDs
provider operation IDs
internal app UUIDs
```

### Size discipline

Keep instructions materially smaller than the complete tool schema payload. Do not duplicate per-tool input/output details.

### Validation

Official MCP client connected using the current modern profile returns exactly the configured server instructions via the SDK accessor/discovery result.

### STOP-AND-FIX gate

Do not begin description rewrites if instructions exceed the agreed context budget or repeat large amounts of tool-local prose.

---

## Milestone 2 — rewrite Apps tool descriptions through the typed tool registry

### Deliverable

Review:

```text
apps.list
apps.search
apps.inspect
apps.create
apps.rename
apps.archive
```

Each description should be short and answer only relevant local questions:

```text
when to call
what it does
essential retry/consequence semantic if non-obvious
```

Examples of required semantics:

```text
apps.list/search → accessible authenticated projects, no workspace identity
apps.search → use when user names/refers to existing project
apps.create → creates/converges a new named project; provider/idempotency mechanics are internal
apps.archive → logical lifecycle action, not synchronous provider purge
```

Do not repeat “search before create” in every description if server instructions already cover it; reference it only where local ambiguity warrants it.

### Validation

Contract manifest + focused AX project-discovery/create scenarios.

### STOP-AND-FIX gate

If AX failures come from an input/result shape rather than wording, fix/reopen the schema problem instead of adding verbose prose.

---

## Milestone 3 — rewrite Workspace/edit descriptions through the typed registry

### Deliverable

Review every existing:

```text
workspace.*
```

including Task 39 `workspace.edit`.

Required distinctions:

```text
workspace.ensure
→ converges workspace/live preview; don't call after every edit

workspace.read
→ bounded observational source read

workspace.edit
→ focused exact-context edit; conflict means re-read, never fuzzy guess

workspace.write
→ complete desired-file replacement; live, not durable by itself

workspace.exec
→ arbitrary command; timeout can mean unknown outcome, inspect first

workspace.logs/processes
→ bounded observation; do not wake compute if implemented that way

workspace.checkpoint
→ current implemented durable source boundary at this stage
```

Do not teach Task 36 DB snapshot semantics until Task 36 actually lands.

### Validation

Run Task 39 edit/retry AX scenarios and normalized tool contract tests.

### STOP-AND-FIX gate

Descriptions/annotations/effect/retry metadata must agree. A contradiction is a contract bug, not a wording issue.

---

## Milestone 4 — review structured results for operating cues

### Deliverable

Inspect actual successful outputs and ensure the next agent decision is obvious without prose-heavy interpretation.

Examples:

```text
apps list/search → compact project summaries
workspace.ensure → ready state + preview_url + high-signal runtime state
workspace.edit → path/replacement count/change state
workspace.exec → exit/truncated/execution_outcome
checkpoint → high-level durability result implemented today
```

Do not add provider/internal fields simply to explain behavior.

If an important state can only be communicated by a vague text summary, add the smallest canonical structured field in the owning protocol result.

### Gate

Task 40 output schema/provider-leak checks remain green.

---

## Milestone 5 — review scopes + human consent wording

### Deliverable

Compare `agentScopes` to the tools that actually exist now.

Keep coarse meaningful capability groups, currently around:

```text
apps:read
apps:write
workspace:read
workspace:write
workspace:exec
```

Do not create one scope per tool.

If future deployment tools do not exist yet, do not expand instructions around them here merely because a scope is reserved.

Review `/consent` human copy so scope labels are understandable capability categories, not provider/tool internals.

### Gate

Scope tests remain fail-closed and instructions never ask the agent to provide scopes as tool inputs.

---

## Milestone 6 — modern MCP protocol-level operating-contract test

### Deliverable

Using the official MCP client with the supported modern profile:

```text
connect / discover
→ client.getInstructions()
→ client.listTools()
→ inspect canonical schemas/descriptions
→ call representative Apps + Workspace tools
```

Do not import application services and present that as MCP acceptance.

Do not write a test around a legacy `initialize` handshake unless Task 38 later changes the supported protocol profile.

Assertions should be semantic, not exact giant prose snapshots:

```text
instructions present and below budget
critical cross-tool rules present
no provider/workspace/internal identity coaching
app-specific tools keep app_id
create/list/search have natural shapes
output schemas/effect/retry metadata still valid
```

### STOP-AND-FIX gate

The protocol test must prove the same guidance the deployed server exposes, not a separately constructed test server.

---

## Milestone 7 — AX comparison and context-budget check

### Deliverable

Run the same Task 39 baseline scenarios from Milestone 0 and compare:

```text
task success
wrong project/create choices
invalid calls
unnecessary calls
retry mistakes
context/tool metadata size
```

Use evidence to shorten/clarify instructions. Do not optimize to one provider with client-specific text.

### Selection rule

Keep guidance that materially improves cross-model/client workflow correctness. Remove prose that adds context without changing behavior.

### STOP-AND-FIX gate

If instructions make one common tool choice worse across target models, revise before completion.

---

## Milestone 8 — docs + future Task 36 handoff

Update `docs/architecture.md` to state that standard MCP server instructions are part of the public operating contract and no private owned-agent prompt is required.

Do not copy the full instruction string into docs; executable server configuration is authoritative.

Add an explicit Task 36 implementation handoff: when Task 36 makes source + local DB checkpoint durability true, it must update the same instruction/tool-definition source and associated AX/protocol tests.

---

# Verification ladder

Run in order:

```bash
# normalized agent-contract/tool tests
# focused MCP protocol tests
# Task 39 deterministic AX scenarios
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Rerun configured Task 12 real-cloud MCP acceptance after material MCP server metadata/description changes if the environment is available; unavailable is not a pass.

---

# Acceptance criteria

- VibeEasy uses standard `McpServer` instructions rather than a private prompt mechanism;
- instructions are discoverable through the supported modern MCP client path;
- instructions contain cross-tool workflow knowledge and do not duplicate schemas/tool-local detail;
- natural project discovery/recovery is understandable without workspace/provider IDs;
- project-specific operations retain explicit `app_id` selection;
- editing/exec/checkpoint/live-preview semantics are accurately described;
- current Task-26 checkpoint wording claims only implemented source durability, not future Task-36 DB durability;
- tool descriptions are concise and agree with Task-40 effect/retry metadata;
- structured results reinforce the workflow without provider/internal leakage;
- scope/consent model stays coherent/fail-closed;
- protocol tests use the real MCP handler + official client, not direct services;
- AX scenarios improve or maintain cross-model workflow success without material context bloat;
- security/idempotency/business correctness remains deterministic server-side;
- no client/vendor-specific prompt fork is introduced;
- `corepack pnpm check` is green.

# Stop condition

Stop when the standard instructions/descriptions/results are validated through the actual MCP handler, AX comparison is recorded, context remains within the agreed baseline budget, docs match implementation, and no future Browser/Code/Deployment/Task-36 behavior is falsely documented as present.

Do not continue into Task 27 automatically.

# Non-goals

- No VibeEasy-owned agent/model/chat.
- No client-specific prompt forks.
- No hidden current project.
- No Skills marketplace.
- No custom MCP extension solely for guidance.
- No final cross-surface idempotency audit (Task 37).
- No Task-36 DB durability claim before Task 36 exists.

# Completion report

Report:

```text
Implemented:
- server instructions
- tool-description/result changes
Research:
- installed MCP instructions mechanism
- modern discovery/client behavior
Baseline vs after:
- instruction/discovery size
- AX scenario results
Tests:
- protocol
- unit/integration
- pnpm check
Cloud evidence:
- Task 12 rerun pass/fail/unavailable
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
