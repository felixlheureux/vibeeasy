# Remote Development Protocol for LLM Live Coding

## Context

VibeEasy needs a protocol that lets an external LLM or coding agent interact with a remote development environment in a way that is:

- efficient for models
- safe under retries and partial failures
- suitable for live coding
- transport-independent
- inspectable by humans
- compatible with MCP and REST
- expressive enough for source editing, command execution, code intelligence, browser observation, checkpointing, and deployment

The strongest direction is **not** to invent a completely new wire protocol.

Instead, VibeEasy should define a **canonical remote-development capability model** and expose that model through existing transports such as MCP and REST.

The useful proprietary/standardizable layer is the semantic model, not the network transport.

---

# 1. Design Principle

Separate:

```text
transport
from
remote-development semantics
```

The intended architecture is:

```text
Agent / LLM
    │
    ├── MCP / Streamable HTTP
    └── REST / HTTP
         │
         ▼
Canonical VibeEasy Remote Development Model
         │
         ├── apps
         ├── workspace
         ├── files / edits
         ├── execution
         ├── processes / logs
         ├── code intelligence
         ├── browser
         ├── checkpointing
         └── deployment
```

REST and MCP should remain adapters over the same capabilities and application services.

Do not create separate behavior for each transport.

---

# 2. Recommended Standards to Reuse

Rather than inventing equivalents, reuse concepts from existing standards where they fit.

## MCP

Use MCP for agent-facing capability discovery and invocation.

MCP provides a natural interface for:

```text
tool discovery
structured input schemas
structured output
agent interoperability
```

VibeEasy should expose stable capabilities through MCP, but MCP should not become the authoritative durable execution/state model.

The same capability semantics should also be available through REST.

## JSON Schema

Use JSON Schema for operation contracts.

The agent-facing data model should be structured JSON rather than opaque strings whenever possible.

## LSP

Reuse LSP concepts for source-code semantics:

```text
text ranges
WorkspaceEdit-like operations
create / rename / delete files
definition
references
hover
diagnostics
rename
```

Do not copy the entire LSP protocol into VibeEasy. Borrow the semantic concepts that already work well for editor operations.

## REAPI / CAS concepts

For large immutable payloads, borrow the content-addressed storage model used by remote-execution systems.

Large files, build artifacts, binary assets, and other payloads should be addressable by digest rather than repeatedly embedded in JSON.

## VibeEasy-specific semantics

VibeEasy still needs its own semantics for:

```text
workspace recovery
operation identity
process identity
retry classification
unknown outcomes
log/event cursors
checkpointing
preview
browser observation
deployment
```

These should be transport-neutral.

---

# 3. Commands Should Be Structured

The fundamental execution primitive should not be an opaque shell string.

Avoid making this the default:

```json
{
  "command": "cd app && pnpm test -- --foo"
}
```

Prefer:

```json
{
  "argv": ["pnpm", "test", "--", "foo"],
  "cwd": "/workspace/project",
  "timeout_ms": 30000
}
```

This gives VibeEasy explicit command boundaries and avoids unnecessary shell parsing.

The shell remains available when the agent explicitly wants shell semantics:

```json
{
  "argv": ["sh", "-lc", "find src -type f | xargs grep foo"]
}
```

The shell is therefore an escape hatch, not the protocol itself.

---

# 4. Execution Result Model

Execution should return structured state rather than only stdout/stderr.

Example completed execution:

```json
{
  "process_id": "proc_...",
  "outcome": "exited",
  "exit_code": 0,
  "stdout": "...",
  "stderr": "",
  "stdout_truncated": false,
  "stderr_truncated": false,
  "duration_ms": 843
}
```

Example still-running execution:

```json
{
  "process_id": "proc_...",
  "outcome": "running"
}
```

Example timeout where the system cannot prove whether side effects occurred:

```json
{
  "process_id": "proc_...",
  "outcome": "unknown",
  "retry": "inspect_first"
}
```

Unknown outcome must remain a first-class state.

Do not encourage an agent to blindly retry a side-effectful command simply because the HTTP/MCP request timed out.

---

# 5. Long-Running Operations Need Handles

Long-running work should not require one HTTP request to remain open indefinitely.

Use operation/process handles:

```text
workspace.exec
      ↓
process / operation handle
      ↓
inspect / logs / cancel / wait
```

For example:

```json
{
  "process_id": "proc_01...",
  "state": "running"
}
```

The agent can then inspect it later.

This model can map to MCP Tasks where useful, but VibeEasy's durable execution semantics should not depend on a transport extension.

---

# 6. Logs and Streaming Should Use Cursors

Do not make connection state the source of truth for log position.

Use monotonic cursors.

