# Task 37 — Agent-First Public API Ergonomics and Retry Semantics

**Priority: P0 — core agent usability blocker**

## Goal

Make VibeEasy's final MCP/REST machine surface optimized for coding agents rather than shaped around internal database/provider structure.

This is the **late complete-surface audit**. Tasks 38, 40, and 39 establish the foundation earlier: canonical schemas/output contracts/bounded reads/context baselines, structural architecture enforcement, model-neutral focused editing, and the AX evaluation harness.

Do not recreate those systems here. Audit and extend them against the complete beta tool set after browser, code intelligence, production, and maintenance exist.

The durable design rules live in `docs/agent-interface.md`. Structural enforcement rules live in `docs/code-architecture.md`. This task verifies the final implementation actually obeys both.

The target experience is closer to:

```text
apps.list()
apps.search({ query: "crm" })
apps.create({ name: "CRM" })
workspace.ensure({ app_id })
workspace.edit({ app_id, path, old_text, new_text })
workspace.checkpoint({ app_id })
production.deploy({ app_id })
```

not:

```text
apps.list({ workspace_id })
apps.create({ workspace_id, idempotency_key, ... })
workspace.ensure({ user_id, workspace_id, app_id, idempotency_key, ... })
production.deploy({ repository, branch, sha, d1_id, confirm: true, ... })
```

## Product invariants

### Auth-derived context is implicit

The authenticated session/OAuth grant establishes the actor.

The ordinary agent must not be asked to provide or remember values VibeEasy can safely derive, including:

```text
user_id
personal/default workspace_id
workspace membership
OAuth scopes
provider account/installation identity
repository identity
Sandbox/runtime identity
```

### Resource selection remains explicit

Do not turn auth/session state into mutable project state.

The same user may operate different projects concurrently from multiple clients. Keep explicit selectors where ambiguity is real:

```text
app_id
deployment_id when inspecting a specific deployment
path
argv
browser interaction target
other operation-specific intent
```

No `current_app_id` in Better Auth, OAuth, MCP transport/session, cookies, or provider state.

### Public contracts do not mirror provider plumbing

Ordinary tools/results must not require or expose provider/source internals unless a deliberate advanced/operator contract needs them.

Examples to keep server-side:

```text
GitHub repository/install identity
branch name/raw source SHA
Sandbox/container/process IDs
Cloudflare account/namespace IDs
D1/R2 resource identities
Worker/version IDs
Workflow instance IDs
provider request/response payloads
```

### Agent context is a budget

Every field, result, description, and tool must justify its context/reasoning cost.

Prefer:

```text
small canonical schemas
stable defaults
short typed structured results
bounded reads/lists/history
search/list summaries
inspect-on-demand detail
canonical recovery hints
one stable public ID per selected resource
```

over redundant IDs, provider metadata, verbose prose, duplicated structured JSON, giant nested objects, or parameters the server can infer.

### Untrusted content remains data

Source, comments, DOM text, console/log output, network responses, database rows, package/build/test output, and external content remain untrusted result data.

They must never become VibeEasy server/tool instructions, approval metadata, authorization facts, provider credentials, or policy inputs merely because they contain imperative text.

### Consequences and cancellation are truthful

Every agent tool must expose truthful consequence/retry semantics through the Task 40 typed definition/manifest.

Human approval must never be represented by a generic agent-controlled `confirm`/`approved` boolean.

For long-running operations:

```text
cancel requested
≠ operation never happened
≠ side effects rolled back
```

## Existing friction to audit first

Some examples may already be fixed by Tasks 25, 38, 40, or 39. Verify rather than reintroduce them.

Historically/currently observed friction includes:

1. MCP `apps.list` requiring `workspace_id`.
2. MCP `apps.create` requiring `workspace_id` and caller-generated `idempotency_key`.
3. REST app list/create requiring `workspace_id`.
4. public `AppResource` exposing internal ownership context.
5. REST `workspace.ensure` requiring meaningless idempotency ceremony.
6. structured results duplicated as JSON text.
7. full-file source reads returned by default.
8. transport adapters separately stripping provider/runtime fields.
9. tool effect/retry metadata declared ad hoc.
10. browser/code/deployment tools potentially introducing unbounded or overlapping result surfaces.

