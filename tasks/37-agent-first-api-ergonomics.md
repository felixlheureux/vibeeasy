# Task 37 — Agent-First Public API Ergonomics and Retry Semantics

**Priority: P0 — core agent usability blocker**

## Goal

Make VibeEasy's public MCP/REST contracts optimized for coding agents rather than shaped around internal database/provider structure.

The product is agent-first. Every public input field, output field, retry token, identifier, default, and workflow step imposes reasoning/context cost on the model and creates another opportunity for an avoidable mistake.

This task is the **late complete-surface audit**. Tasks 38–39 establish the agent-interface foundation earlier: canonical schemas/output contracts/context baselines, model-neutral patch editing, and the AX evaluation harness. Do not recreate those systems here; audit and extend them against the complete beta tool set after browser, code intelligence, production, and maintenance exist.

The durable design rules live in `docs/agent-interface.md`. This task verifies the final implementation actually obeys them.

The target experience is closer to:

```text
apps.list()
apps.search({ query: "crm" })
apps.create({ name: "CRM" })
workspace.ensure({ app_id })
workspace.apply_patch({ app_id, patch })
workspace.checkpoint({ app_id })
production.deploy({ app_id })
```

not:

```text
apps.list({ workspace_id })
apps.create({ workspace_id, idempotency_key, ... })
workspace.ensure({ user_id, workspace_id, app_id, idempotency_key, ... })
production.deploy({ repository, branch, sha, d1_id, ... })
```

## Product invariants

### Auth-derived context is implicit

The authenticated session/OAuth grant already establishes the actor.

The ordinary agent must not be asked to provide or remember values VibeEasy can safely derive from that authenticated actor, including:

```text
user_id
personal/default workspace_id
workspace membership
OAuth scopes
account identity
provider account/installation identity
```

The service resolves these internally and still enforces authorization server-side.

### Resource selection remains explicit

Do **not** turn the auth session into mutable conversation/project state.

A logged-in user may have several projects and may use several LLM clients concurrently. Therefore selected resources remain explicit where ambiguity is real:

```text
app_id
deployment_id when inspecting one deployment
path
argv
browser interaction target
other operation-specific user intent
```

Do not introduce `current_app_id` into the login/OAuth session.

The intended distinction is:

```text
WHO may act?      ← auth/session
WHAT resource?    ← explicit public resource ID when needed
HOW/WHAT change?  ← explicit user intent
```

### Public contracts do not mirror provider plumbing

Ordinary tools/results must not require or expose:

```text
GitHub repository identity
branch name
raw source SHA
Sandbox/container ID
Cloudflare account/namespace IDs
D1 resource ID
R2 object/snapshot key
Worker/version ID
Workflow instance ID
provider request payloads
```

unless an explicit advanced/export/operator contract has a real need for one of them.

### Agent context is a budget

Every field and tool description must justify its context cost.

Prefer:

```text
small canonical schemas
stable defaults
short typed structured results
search/list summaries
inspect-on-demand detail
canonical recovery hints
one stable public ID per resource
```

over redundant IDs, provider metadata, verbose prose, duplicated structured JSON in text, giant nested objects, or parameters the server can infer.

## Existing friction to audit first

Some examples may already be fixed by Tasks 25, 38, or 39 by the time this task starts. Verify rather than reintroduce them.

Historically/currently observed friction includes:

1. MCP `apps.list` requiring `workspace_id`.
2. MCP `apps.create` requiring `workspace_id` and caller-generated `idempotency_key`.
3. REST app list/create requiring `workspace_id`.
4. `AppResource` exposing `workspace_id` even though ordinary personal-project use does not need it.
5. REST `workspace.ensure` requiring an `Idempotency-Key` header even though the route did not use it to provide a real guarantee.
6. Structured results being mechanically duplicated as JSON text.
7. Tool contracts potentially growing independently across browser/code/deployment features.

Do not limit the work to these examples. Perform a full public-surface audit at implementation time.

## 1. Required external/protocol research before implementation

This task materially touches MCP transport semantics and retry behavior. Follow `docs/external-dependency-research.md` before coding.

Research the current pinned MCP SDK/specification and the real target clients to answer at least:

```text
Does MCP expose a request/tool-call identity suitable for retry deduplication?
Do hosts preserve that identity across transport retries?
What retry behavior is defined vs host-specific?
What operation/result metadata is standard and portable?
How do Claude/Gemini/ChatGPT currently behave after a tool timeout or lost response?
Have any protocol/client changes invalidated Tasks 38–39 assumptions?
```

