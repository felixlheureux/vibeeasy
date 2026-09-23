# Agent interface architecture

VibeEasy is an **agent-first** development platform. This document owns the durable architecture rules for interfaces consumed by LLMs and coding agents.

The central rule is:

> **Agent complexity should decrease as platform complexity increases. If VibeEasy can safely derive, own, or orchestrate something, the agent usually should not have to carry it.**

An agent-facing tool is not merely an RPC wrapper around backend code. It is a user interface for a probabilistic caller with finite context, imperfect memory, uncertain retry behavior, and multiple possible tool choices.

The public machine interface therefore optimizes for:

```text
low ambiguity
low context cost
small decision surface
safe defaults
strong typing
progressive disclosure
deterministic server-side correctness
recoverable mistakes
vendor/model independence
```

These rules apply to MCP first and to equivalent REST/application contracts where relevant.

## 1. Design tools from agent/user intent, not internal endpoints

A public tool should represent a meaningful decision the agent needs to make.

Good product concepts:

```text
apps.search
workspace.ensure
workspace.apply_patch
workspace.exec
workspace.checkpoint
browser.inspect
code.diagnostics
production.deploy
```

Bad public decomposition:

```text
sandbox.create_container
sandbox.get_process_id
github.create_branch
d1.lookup_database_id
workflow.start_instance
```

Provider/API mechanics belong behind application services and domain ports.

Before adding a tool, ask:

```text
Does the agent have a distinct reason to choose this operation?
Would combining several internal calls better express the actual user intent?
Does a normal Unix tool already solve this well inside the workspace?
```

Do not create MCP wrappers around ordinary `rg`, `find`, `sed`, Git, `pnpm`, `jq`, or similar shell mechanics merely to increase tool count.

## 2. Derive context the platform already owns

The agent supplies **intent and genuine resource selection**.

VibeEasy derives identity, authorization, ownership, provider state, and safe defaults whenever possible.

Implicit from authenticated/platform state:

```text
user identity
OAuth scopes
personal/default workspace
workspace membership
GitHub installation/repository identity
Sandbox identity
Cloudflare account/namespace
D1/R2/provider resource identity
production source branch mechanics
```

Explicit when genuinely needed:

```text
app_id
path
argv
search query
browser interaction target
deployment_id when inspecting one specific deployment
user-authored content or requested change
```

Do not store a mutable `current_app_id` in the OAuth grant, Better Auth session, MCP transport session, browser cookie, or provider runtime. Multiple agents may operate different projects concurrently under the same human account.

Stable logical resource identity belongs to VibeEasy, not to an LLM conversation or transport session.

## 3. One canonical public contract definition

Transport adapters must not independently invent semantically equivalent resource/input/output schemas.

Canonical transport-neutral public contracts belong in `packages/protocol` when they are shared product concepts, including as appropriate:

```text
public resource schemas
input/value schemas
result schemas
public ID parsers
canonical errors/retry classes
pagination structures
shared enums
```

REST and MCP may frame those contracts differently—for example a REST path parameter versus an MCP `app_id` field—but they must reuse the same semantic validation/result definition where behavior is the same.

Avoid schema drift such as:

```text
MCP Zod schema says one thing
REST manual validation says another
control panel assumes a third shape
```

Do not build a generic schema framework. Keep explicit domain-owned protocol definitions.

## 4. Inputs and outputs are product contracts

Every required input field imposes model reasoning cost and another failure mode.

Every output field consumes context and may distract the next decision.

Public schemas should therefore be:

```text
small
strongly typed
bounded
stable
explicitly defaulted when omission is safe
free of provider plumbing
```

Classify public input fields conceptually as:

```text
USER_INTENT
RESOURCE_SELECTOR
PAGINATION_OR_BOUND
AUTH_DERIVED
PLATFORM_DERIVED
PROVIDER_INTERNAL
RETRY_MECHANISM
```