Example:

```json
{
  "events": [
    {
      "cursor": 182,
      "type": "stdout",
      "data": "Compiling..."
    },
    {
      "cursor": 183,
      "type": "stderr",
      "data": "warning TS..."
    },
    {
      "cursor": 184,
      "type": "exit",
      "exit_code": 0
    }
  ],
  "next_cursor": 185
}
```

The same logical stream can then be exposed through:

```text
REST polling
MCP
SSE
future WebSocket clients
```

without changing the underlying execution model.

This also makes reconnection/resumption simple.

---

# 7. Editing Model

Source editing should be structured and conflict-aware.

Use LSP-like edit semantics rather than arbitrary patch text as the primary model.

Example:

```json
{
  "changes": [
    {
      "kind": "text",
      "path": "src/app.ts",
      "base_digest": "sha256:abc123...",
      "edits": [
        {
          "range": {
            "start": { "line": 17, "character": 4 },
            "end": { "line": 19, "character": 1 }
          },
          "text": "replacement"
        }
      ]
    },
    {
      "kind": "create",
      "path": "src/foo.ts",
      "content": "..."
    },
    {
      "kind": "delete",
      "path": "src/old.ts"
    }
  ]
}
```

Important VibeEasy addition:

```text
base_digest
```

or an equivalent workspace/file revision.

This prevents stale agent edits from silently overwriting newer changes.

Conflict example:

```json
{
  "code": "workspace.edit_conflict",
  "path": "src/app.ts",
  "expected_digest": "sha256:abc...",
  "actual_digest": "sha256:def...",
  "retry": "inspect_first"
}
```

For whole-file replacement, the same digest guard should apply.

---

# 8. Large Data Should Use Content-Addressed Blobs

Small source files and ordinary text are fine inline in JSON.

Large immutable payloads should be referenced by digest.

Example:

```json
{
  "digest": {
    "algorithm": "sha256",
    "hash": "e3b0...",
    "size": 8293812
  }
}
```

Potential capabilities:

```text
blob.put
blob.get
blob.stat
```

or equivalent HTTP endpoints.

Useful for:

```text
binary assets
large source archives
build outputs
screenshots
artifacts
large test fixtures
```

Do not send multi-megabyte binary data repeatedly through MCP JSON payloads.

---

# 9. Canonical Capability Model

The useful standardizable layer is the capability model itself.

A possible initial surface:

```text
apps.list
apps.search
apps.inspect

workspace.ensure
workspace.state

workspace.read
workspace.list
workspace.apply_edits

workspace.exec
workspace.processes
workspace.logs
workspace.cancel

workspace.checkpoint

code.outline
code.definition
code.references
code.hover
code.diagnostics
code.rename

browser.open
browser.inspect
browser.interact
browser.screenshot
browser.close

production.deploy
production.inspect
```

The exact public names can evolve, but each operation should have one canonical semantic definition.

---

# 10. Capability Metadata

Each capability should expose machine-readable metadata beyond only its input schema.

For example:

```json
{
  "name": "workspace.exec",
  "mutability": "workspace",
  "idempotency": "unknown",
  "retry": "inspect_first",
  "streaming": true,
  "authorization": ["workspace:write"],
  "input_schema": {},
  "output_schema": {}
}
```

Potential metadata:

```text
name
version
maturity
input schema
output schema
authorization scope
mutability
retry semantics
idempotency semantics
streaming support
long-running-operation support
side-effect classification
```

This could power:

```text
MCP tool registration
REST docs
SDK generation
agent instructions
capability discovery
contract tests
```

from one authoritative registry.

---

# 11. Transport Mapping

The canonical capability model should be transport-neutral.

For example:

```text
workspace.exec
```

could map to MCP:

```text
tools/call → workspace.exec
```

and REST:

```text
POST /v1/apps/:id/workspace/exec
```

Both adapters call the same application service and use the same:

```text
input contract
output contract
public IDs
error definitions
retry semantics
authorization rules
```

Transport-specific concerns should not change business semantics.

---

# 12. JSON Over Protobuf for the Agent Interface

For the LLM-facing control plane, JSON is the better default.

Reasons:

```text
MCP interoperability
human readability
debuggability
JSON Schema support
browser compatibility
simple REST exposure
model friendliness
```

Do not add protobuf/gRPC merely because the product is infrastructure-oriented.

If VibeEasy later develops a high-throughput internal data plane, protobuf/gRPC may be useful internally without changing the public agent protocol.

---

# 13. Code Intelligence

Shell/file operations alone are not enough for efficient long-lived agent coding.

VibeEasy should eventually expose semantic code intelligence based on LSP-like concepts:

```text
code.outline
code.definition
code.references
code.hover
code.diagnostics
code.rename
```

Important properties:

- warm language server where practical
- compact results
- source snippets opt-in rather than always included
- cursors for large result sets
- stable file/range references
- diagnostics that can be queried incrementally

Do not replace basic Unix tools unnecessarily.

The agent should still be free to use:

```text
rg
fd
find
sed
awk
jq
git
diff
```

when those are the simplest tools.

Semantic tools should exist where they offer information that shell tools cannot provide efficiently.

---

# 14. Browser Observation

Live coding also requires runtime observation.

The protocol should eventually represent browser state as a first-class capability rather than forcing the LLM to infer frontend correctness from server logs.

Potential surface:

```text
browser.open
browser.inspect
browser.interact
browser.screenshot
browser.close
```

Observations should include structured information such as:

```text
page URL
DOM/accessibility summary
console errors
uncaught exceptions
failed requests
4xx/5xx responses
network failures
screenshot reference
```

Browser state should use stable handles/cursors where useful.

The browser session can remain alive while Vite HMR updates the application, allowing the agent to observe the same live page throughout an editing loop.

---

# 15. Durable Source vs Live Workspace

The protocol must preserve the existing VibeEasy model:

```text
GitHub = durable source
Sandbox = mutable/disposable workspace
```

Agent edits should immediately affect the live Sandbox/preview.

Durability happens separately through:

```text
workspace.checkpoint
```

This distinction is valuable for live coding:

```text
edit
→ HMR
→ inspect
→ iterate
→ checkpoint when appropriate
```

Do not couple every file write to a Git commit.

---

# 16. Retry and Failure Semantics

Every operation should declare how an agent may recover.

The existing VibeEasy classifications are a strong base:

```text
never
safe
backoff
inspect_first
after_user_action
```

Examples:

```text
workspace.read
→ safe

workspace.exec timeout after possible start
→ inspect_first

provider rate limit
→ backoff

authentication required
→ after_user_action

invalid input
→ never
```

The protocol should make these semantics machine-readable rather than expecting the agent to infer them from prose.

---

# 17. Operation Identity

Keep separate identities for separate concepts:

```text
request_id
trace_id
operation_id
process_id
error_id
```

A retry may produce a new request/trace while preserving the same logical operation.

Example:

```text
operation_id = logical deploy/checkpoint/create request
request_id   = one transport attempt
trace_id     = one execution trace
process_id   = one spawned process
error_id     = one failure occurrence
```

This becomes especially important for agents reconnecting after network failures.

---

# 18. What VibeEasy Should Standardize

VibeEasy should **not** try to standardize:

```text
a replacement for HTTP
a replacement for MCP
a replacement for JSON-RPC
a custom terminal protocol
a custom language-server protocol
```

VibeEasy **could** standardize:

> A transport-neutral remote-development capability model for coding agents.

The interesting standard includes:

```text
capability names
schemas
workspace semantics
edit semantics
operation/process handles
retry/idempotency semantics
log/event cursors
error model
code-intelligence references
browser-observation semantics
checkpoint/deployment semantics
```

That is much more reusable than a VibeEasy-only wire format.

---

# 19. Proposed Stack

```text
┌─────────────────────────────────────────────┐
│     VibeEasy Remote Development Model       │
│                                             │
│ capabilities + JSON schemas                 │
│ public IDs                                  │
│ errors/retries                              │
│ cursors                                     │
│ process/operation handles                   │
│ edit semantics                              │
└──────────────────────┬──────────────────────┘
                       │
             ┌─────────┴─────────┐
             │                   │
            MCP                 REST
     Streamable HTTP           HTTP
       structured JSON         JSON
             │                   │
             └─────────┬─────────┘
                       ▼
               application services
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
       Sandbox      PostgreSQL    providers
```

Borrow specialized concepts from:

```text
MCP
→ tool discovery / agent invocation

JSON Schema
→ contracts

LSP
→ text edits / semantic code intelligence

REAPI / CAS
→ large immutable blobs

VibeEasy
→ durable operations / retry semantics / cursors / live workspace model
```

---

# 20. Initial Recommendation

For the MVP, keep the protocol deliberately small.

Start with:

```text
apps.list
apps.search
apps.inspect

workspace.ensure
workspace.state
workspace.read
workspace.list
workspace.apply_edits
workspace.exec
workspace.processes
workspace.logs
workspace.checkpoint
```

Then layer in:

```text
code intelligence
browser observation
production deployment
managed capabilities
```

Do not design the entire future standard before the real development loop is running.

The best next step is to define the first canonical wire schemas in `packages/protocol` and ensure REST + MCP are thin adapters over them.