Do **not** assume JSON-RPC request IDs are stable idempotency keys unless current authoritative documentation/source and real-client testing prove that contract.

Also inspect current REST idempotency conventions where relevant.

Record the conclusion before changing mutation semantics.

## 2. Inventory every public beta input and result

Use/extend the Task 38 public tool-schema inventory rather than creating a second inventory system.

Audit the complete beta machine surfaces, including at minimum:

```text
apps.*
workspace.*
code.*
browser.*
production.* / deployments.*
```

For every input field classify it as one of:

```text
USER_INTENT
RESOURCE_SELECTOR
PAGINATION_OR_BOUND
AUTH_DERIVED
PLATFORM_DERIVED
PROVIDER_INTERNAL
RETRY_MECHANISM
```

Rules:

- `AUTH_DERIVED`, `PLATFORM_DERIVED`, and `PROVIDER_INTERNAL` fields should not normally be caller inputs.
- `USER_INTENT` and necessary `RESOURCE_SELECTOR` fields remain explicit.
- pagination/bounds should have safe useful defaults when omission is unambiguous.
- every `RETRY_MECHANISM` must justify why the agent must see/manage it.

Do the same for outputs. Remove fields that do not help the next agent decision.

Verify canonical semantic schemas remain under the Task 38 protocol contract rather than drifting back into adapter-local definitions.

## 3. Finish removing workspace context from ordinary project APIs

Task 25 removes the required workspace parameter from personal project list/create. This task verifies the cleanup is complete across all public contracts.

Normal beta behavior should be:

```text
apps.list()
apps.search({ query })
apps.create({ name })
```

The actor's personal/default workspace is resolved internally.

Ordinary app/list/search resources should not return `workspace_id` merely because the database row contains it.

Workspace IDs may remain internal and may later appear in an explicit multi-workspace/team product. Do not preserve them in today's agent surface “for future flexibility.”

## 4. Redesign idempotency for agents

Durable idempotency remains a correctness requirement. **Requiring an LLM to invent, remember, and replay opaque idempotency keys is not the desired product UX.**

Classify mutations into three categories.

### 4.1 Naturally convergent/idempotent operations

Examples may include:

```text
workspace.ensure
workspace.write with complete desired file content
workspace.checkpoint on unchanged state
archive when already archived
```

For these, prefer semantic idempotency and remove meaningless required caller tokens/headers.

A route must never require an `Idempotency-Key` merely as ceremony when the value is not used to provide a real guarantee.

### 4.2 Durable intent operations

Examples include:

```text
apps.create
production.deploy
future destructive/purge requests
```

Preserve durable retry safety, but design the ordinary MCP path so the model does not need to manufacture an opaque key.

Research and choose the smallest correct mechanism supported by the current protocol/runtime. Acceptable design directions include, depending on verified protocol behavior:

```text
transport/request identity safely adapted into an internal durable intent key
server-owned durable operation identity
convergent desired-state semantics plus authoritative lookup/recovery
a combination of server operation IDs and inspect-before-retry semantics
```

Do not choose one of these merely because it sounds convenient. Verify the protocol/client behavior first.

Requirements:

- duplicate provider resources must not be created after timeout/response loss;
- the public agent does not have to generate UUIDs/random strings solely for idempotency;
- a lost response has an intentional recovery path;
- an existing durable operation/resource can be rediscovered through normal public tools;
- retries with materially different intent do not silently collapse together;
- service-layer correctness remains independent from model compliance.

For REST, retaining an **optional** conventional `Idempotency-Key` for advanced programmatic callers may be reasonable where it adds value. REST and MCP do not need identical transport mechanics; they must share the same business semantics and durable safety.

### 4.3 Inherently non-idempotent arbitrary execution

`workspace.exec` cannot generally be made exactly once.

Keep its truthful model:

```text
timeout/connection loss
→ outcome may be unknown
→ inspect state before retrying side-effectful command
```

Do not hide uncertainty behind a fake idempotency abstraction.

## 5. Make create/recovery resistant to duplicate-agent mistakes

`apps.create` deserves special attention because models commonly retry or recreate after uncertainty.

The final semantics should work well with:

```text
search/list before create
unique/canonical project naming rules
durable create intent
post-timeout rediscovery
useful conflict/result structure
```

If a create attempt collides with an existing accessible project name/slug, return enough safe structured information for the agent to decide whether that is the intended existing project instead of encouraging another blind create.

Do not automatically treat every same-name project as the same user intent if doing so would merge distinct intentions incorrectly.

## 6. Keep `app_id` explicit; do not create hidden current-project session state

After discovery, `app_id` is the correct stable handle for project-specific operations.

Keep patterns such as:

```text
apps.search({ query: "crm" })
→ app_...
workspace.ensure({ app_id: "app_..." })
workspace.apply_patch({ app_id: "app_...", ... })
production.deploy({ app_id: "app_..." })
```

Do not optimize away `app_id` by storing mutable “current project” state in:

```text
OAuth grant
Better Auth session
MCP server session
browser cookie
provider process state
```

That would create cross-client races and make concurrent Claude/ChatGPT/Gemini use unpredictable.

## 7. Minimize schemas and use defaults deliberately

Review every beta MCP input schema for avoidable fields.

Examples:

- omit workspace/user/provider IDs derived by the server;
- use default pagination limits instead of requiring `limit` for ordinary calls;
- default `include_archived` to false;
- omit optional booleans whose default is already the overwhelmingly normal behavior;
- do not make an agent specify runtime cwd when VibeEasy owns the workspace cwd;
- do not make deployment callers provide Git branch/SHA when deployment owns source selection;
- do not make browser/code tools repeat provider/session IDs when `app_id` resolves them.

Avoid “flexibility” fields that expose implementation choices before a real product need exists.

## 8. Optimize result shape for next-action reasoning

List/search results should be compact. Inspect/status tools may be richer.

Examples:

```text
apps.list/search
→ id, name, activity/status, maybe one useful summary

apps.inspect
→ richer app state

workspace.ensure
→ ready state + preview_url + high-signal durability/runtime state

production.deploy
→ deployment public ID + status, not provider/build internals
```

Remove redundant nesting and repeated values where they consume context without helping decisions.

Do not expose `workspace_id` in an app merely to mirror relational ownership.

Verify Task 38's result rule remains true: structured machine data is authoritative and concise text does not mechanically duplicate entire structured payloads.

Do not repeat long explanatory prose in every successful result; Task 26 owns compact cross-tool operating guidance.

## 9. Errors should tell the agent what to do next

Build on the canonical error contract rather than adding prompt-only recovery rules.

For expected failures, structured errors should let the agent distinguish actions such as:

```text
retry safely
back off
inspect first
search for existing resource
ask user for a decision
do not retry
```

When useful, return safe resource references involved in recovery, e.g. an accessible existing `app_id` on a naming conflict, without leaking inaccessible resources.

Do not make the model parse provider error strings to determine recovery.

## 10. Tool naming, overlap, and conceptual vocabulary

Review the beta surface for internal-language leakage and overlapping decisions.

Prefer user/product concepts:

```text
app / project
workspace
preview
checkpoint
production
deployment
```

Avoid making the model reason about:

```text
Sandbox
Miniflare
R2 snapshot
Git branch
Cloudflare script
provider binding descriptor
Workflow instance
```

where those are implementation details.

Use the Task 39 AX harness to test whether commonly chained tools should remain separate or be consolidated into a semantic operation. Do not merge tools based only on aesthetic tool-count goals.

Keep naming coherent across REST, MCP, errors, docs, and control-panel concepts.

## 11. Context/tool-surface regression tests

Extend the Task 38 schema/context regression infrastructure rather than creating a second test path.

At minimum prove:

- ordinary MCP tools contain no `user_id` input;
- ordinary personal-project tools contain no required `workspace_id`;
- normal `AppResource`/project summaries omit `workspace_id` and provider IDs;
- no ordinary MCP mutation requires a caller-generated `idempotency_key` solely for platform correctness;
- `workspace.ensure` does not require a meaningless idempotency field/header on the MCP path;
- `app_id` remains explicit for app-specific operations;
- no mutable current-app state is stored in auth/session context;
- provider IDs/source SHA/branch names are absent from ordinary tool schemas/results;
- defaulted list/search calls work with minimal arguments;
- structured tools retain valid advertised output contracts;
- create timeout/retry/recovery cannot create duplicate provider resources;
- unknown `workspace.exec` outcome still requires inspection rather than blind retry;
- structured conflicts/errors expose the canonical recovery class/action;
- REST/MCP business semantics remain consistent even if transport-specific retry mechanics differ.

