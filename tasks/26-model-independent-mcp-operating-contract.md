# Task 26 — Model-Independent MCP Operating Contract

**Priority: P0 — core product requirement**

## Goal

Make VibeEasy understandable and safely operable by an arbitrary capable MCP-connected coding agent without relying on a hidden VibeEasy-specific system prompt.

This task does not add a VibeEasy-owned agent. It makes the public MCP server itself teach the product workflow.

## Product invariant

> No core development workflow may depend on knowledge available only to a VibeEasy-owned client or model.

The ordinary agent should be able to infer the expected lifecycle from MCP initialization metadata, tool descriptions, schemas, annotations, structured results, and canonical errors.

## 1. Add MCP server instructions

Configure the MCP server's standard instructions/capability mechanism using the installed official SDK version.

The instructions should be concise enough to be useful in model context and should cover cross-tool behavior that individual tool descriptions cannot express clearly.

At minimum teach:

### Existing project recovery

```text
- If the user refers to an existing/previous project, search/list first.
- Do not create a new app unless the user asks for a new app or no intended project exists.
- Use workspace.ensure to open/recover a project.
```

### Live preview

```text
- Call workspace.ensure near the beginning of an editing session.
- Surface preview_url to the user as soon as it is ready.
- Ordinary compatible frontend edits appear through Vite HMR.
- Do not restart the canonical dev server or ask the user to refresh after routine edits.
```

### Coding efficiency

```text
- Use the shell for ordinary text/file/Git/build/test operations.
- Prefer bounded/narrow reads.
- Use code intelligence for semantic questions when available.
- Avoid node_modules, generated output, lockfiles, or giant logs unless needed.
```

### Verification

```text
- Run focused checks after meaningful changes.
- Use browser/runtime inspection to verify the app actually works.
- Fix observable failures before calling work complete when reasonably possible.
```

### Durability

Before Task 36, source checkpointing remains the current implemented behavior. Once Task 36 is implemented, update the executable instructions/tool descriptions so the supported standard-app contract is:

```text
- workspace.checkpoint makes the supported development state recoverable.
- This includes durable source and the local development DB snapshot for the standard v1 app.
- Uncheckpointed source or local DB changes can disappear if physical development compute is destroyed.
- Checkpoint meaningful stable milestones, not every keystroke/database mutation.
- Production deploy uses committed migrations; it does not copy preview database rows into production.
```

Do not expose R2, Miniflare, `.wrangler/state`, or provider snapshot mechanics in agent instructions.

### Retry semantics

```text
- Respect canonical retry classes.
- inspect_first means inspect before retrying side-effectful work.
- workspace.exec can have unknown outcome after timeout.
- a checkpoint that only partially became durable must not be treated as a complete success.
```

### Production

Once Task 32 exists, instructions must also explain the deploy handoff without embedding provider implementation details.

## 2. Rewrite tool descriptions as an operating interface

Review every MCP tool description, especially:

```text
apps.*
workspace.*
future browser.*
future code.*
future production.*
```

Each description should answer the useful agent questions:

```text
when should I call this?
what does it guarantee?
what should I not infer?
can I retry it?
does it wake compute?
does it make state durable?
```

Avoid verbose provider-centric prose.

Examples of semantics to make explicit:

- `workspace.ensure` returns the user-facing live preview and need not be repeated after every edit;
- `workspace.write` changes the live checkout immediately but does not make it durable;
- after Task 36, local preview DB writes also remain uncheckpointed until `workspace.checkpoint` succeeds;
- `workspace.checkpoint` makes the supported development checkpoint durable and must not claim complete success if source/DB durability is incomplete;
- `workspace.logs` is bounded/observational and does not wake compute;
- `workspace.exec` is not exactly once;
- `apps.search` should be used before creating when the user references an existing project.

## 3. Structured results should reinforce the model

Do not rely only on prose instructions.

Review successful MCP `structuredContent` so important state is explicit.

For example `workspace.ensure` should make it trivial to understand:

```text
workspace is ready
preview URL
hot reload/live development expectation when appropriate
```

After Task 36, checkpoint results should expose enough high-level durability state to distinguish a complete recoverable checkpoint from a failed/incomplete one without leaking storage-provider identities.

Do not expose provider process IDs, Sandbox identities, R2 keys, or D1 IDs to make the result feel richer.

Where existing results are already sufficient, leave them alone.

## 4. Keep security/correctness server-side

MCP instructions are guidance, not enforcement.

Do not move any of these into prompt-only policy:

```text
authorization
OAuth scope enforcement
path validation
provider credential isolation
idempotency
workspace serialization
preview access control
quota enforcement
archive/delete safety
checkpoint source/DB coherence
```

The server remains correct when a model ignores the instructions.

## 5. Scopes

Review `agentScopes` against the actual beta tool surface.

Add only scopes that represent meaningful capability boundaries. Do not create one scope per tool.

Likely beta groupings remain around:

```text
apps:read
apps:write
workspace:read
workspace:write
workspace:exec
deployments:read if needed
deployments:write
```

Browser/code-inspection permissions should reuse coherent existing workspace read/write boundaries unless a real security distinction justifies another scope.

Update consent copy so a human sees understandable permission categories rather than tool names/provider internals.

## 6. Compatibility/interoperability tests

Add an MCP protocol-level test using a real client implementation or protocol test harness that performs:

```text
initialize
→ observe server instructions/capabilities
→ tools/list
→ inspect expected descriptions/schemas
→ call representative tools through MCP transport
```

The test must not import `AppsService`/`HeadlessIdeService` and present that as MCP acceptance.

Retain Task 12 as the real-cloud proof of OAuth + MCP execution.

Task 35 provides the final named Claude/Gemini/ChatGPT web interoperability proof.

## 7. Context-size discipline

Set a practical instruction-size target and test against accidental bloat.

Do not paste the entire architecture into MCP initialization context.

The instructions should describe product workflow. Detailed schemas remain attached to tools; provider internals remain server-side.

## Tests

Prove at least:

- initialize exposes the intended standard instructions;
- tools/list is sufficient to discover project/workspace operations;
- descriptions encode the important retry/durability/live-preview distinctions;
- after Task 36, checkpoint guidance explicitly covers recoverable local DB state and the fact that preview rows are not copied into production;
- instructions tell the agent to search before duplicating an existing project;
- MCP scopes still fail closed;
- no provider IDs/secrets appear in instructions/tool results;
- protocol-level tests use the public MCP handler.

## Documentation impact

Update `docs/architecture.md` to establish the durable invariant that cross-tool agent guidance is part of the public MCP contract and that VibeEasy does not depend on a private owned-agent prompt.

Do not duplicate the full instruction text into docs; the executable server configuration is authoritative.

## Verification

Run focused MCP tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

And rerun Task 12's configured real-cloud MCP acceptance after material MCP protocol changes.

## Acceptance criteria

- server-level instructions are exposed through the standard MCP mechanism supported by the pinned SDK;
- an agent can discover the intended project → workspace → edit → inspect → checkpoint workflow without hidden VibeEasy client knowledge;
- tool descriptions accurately state live-preview/durability/retry semantics;
- after Task 36, checkpoint semantics cover both supported source and local development DB recovery without provider-detail leakage;
- instructions remain compact;
- security/business enforcement remains server-side;
- MCP OAuth/scopes remain fail-closed;
- real-cloud acceptance still works.

## Non-goals

- No VibeEasy AI agent.
- No client-specific prompts for ChatGPT/Claude/Gemini/Cursor.
- No model routing/inference.
- No Skills marketplace in this task.
- No protocol fork or custom MCP extension solely for VibeEasy.