`AUTH_DERIVED`, `PLATFORM_DERIVED`, and `PROVIDER_INTERNAL` should almost never be caller inputs.

MCP tools that return structured data should declare supported output schemas using the current pinned SDK mechanism. Runtime results must be validated/tested against the same contract where practical.

## 5. Progressive disclosure is the default

Return the minimum high-signal information needed to decide what to do next.

Prefer:

```text
apps.list/search
→ compact project summaries

apps.inspect
→ richer project state

workspace.ensure
→ readiness + preview URL + high-signal workspace state

browser.inspect
→ bounded semantic/browser evidence

production.deploy
→ public deployment identity + state
```

over returning provider metadata, full histories, giant source blobs, entire DOMs, or verbose explanatory text on every call.

Use:

```text
summaries
counts
locations
cursors
bounded snippets
stable public IDs
inspect-on-demand detail
```

rather than preloading everything into context.

## 6. Structured results are authoritative; text is concise compatibility/help

Do not duplicate a large structured result by JSON-stringifying the same object into model-visible text.

For structured tools, prefer the conceptual shape:

```text
content:
  concise human/model summary

structuredContent:
  authoritative typed machine result
```

Example:

```text
text: "Created project CRM."
structuredContent: { id: "app_...", name: "CRM", ... }
```

If a client/protocol compatibility requirement needs richer text, keep it bounded and avoid mechanically duplicating the entire object unless current interoperability evidence requires it.

## 7. Tool count is an engineering budget, not a vanity metric

There is no hard global numeric maximum, but every new tool increases selection ambiguity and context cost.

A new tool must justify why it is a distinct agent decision.

Prefer one semantic operation over several commonly chained low-level operations when the combined operation represents the actual intent.

For example, if agents consistently need runtime status + recent errors + process summary together to answer “what is wrong?”, evaluate a coherent inspection tool rather than forcing several mechanical calls.

Do **not** merge tools merely to reduce a count. Use Agent Experience evaluations to decide whether consolidation improves task success and context efficiency.

The active beta tool surface must be measured and regression-tested for accidental growth in:

```text
required argument count
schema size
description size
repeated prose
provider terminology
overlapping operations
```

## 8. Keep general coding mechanics in Unix; add semantic tools where they add value

The workspace shell remains the general-purpose coding environment.

Semantic platform tools are justified where they provide capabilities the shell cannot safely/efficiently infer, such as:

```text
project identity/recovery
workspace lifecycle
safe live preview
precise source mutation primitive
language-server semantics
browser observation
checkpoint durability
production deployment
```

This keeps VibeEasy powerful without forcing models to learn dozens of inferior wrappers around familiar developer tooling.

## 9. Source editing should minimize rewrite/conflict cost

Whole-file replacement remains useful for:

```text
new files
small files
fully generated files
fallback/recovery
```

But normal code editing should have a precise patch-style primitive when cross-model evaluation proves a format reliable enough.

The chosen patch contract must:

```text
be model/vendor neutral
avoid dependence on unstable line numbers where possible
fail clearly on stale/conflicting context
prefer small focused edits
be safely retryable only when its semantics genuinely allow it
coexist with whole-file write
```

Do not adopt a vendor-specific patch syntax merely because one model supports it well. Evaluate candidate formats with the named target model/client families before locking the public contract.

## 10. Correctness remains deterministic and server-side

Descriptions, instructions, examples, and MCP annotations help agents choose correctly. They are not enforcement.

Keep deterministic server responsibility for:

```text
authorization
scope enforcement
membership
path validation
provider credential isolation
idempotency/retry safety
concurrency/serialization
quota enforcement
checkpoint coherence
deployment state transitions
destructive-operation safety
```

The platform must remain correct when a model ignores guidance.

Tool annotations such as read-only/destructive/idempotent/open-world are useful descriptive metadata only.

## 11. Retry semantics must reflect reality

Do not pretend every mutation is exactly once.