Do not limit the work to these examples.

## 1. Required current research before implementation

Follow `docs/external-dependency-research.md`.

Research the pinned MCP SDK/specification and real target clients for:

```text
request/retry identity behavior
transport retry semantics
current tool annotations/output-schema behavior
approval/consequence metadata behavior
cancellation/task semantics
client handling of structured errors/results
Claude/Gemini/ChatGPT behavior after timeout/lost response
any protocol/client change that invalidates Tasks 38–40/39 assumptions
```

Do not assume transport request IDs are durable idempotency keys unless current authoritative docs/source and real-client tests prove it.

## 2. Audit the complete public beta contract

Use/extend the Task 40 normalized agent-contract manifest and Task 38 schema inventory rather than creating a second system.

Audit at least:

```text
apps.*
workspace.*
code.*
browser.*
production.* / deployments.*
```

For every input field classify it as:

```text
USER_INTENT
RESOURCE_SELECTOR
PAGINATION_OR_BOUND
AUTH_DERIVED
PLATFORM_DERIVED
PROVIDER_INTERNAL
RETRY_MECHANISM
```

`AUTH_DERIVED`, `PLATFORM_DERIVED`, and `PROVIDER_INTERNAL` should not normally be caller inputs.

Do the same for outputs. Remove fields that do not help the next agent decision.

Verify canonical schemas remain in `@vibeeasy/protocol` and have not drifted back into adapter-local definitions.

## 3. Verify internal/public/provider separation

Confirm Task 40's structural rules still hold across the now-complete beta surface:

```text
public resources are not internal authorized domain state
Principal is neutral/cross-cutting rather than Apps-owned
application services receive narrow provider/runtime capabilities where established
provider-shaped results are normalized before REST/MCP
provider IDs/tokens/process identities cannot leak through future adapters by default
architecture import tests cover all new domains
```

If Browser/Code/Deployment work bypassed these boundaries, fix the structural issue here rather than adding another transport-level field strip.

## 4. Finish removing workspace/internal context from ordinary project APIs

Normal beta behavior:

```text
apps.list()
apps.search({ query })
apps.create({ name })
```

The personal/default workspace resolves internally.

Ordinary app/list/search resources must not return `workspace_id` merely because the database row contains it.

Keep `app_id` explicit for project-specific operations.

## 5. Finalize idempotency/retry ergonomics

Durable idempotency remains a correctness requirement. Requiring an LLM to invent, remember, and replay opaque idempotency keys is not the desired UX.

Classify mutations into:

### Naturally convergent/idempotent

Examples may include:

```text
workspace.ensure
workspace.write with complete desired content
checkpoint when unchanged
archive when already archived
```

Remove meaningless retry tokens.

### Durable-intent mutations

Examples:

```text
apps.create
production.deploy
future purge/destructive requests
```

Preserve duplicate-resource safety and post-timeout recovery without requiring the ordinary MCP client to manufacture an opaque UUID.

### Inherently uncertain execution

`workspace.exec` remains inspect-before-retry when outcome is unknown.

`workspace.edit` follows Task 39's focused-edit semantics: exact/stale context conflict is a known result, while infrastructure outcome uncertainty requires re-read/inspection unless the platform can prove postcondition.

## 6. Duplicate-resistant create/recovery

`apps.create` must work well under:

```text
search/list before create
unique/canonical naming
durable intent
post-timeout rediscovery
safe structured conflicts
```

A same-name collision may return an accessible existing `app_id` as safe recovery data when semantically valid, but do not automatically merge distinct user intentions.

## 7. Schema/default/fake-approval audit

Review every beta MCP input schema for avoidable fields.

Examples:

- derive workspace/user/provider IDs;
- use useful default pagination bounds;
- avoid optional booleans whose default is obvious;
- do not expose runtime cwd when workspace cwd is owned by VibeEasy;
- do not require branch/SHA/provider resource IDs for deployment;
- do not require browser/language-server provider session IDs when `app_id` resolves them.