The public MCP contract inventory must fail if prohibited internal-context field names are accidentally reintroduced.

Use an explicit allowlist for legitimate public selectors such as `app_id`; do not rely only on substring heuristics.

## 12. Measure context cost

Use Task 38's baseline to compare the complete beta MCP discovery/tool metadata surface.

Do not chase an arbitrary tiny number, but establish a practical regression guard against accidental schema/description explosion.

Focus on reducing:

```text
required argument count
repeated prose
redundant result fields
provider terminology
multi-step discovery of information the platform already knows
overlapping tools that cause real selection errors
```

rather than minifying useful descriptions until models cannot understand them.

Use protocol-era-neutral measurement language: measure the supported capability/tool discovery payload(s), not one generation-specific handshake name.

Task 26 still owns the final server-level operating instructions; this task owns verifying the underlying interface remains easy to use.

## 13. Real-agent usability and AX regression

Use the Task 39 AX harness and corpus as the primary usability regression path.

Before considering this task complete, exercise the cleaned complete surface with real remote MCP hosts/models without manually coaching them through internal concepts.

At minimum include natural requests equivalent to:

```text
show my projects
continue the CRM
create a new customer tracker
make a focused source change and checkpoint it
find and fix a runtime/browser problem
deploy the tested project
```

Observe whether hosts:

```text
invent unnecessary IDs/keys
duplicate projects
retry incorrectly
select the wrong project/tool
replace entire files unnecessarily
need provider/internal explanations
use excessive calls/context for a simple task
```

Record the observed friction and fix general contract problems rather than adding host-specific prompt hacks.

Compare against the Task 39 baseline where available.

Task 35 remains the final three-vendor certification gate.

## Documentation impact

When implemented, update:

- `docs/architecture.md` — implemented auth-derived context vs explicit resource-selection invariant, retry/idempotency semantics, and final machine-surface shape;
- `docs/agent-interface.md` only if the audit/research changes a durable architecture principle;
- `docs/local-development.md` if protocol/schema/AX commands change;
- `AGENTS.md` if a concise hard rule/pointer must be updated;
- Task 26 executable MCP guidance/descriptions as needed after schema cleanup.

Do not create a duplicate manually maintained API reference if canonical schemas/tool registration remain authoritative.

## Verification

Run focused app/MCP/REST/idempotency tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Also run the complete protocol/schema context regression and configured AX/real-client usability suite.

## Acceptance criteria

- authenticated identity/scopes/default personal workspace are resolved server-side and are not ordinary caller inputs;
- `workspace_id` is absent from ordinary personal-project inputs and ordinary project resources;
- `app_id` remains the explicit stable selector for project-specific operations;
- no hidden mutable current-project session state is introduced;
- ordinary MCP mutations do not require the model to invent/preserve opaque idempotency keys;
- durable create/deploy retry semantics remain safe under timeout/response loss;
- meaningless idempotency requirements such as an unused `workspace.ensure` key are removed;
- canonical public schemas remain the source of truth for shared semantic contracts;
- structured tools keep useful output schemas and do not duplicate large machine payloads into text by default;
- public schemas/results omit provider/source/internal IDs unless a concrete public need exists;
- list/search/status results use progressive disclosure and bounded high-signal output;
- canonical errors expose actionable retry/recovery semantics without provider-string parsing;
- schema regression tests prevent reintroduction of auth-derived/provider-internal fields;
- complete capability/tool discovery context remains intentionally bounded relative to the Task 38 baseline;
- AX/real-agent scenarios complete ordinary project workflows without manual internal-ID/key/protocol coaching;
- tool overlap/consolidation decisions are backed by AX evidence rather than arbitrary count reduction;
- REST and MCP still share one application-service/business path.

## Non-goals

- No implicit global/current app stored in user session.
- No removal of `app_id` from genuinely app-specific operations.
- No semantic/vector search.
- No VibeEasy-owned LLM/agent.
- No client-specific prompt forks.
- No custom MCP protocol extension solely to solve idempotency unless current standard mechanisms are proven insufficient and a human explicitly approves it.
- No broad public API versioning framework beyond what the current beta needs.
- No generic SDK/code generation project.
