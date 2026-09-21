Yes. This is one of the places where VibeEasy needs a very strict architecture, because otherwise you end up with:

```text
REST says one thing
MCP says another
Skills teach a third workflow
LLM guesses the rest
```

The fix is to make **REST, MCP, and Skills different views over one canonical capability model**, not three implementations.

## The core rule

There should be exactly one implementation path:

```text
                    canonical capability
                           │
                     application service
                           │
          ┌────────────────┼────────────────┐
          │                │                │
         REST             MCP            internal
       adapter          adapter          callers
```

For example, there should be exactly one:

```ts
AppsService.list(...)
SandboxService.ensure(...)
SandboxService.exec(...)
BrowserService.inspect(...)
CodeService.definition(...)
```

REST doesn't implement app listing.

MCP doesn't implement app listing.

A Skill definitely doesn't implement app listing.

They all call the same capability.

That part is already consistent with the direction in `AGENTS.md`.

---

# I would add a canonical capability registry

Right now the biggest future drift risk is that REST and MCP will separately define:

```text
names
input schemas
output schemas
descriptions
retry semantics
permissions
docs
```

Instead, define these once.

Conceptually:

```ts
const capabilities = {
  "apps.list": {
    input: AppsListInput,
    output: AppsListOutput,

    auth: ["apps:read"],

    semantics: {
      mutation: false,
      retry: "safe",
    },

    description:
      "List projects the current actor can access.",

    handler: appsService.list,
  },

  "workspace.ensure": {
    input: WorkspaceEnsureInput,
    output: WorkspaceEnsureOutput,

    auth: ["workspace:write"],

    semantics: {
      mutation: true,
      retry: "idempotent",
    },

    description:
      "Restore/start the development environment and return its live preview.",

    handler: sandboxService.ensure,
  },
}
```

Not necessarily literally one giant object, but **one authoritative semantic definition per capability**.

Then:

```text
capability
    │
    ├── REST route
    ├── MCP tool
    ├── generated docs
    ├── SDK later
    └── Skill documentation
```

That eliminates a huge class of drift.

## Shared contracts belong in `packages/protocol`

For externally visible semantics:

```text
input/output schemas
IDs
enums
cursor formats
error codes
execution outcome
resource states
```

use shared Zod schemas/types.

Example:

```ts
export const workspaceExecInput = z.object({
  app_id: appIdSchema,
  argv: z.tuple([z.string()]).rest(z.string()),
  cwd: z.string().optional(),
});
```

REST:

```ts
const input = workspaceExecInput.parse(...)
```

MCP:

```ts
inputSchema: workspaceExecInput
```

Same schema.

No handwritten copy.

---

# REST and MCP should not necessarily be identical

This is important.

I would **not** force a mechanical 1:1 mapping where every REST endpoint automatically becomes an MCP tool.

Humans/API clients and LLMs have different ergonomics.

The underlying capability should be the same:

```text
SandboxService.ensure()
```

but its adapters can be different.

REST might expose:

```text
POST /v1/apps/:id/sandbox/ensure
```

MCP:

```text
workspace.ensure
```

The MCP tool can have a much better description for agents:

> Restore or start the app's development environment and return its stable live-preview URL. Call near the beginning of editing. Do not call again after each source edit because HMR updates the existing preview.

REST doesn't need all that prose.

So:

> **Share semantics, not transport ergonomics.**

---

# Skills should sit above MCP, not beside it

This is where I'd be careful.

A Skill should **not contain business behavior**.

Bad:

```text
skill:
  query PostgreSQL directly
  call GitHub
  manipulate Sandbox
```

Now you've created another implementation.

Instead:

```text
Skill
 ↓
teaches an LLM how to compose
 ↓
MCP capabilities
 ↓
application services
```

For example a VibeEasy `"build-app"` skill could explain:

```text
find existing project first
→ apps.search

or create
→ apps.create

start environment
→ workspace.ensure

orient cheaply
→ shell + code.outline

edit
→ workspace.write / exec

verify
→ code.diagnostics
→ app.inspect

checkpoint stable work
→ workspace.checkpoint
```

That's a **workflow recipe**, not another API.

So the layers become:

```text
Skills
= how to work effectively

MCP
= machine-friendly capability interface

REST
= general programmatic capability interface

Application services
= actual behavior

Protocol
= shared contracts
```

That distinction is extremely important.

---

# How do you stop Skills themselves from drifting?

Skills should reference capability names rather than duplicating their contracts.

For example, don't write:

> `workspace.ensure` takes `app_id`, timeout, branch, port, sleepAfter...

That will go stale.

Instead:

> Use `workspace.ensure` to restore the development environment. Its tool schema is authoritative.

Skills should document:

```text
when to use a tool
why
workflow ordering
common mistakes
context-efficient strategies
UX expectations
```

Not:

```text
full request schema
full response schema
every possible field
```

The MCP server itself exposes those.

That makes Skills much more durable.

---

# I would expose a machine-readable capability manifest too

This could become very useful.

Something like:

```text
GET /v1/capabilities
```

internally or publicly.

Result:

```json
{
  "capabilities": [
    {
      "name": "workspace.ensure",
      "category": "workspace",
      "mutation": true,
      "retry": "idempotent",
      "requires": ["workspace:write"]
    },
    {
      "name": "workspace.exec",
      "category": "runtime",
      "mutation": true,
      "retry": "unknown-outcome"
    },
    {
      "name": "code.definition",
      "category": "code",
      "mutation": false,
      "retry": "safe"
    }
  ]
}
```

Then tests can compare:

```text
canonical registry
        │
        ├── MCP registered tools
        └── REST exposed capabilities
```

and fail CI when something is accidentally missing.

That gives you automated drift detection.

---

# CI can catch a lot of this

I would eventually have a contract test that says:

```text
for each externally exposed capability:

canonical schema exists
handler exists
authorization policy exists
retry semantics exist

if MCP exposed:
    MCP input schema == canonical input schema
    MCP name registered exactly once

if REST exposed:
    route maps to same capability handler

Skill references:
    every referenced MCP capability actually exists
```

This doesn't need to be some giant codegen framework.

A simple registry + tests can do most of it.

For example:

```ts
expect(mcpToolNames.sort()).toEqual(
  capabilities
    .filter(c => c.mcp)
    .map(c => c.name)
    .sort()
)
```

That catches:

> Skill says `browser.inspect`, but someone renamed it to `browser.observe`.

Or:

> REST supports `apps.search`, MCP forgot to expose it.

---

# Then: what does an arbitrary LLM actually need?

This is the other half.

A random LLM connecting to VibeEasy should **not need VibeEasy-specific training**.

It should become competent from four things:

```text
1. MCP server instructions
2. good tool names + descriptions
3. small Skills for workflows
4. high-signal structured responses
```

That is enough.

The LLM does not need a 100-page platform manual in context.

## The server instructions should teach the mental model

Something like:

```text
VibeEasy is a live application-development environment.

Projects:
- Search existing projects before creating duplicates.
- apps.list shows accessible projects.
- apps.search finds projects by name.

Development:
- workspace.ensure restores the development Sandbox and returns a live preview.
- Keep the preview open; normal source edits update it through HMR.
- Do not restart the dev server after normal edits.

Coding:
- Prefer Linux tools for ordinary filesystem/text/Git work.
- Use semantic code tools when symbol identity or type information matters.
- Prefer narrow reads and progressive context disclosure.

Verification:
- Use code.diagnostics for focused code problems.
- Use app.inspect for normal runtime/browser health.
- Use browser.inspect before screenshots when structured data is sufficient.

Durability:
- Uncheckpointed Sandbox edits are ephemeral.
- workspace.checkpoint makes stable development work durable.
- Do not checkpoint broken intermediate states unless explicitly useful.

Execution:
- workspace.exec may have unknown outcome after timeout.
- Inspect state before retrying commands with side effects.
```

