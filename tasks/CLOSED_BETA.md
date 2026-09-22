# VibeEasy Closed Beta MVP Contract

This document is the release contract for the first controlled VibeEasy closed beta.

It does **not** describe behavior that is already implemented. Active implementation truth remains in `../docs/`, code, tests, and provider state. The numbered task files in this folder define the work required to make this contract true.

The target beta is approximately **20–30 technical users**. The purpose is to validate the real product with enough users to expose workflow and reliability problems without introducing public-launch support, billing, or abuse-management complexity.

## Product statement

VibeEasy is a **model- and client-independent cloud headless IDE and application platform**.

The beta must prove that a capable external LLM/coding agent can connect through the public VibeEasy interface and develop an application without hidden knowledge available only to a VibeEasy-owned agent.

```text
Human
  │
  │ intent / approval / judgment
  ▼
Any capable LLM / coding agent
  │
  │ MCP (primary machine interface)
  ▼
VibeEasy
  │
  ├── project identity and recovery
  ├── headless development workspace
  ├── live preview
  ├── shell/runtime observation
  ├── code intelligence
  ├── browser observation
  ├── durable checkpoints
  └── production deployment
        │
        ▼
Cloudflare-hosted application
```

VibeEasy does not provide or pay for model inference. A user may use ChatGPT, Claude, Cursor, VS Code, another MCP host, a custom company agent, or a future compatible client.

## Closed-beta release invariants

### 1. No hidden-agent dependency

No core workflow may depend on a private VibeEasy system prompt or on behavior implemented only by a VibeEasy-owned agent.

Cross-tool operating knowledge belongs in:

```text
MCP server instructions
tool names/descriptions/schemas
structured tool results
public REST/MCP contracts
application conventions
safe platform defaults
```

A client that performs the standard MCP initialize + tools flow must be able to discover enough information to use VibeEasy correctly.

### 2. Natural project lifecycle

A beta user must be able to say things equivalent to:

```text
"show my projects"
"open the CRM"
"continue what I was working on yesterday"
"create a customer tracker"
"archive this project"
```

without knowing or supplying a VibeEasy workspace ID.

The platform may retain workspace identity internally for authorization and future collaboration. It must not be a prerequisite for normal personal-project use.

### 3. Live development is the default

The ordinary development loop is:

```text
find/create app
→ workspace.ensure
→ surface preview immediately
→ keep preview open
→ edit files / run commands
→ Vite HMR updates the existing preview
→ inspect/fix
→ checkpoint when stable
```

Normal source edits must not require deploys, manual refreshes, repeated preview creation, or agent-managed competing Vite processes.

### 4. Headless IDE means edit + execute + observe

The agent needs the machine equivalent of the useful parts of an editor, terminal, language server, browser, and DevTools.

The beta surface is intentionally compact:

```text
Projects
  apps.list / apps.search / apps.inspect / apps.create / lifecycle

Workspace/runtime
  ensure / files / exec / logs / processes / checkpoint

Code intelligence
  TypeScript outline / definition / references / diagnostics

Browser
  open / inspect / interact / screenshot / close

Production
  deploy / inspect current production / deployment history
```

Unix remains the primary general-purpose coding environment. Do not create inferior MCP wrappers around `rg`, `sed`, Git, `pnpm`, `jq`, or other normal shell tools.

### 5. Progressive context disclosure

Agent-facing APIs should return the minimum high-signal information required to decide what to inspect next.

Prefer:

```text
locations
counts
summaries
bounded output
cursors
structured errors
```

over giant source files, full browser DOM dumps, unbounded logs, or provider payloads.

### 6. Durable source and disposable compute

The managed GitHub repository remains authoritative durable application source.

```text
vibeeasy/dev = durable development checkpoints
main         = production-intended source
```

Physical Cloudflare Sandbox compute is disposable. A destroyed development container must be recoverable from the latest checkpoint. Uncheckpointed work is intentionally ephemeral and the product must make that behavior understandable.

### 7. Production is real

The closed beta is not complete if it can only preview applications.

A checkpointed application must be deployable through VibeEasy to Workers for Platforms using an exact source SHA and a clean build. The deployment path must include the standard v1 D1 database, migrations, static assets, health verification, dispatch routing, and durable deployment history.

A failure before production publication must leave the previous production version serving traffic. If a provider update has an uncertain outcome, the system must represent that uncertainty and reconcile it rather than report fabricated failure/success.

### 8. Human control plane stays small

The human control panel is **not** a browser IDE and is not where VibeEasy supplies an AI chat.

Its beta job is:

```text
own projects
find projects
open live previews
understand development/production state
see deployment history
perform safe project lifecycle actions
recover when something needs human attention
```

The conversation/coding experience remains in the user's chosen LLM/client.

### 9. Closed-beta cost and safety boundaries

The beta needs explicit admission and small hard limits before external testers receive access.

The platform must bound:

```text
project count
active browser sessions
concurrent/queued deployments
workspace command duration/output
provider-backed ephemeral resources
```

This is not billing or a complete usage-metering system. It is protection against accidental agent loops and runaway beta costs.

### 10. Cleanup is conservative

Ephemeral compute must not accumulate indefinitely. Persistent resources must never be deleted based on a guessed name.

Cleanup/reconciliation must prove ownership before destructive provider operations and must distinguish:

```text
known resource intentionally expiring
known resource unexpectedly missing
provider resource with uncertain local ownership
provider operation with uncertain outcome
```

## Required implementation sequence

Finish the current development-foundation acceptance first:

1. `12-real-cloud-golden-e2e.md`

Then execute the closed-beta product queue:

1. `24-closed-beta-access-and-personal-workspace.md`
2. `25-natural-project-discovery-and-lifecycle.md`
3. `26-model-independent-mcp-operating-contract.md`
4. `27-per-app-preview-origins.md`
5. `28-browser-observation.md`
6. `29-typescript-code-intelligence.md`
7. `30-closed-beta-quotas-and-guardrails.md`
8. `31-production-d1-and-migrations.md`
9. `32-production-deployment-workflow.md`
10. `33-control-panel-mvp.md`
11. `34-maintenance-and-reconciliation.md`
12. `16-sentry-and-otel-export.md`
13. `35-closed-beta-product-golden-e2e.md`
14. `17-pre-beta-observability-validation.md`

Tasks 16 and 17 remain the existing observability release gates. They are intentionally late so the final product flows exist before vendor instrumentation and integrated failure validation are completed.

## Final automated product journey

The closed-beta product acceptance must prove approximately this path against real deployed infrastructure:

```text
fresh invited user
→ authenticate / authorize a standards-compliant MCP client
→ inspect MCP instructions + tools
→ list projects without a workspace ID
→ create an app
→ ensure development workspace
→ open live preview
→ modify frontend and observe HMR in the same browser session
→ add/use an API + D1-backed data path
→ use code diagnostics
→ introduce a browser/runtime failure
→ detect it through VibeEasy browser/runtime observation
→ fix it
→ checkpoint
→ deploy production
→ verify production URL + persisted D1 data
→ attempt a broken later deployment
→ verify previous production stays healthy
→ destroy development Sandbox/browser session
→ establish a new client session
→ search for the existing project by name
→ rehydrate from the durable checkpoint
→ continue editing
```

Also retain Task 12's destructive development invariant:

```text
checkpoint baseline
→ uncheckpointed edit
→ verify edit is visible
→ destroy physical development compute
→ rehydrate
→ uncheckpointed edit is gone
→ checkpoint baseline is restored
```

## Interoperability gate

Automated acceptance must use a provider-neutral MCP client rather than importing VibeEasy application services directly.

Before inviting the first beta cohort, manually verify the same public MCP endpoint with at least **two unrelated real MCP hosts/LLM clients**. This is an interoperability check, not a reason to add client-specific production code.

Record:

```text
client/host name + version when available
date
OAuth success/failure
tool discovery
project create/reopen
workspace development loop
checkpoint/deploy result
any client-specific limitation observed
```

Do not weaken or fork the public protocol to make one host work unless the behavior is standards-compatible and beneficial to the general contract.

## Explicit non-goals for this beta

Do **not** block the first closed beta on:

```text
VibeEasy-owned LLM inference or chat UI
@vibeeasy/sdk runtime capability product
managed email
payments
customer-app managed authentication
R2/KV/Queues as generalized customer capabilities
custom production domains
teams / organization administration
billing or metered plans
bring-your-own GitHub repository
Git branch/source-control UI
browser VS Code / Monaco / terminal UI
multi-language app standards
provider portability away from the current Cloudflare runtime
full product analytics warehouse
perfect resource lifecycle policy
zero-downtime database rollback
```

These may become post-beta tasks only when they solve observed product needs.

## Release decision

The beta is ready when Tasks 12, 24–35, 16, and 17 are complete with their real-provider gates, and the final product journey works without Félix having to explain VibeEasy's internal architecture to the model or manually repair the ordinary path.

The goal of the first cohort is then to discover where real humans and arbitrary agents still get confused or fail—not to continue expanding the architecture before they use it.