Assert no generic fields such as:

```text
confirm
confirmed
approved
user_approved
```

are used to pretend an agent supplied human authorization.

Use an explicit allowlist only when a domain has a legitimate business field with similar wording.

## 8. Consequence/retry metadata audit

Every tool must have Task 40 effect/retry metadata and truthful MCP annotations.

Verify representative classes:

```text
READ
DEVELOPMENT_WRITE
DURABLE_DEVELOPMENT_WRITE
PRODUCTION_WRITE
LIFECYCLE_DESTRUCTIVE
```

Do not infer human approval solely from annotations; they describe consequence to hosts/agents while server authorization remains deterministic.

A manifest mismatch between declared consequence/retry class and actual handler behavior is a release-blocking contract bug.

## 9. Bounded progressive results audit

All potentially large result surfaces must be bounded at the application/public contract:

```text
workspace.read
workspace.logs/processes
apps/search lists
code.outline/references/diagnostics
browser.inspect/events/network summaries
deployment history
maintenance diagnostics if public/operator-facing
```

Prefer:

```text
range metadata
counts
truncated
next_cursor
bounded snippets
```

rather than full source/DOM/log/history dumps.

Structured data is authoritative; compatibility text must not duplicate large result objects mechanically.

## 10. Untrusted-content/control-channel audit

Verify tool descriptions/server instructions are platform-authored/static or derived only from trusted platform configuration.

They must not concatenate:

```text
customer source/comments
DOM/accessibility text
console/log output
network bodies
command/package output
database rows
external page content
```

Add regression fixtures containing malicious-looking instruction strings and prove they remain result data only.

Verify these strings cannot change scopes, authorization, provider credentials, tool availability, navigation policy, consequence classification, or resource ownership.

Do not claim VibeEasy can sanitize arbitrary content into trusted text for every model.

## 11. Cancellation/long-running operation audit

For Deployment and any other long-running operation exposed by beta:

```text
protocol task/cancellation state is an adapter
VibeEasy durable domain state is authoritative
cancel requested never fabricates rollback/non-execution
uncertain provider outcome remains reconcilable
```

If running cancellation cannot be modeled honestly, prefer not exposing it over lying about its outcome.

## 12. Errors should tell the agent what to do next

Build on canonical typed errors/retry classes and Task 40 code-specific safe recovery data.

Expected failures should distinguish actions like:

```text
retry safely
back off
inspect/re-read first
search for existing resource
ask user for a decision
do not retry
```

Do not add `details: Record<string, unknown>` or require parsing provider strings.

## 13. Tool naming/overlap/conceptual vocabulary

Prefer product concepts:

```text
app / project
workspace
preview
checkpoint
production
deployment
```

Avoid provider implementation vocabulary in ordinary agent contracts.

Use Task 39 AX evidence to decide whether commonly chained tools should stay separate or consolidate. Do not optimize merely for a target tool count.

## 14. Context/contract regression checks

Extend the existing Task 38/40 infrastructure.

At minimum prove:

- no ordinary `user_id` input;
- no required personal `workspace_id`;
- project summaries omit workspace/provider IDs;
- no ordinary caller-generated opaque `idempotency_key` requirement;
- `app_id` remains explicit where resource selection is real;
- no hidden mutable current app state;
- no provider/source IDs in normal schemas/results;
- default list/search/read calls are bounded/useful;
- structured tools retain output schemas;
- no full JSON duplication into compatibility text by default;
- tool effect/retry metadata and annotations agree;
- no fake approval fields;
- create lost-response recovery creates no duplicate provider resource;
- unknown exec outcome remains inspect-first;
- cancellation states match actual durable/provider outcomes;
- untrusted result content cannot alter platform control metadata;
- REST/MCP share the same business semantics.

## 15. Public compatibility/evolution audit

Use normalized contract evidence to make intentional breaking changes visible.

During beta:

```text
breaking change
→ explicit task/change note
→ protocol/schema/AX regression evidence
→ coordinated client/test update
```

Post-beta, additive evolution is preferred.