That teaches the environment without eating enormous context.

---

# Tool names matter enormously

For a generic LLM, these are understandable:

```text
apps.list
apps.search
apps.inspect

workspace.ensure
workspace.exec
workspace.logs
workspace.processes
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

app.inspect

production.deploy
```

You don't need much explanation to understand the ontology.

Compare that to:

```text
sandbox.prepareEnvironment
repository.findUserApps
runtime.performExecution
```

Much worse.

The namespaces themselves teach the model what exists.

---

# Response design matters as much as tool design

The LLM should not receive huge blobs.

Default responses should answer:

> What happened, what matters, and what can I do next?

For example `workspace.ensure`:

```json
{
  "status": "ready",
  "app": {
    "id": "app_...",
    "name": "CRM"
  },
  "preview": {
    "url": "https://app_....sandbox.vibeeasy.dev",
    "hot_reload": true
  },
  "workspace": {
    "dirty": false
  }
}
```

No:

```text
Cloudflare DO ID
container ID
GitHub repository
installation ID
dev process PID
internal port metadata
provider token
```

unless explicitly requested.

Similarly:

```text
apps.list
```

should return:

```json
{
  "apps": [
    {
      "id": "app_...",
      "name": "CRM",
      "last_activity_at": "...",
      "status": "ready"
    }
  ]
}
```

Not internal implementation data.

---

# Skills should probably be very small

I could see perhaps:

```text
vibeeasy-development
vibeeasy-debugging
vibeeasy-deployment
```

rather than twenty micro-skills.

`vibeeasy-development` teaches:

```text
retrieve/create
ensure
orient
edit
verify
checkpoint
```

`vibeeasy-debugging` teaches:

```text
app.inspect first
browser/server correlation
code diagnostics
narrow logs
fix
verify again
```

`vibeeasy-deployment` later teaches:

```text
clean diagnostics/tests
checkpoint
deploy exact source
verify production
```

Most interactions may not even need explicit Skill loading if MCP instructions are good enough.

---

# One important concept: capability maturity

I would not expose half-working tools to the LLM.

The capability registry could track:

```text
internal
experimental
stable
```

Only `stable` tools appear in the normal MCP server.

That prevents the agent from seeing:

```text
workspace.syncLegacyRepo
sandboxDebugRawFetch
previewInternalToken
```

just because those functions exist internally.

A model performs better when its action space is small.

This is the same context-efficiency principle again:

> **Don't expose everything the platform can technically do. Expose the smallest stable action set that lets the model accomplish the job.**

---

# I think the full architecture becomes

```text
                         LLM
                          │
                MCP server instructions
                          │
                    optional Skills
                          │
                          ▼
                 MCP capability adapter
                          │
          ┌───────────────┼───────────────┐
          │                               │
        REST                           internal
      adapter                           callers
          │                               │
          └───────────────┬───────────────┘
                          ▼
                Capability registry
                          │
                  application services
                          │
       ┌──────────────┬───┴────┬──────────────┐
       ▼              ▼        ▼              ▼
    Postgres        GitHub   Sandbox       Browser
```

And alongside:

```text
packages/protocol
      │
      ├── Zod input/output contracts
      ├── IDs
      ├── enums
      ├── errors
      └── cursors
```

The important invariant is:

```text
Skills never implement behavior.
MCP never implements behavior.
REST never implements behavior.

They describe/adapt capabilities.

Application services implement behavior.
```

That is how I would make REST + MCP + Skills stay synchronized without building some enormous framework.

And for the LLM, the real recipe is surprisingly small:

> **clear ontology + server instructions + minimal stable tools + workflow skills + compact responses + progressive context disclosure.**

That should be enough for a general-purpose web LLM to use VibeEasy effectively without having to ingest your entire architecture every session.