Classify operations intentionally:

### Convergent / semantic idempotency

Operations such as desired-state ensure or exact-content replacement may be naturally retryable when the same intent remains valid.

Do not require an opaque idempotency key as ceremony when it adds no actual guarantee.

### Durable-intent mutations

Operations that create durable resources or trigger deployment must remain safe after response loss/timeouts.

The ordinary agent path should not require the model to invent and preserve random idempotency tokens if the platform/protocol can own the durable intent safely.

Use the current verified MCP/client behavior to choose the implementation. Do not assume transport request IDs provide durable replay identity unless the active protocol and real target clients prove that property.

### Inherently uncertain arbitrary execution

`workspace.exec` is not exactly once. When outcome is unknown, the public contract must tell the agent to inspect state before blindly retrying side-effectful commands.

Canonical errors/retry classes are machine contracts; provider error strings are not.

## 12. MCP transport/session state is not product state

Do not bind durable project/workspace/deployment identity to an MCP connection lifecycle.

The public MCP layer may support more than one current protocol generation for interoperability, but all generations adapt into the same application services and durable VibeEasy state.

Use protocol-era-neutral architecture language such as:

```text
connect/authenticate
→ discover tools/capabilities according to the negotiated MCP profile
→ call VibeEasy operations
```

rather than making durable architecture depend on one generation's handshake vocabulary.

Compatibility support must not create separate business logic or separate tool semantics.

## 13. Long-running operations are VibeEasy-owned durable resources

Deployment and other long-running product operations must have VibeEasy-owned durable state independent of transport features.

If an MCP generation/client supports a task/progress extension, adapt that protocol feature onto the durable VibeEasy operation rather than making MCP task state authoritative.

Conceptually:

```text
MCP task/progress adapter
        ↓
VibeEasy deployment/operation
        ↓
PostgreSQL durable state
```

The operation must remain inspectable/recoverable from another compatible client later.

## 14. Agent Experience evaluation is part of API engineering

Unit/integration tests prove that a tool works **when called correctly**.

They do not prove that an agent will:

```text
choose the correct tool
choose the correct project
supply valid arguments
avoid duplicate creation
recover from response loss
avoid unsafe retries
use context efficiently
understand a tool description
```

Maintain a small Agent Experience (AX) evaluation corpus using realistic user intents.

Representative scenarios should include:

```text
show my projects
continue the CRM from yesterday
create a customer tracker
make a small source change
find/fix a runtime bug
a command timed out; continue safely
a create response was lost; recover without duplicate creation
checkpoint stable work
deploy the tested project
```

Measure at least where practical:

```text
task success
correct resource selection
invalid tool calls
duplicate resources
unsafe/wrong retries
tool calls per task
context/tokens per task
time to useful completion
```

Use the named beta target model/client families where possible and a provider-neutral protocol harness for deterministic regression checks.

Do not optimize only for one vendor. Fix general interface problems instead of introducing host-specific prompts or business paths.

## 15. Agent-facing changes require both software tests and interface evaluation

When changing a material MCP/tool contract:

1. run normal unit/integration/protocol tests;
2. check schema/context regression budgets;
3. run the relevant AX scenarios;
4. compare against prior evidence when available;
5. update this document only when the durable architecture principle itself changes.

Do not block trivial internal refactors on expensive model evaluations when no agent-facing contract changed.

## 16. Architecture review checklist for new tools

Before adding or materially changing an agent tool, answer:

```text
What user/agent intent does this tool represent?
Could VibeEasy derive any required field itself?
Is this a real resource selector or leaked internal context?
Does an existing tool already overlap this intent?
Should this remain a shell operation instead?
What is the smallest useful output?
What is the retry/outcome model?
What deterministic server rule enforces correctness?
What AX scenario proves an agent can use it?
Does it expose provider vocabulary or state unnecessarily?
```

If those questions do not have clear answers, do not lock the tool contract yet.