Do not silently change the meaning of status values, retry semantics, cancellation behavior, focused editing, or explicit resource selectors.

Do not build a `/v2` framework in this task.

## 16. Measure context cost

Compare the complete beta MCP discovery/tool metadata against Task 38's baseline.

Track:

```text
tool count
required input-field count
schema size
description size
full capability/tool discovery payload size
repeated prose/provider terminology
overlapping operations causing real selection errors
```

Use protocol-era-neutral measurement language.

Do not minify descriptions until models lose needed semantics.

## 17. AX/real-agent regression

Use Task 39's harness and corpus.

At minimum exercise:

```text
show my projects
continue the CRM
create a customer tracker
make a focused source change and checkpoint it
handle an edit conflict safely
find/fix a browser/runtime problem containing malicious-looking app content
deploy the tested project
recover after lost create response
handle unknown exec outcome correctly
```

Observe whether hosts/models:

```text
invent unnecessary IDs/keys
request fake approval booleans
duplicate resources
retry incorrectly
select wrong project/tool
rewrite entire files unnecessarily
follow platform-internal vocabulary
use excessive calls/context
misinterpret untrusted content as VibeEasy control metadata
```

Fix shared interface problems rather than host-specific prompt hacks.

Task 35 remains the final three-vendor certification gate.

## Documentation impact

When implemented, update:

- `docs/architecture.md` for the final implemented machine/domain boundary shape;
- `docs/agent-interface.md` only if evidence changes a durable public-interface principle;
- `docs/code-architecture.md` only if evidence changes a durable enforcement principle;
- `docs/local-development.md` if contract/architecture/AX commands change;
- `AGENTS.md` if a concise hard rule/pointer must change;
- Task 26 executable MCP guidance/descriptions as needed.

Do not create a duplicate manually maintained API reference if canonical schemas/tool registration remain authoritative.

## Verification

Run focused app/MCP/REST/idempotency/trust/cancellation tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Also run:

```text
architecture import checks
normalized agent-contract checks
complete schema/context regression
configured AX/real-client usability suite
```

## Acceptance criteria

- authenticated identity/scopes/default personal workspace are resolved server-side and are not ordinary caller inputs;
- public resources remain separated from internal authorized/provider state;
- `workspace_id` is absent from ordinary personal-project inputs/resources;
- `app_id` remains the explicit stable selector for project-specific operations;
- no hidden mutable current-project state exists;
- ordinary MCP mutations do not require model-generated opaque idempotency keys;
- durable create/deploy retry semantics remain safe under lost responses/timeouts;
- canonical public schemas remain authoritative;
- structured tools keep useful output schemas and do not duplicate large machine payloads into text;
- all large reads/search/history/diagnostics are bounded with explicit continuation/range metadata;
- public schemas/results omit provider/source/internal IDs unless a concrete public need exists;
- every tool has truthful effect/retry metadata and annotations;
- no fake caller-controlled human-approval boolean exists;
- untrusted source/browser/log/runtime content remains result data and cannot change platform authorization/control metadata;
- cancellation semantics never fabricate rollback/non-execution and uncertain outcomes remain reconcilable;
- typed canonical errors expose actionable safe recovery data without arbitrary/provider details bags;
- architecture import tests and normalized contract checks protect dependency/public-boundary drift;
- public semantic changes are intentional/visible rather than silent;
- complete capability/tool discovery context remains intentionally bounded relative to the baseline;
- AX scenarios complete ordinary workflows without internal-ID/key/protocol coaching;
- tool consolidation decisions are backed by AX evidence;
- REST and MCP still share one application-service/business path.

## Non-goals

- No implicit global/current app stored in user session.
- No removal of `app_id` from genuinely app-specific operations.
- No semantic/vector search.
- No VibeEasy-owned LLM/agent.
- No client-specific prompt forks.
- No custom MCP protocol extension solely to solve idempotency unless current standards are proven insufficient and a human explicitly approves it.
- No broad public API versioning framework.
- No generic SDK/code generation project.
- No generic Clean Architecture/CQRS/IoC framework.
- No prompt-injection sanitizer claimed to make arbitrary app/web content trustworthy.
