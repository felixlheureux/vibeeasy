# Task 26 — Model-Independent MCP Operating Contract

**Priority: P0 — core product requirement**

## Goal

Make VibeEasy understandable and safely operable by an arbitrary capable MCP-connected coding agent without relying on a hidden VibeEasy-specific system prompt.

This task does not add a VibeEasy-owned agent. It makes the public MCP server itself teach the product workflow.

Task 37 later performs the comprehensive final audit of the complete beta tool surface for derivable parameters, idempotency/retry friction, result size, and context cost. This task must not knowingly encode internal plumbing or opaque retry ceremony into the operating guidance that Task 37 would then have to teach models to work around.

## Product invariant

> No core development workflow may depend on knowledge available only to a VibeEasy-owned client or model.

The ordinary agent should be able to infer the expected lifecycle from MCP initialization metadata, tool descriptions, schemas, annotations, structured results, and canonical errors.

A second invariant applies to the interface itself:

> Do not teach the agent to manage context that VibeEasy can safely derive server-side.

Examples include user identity, personal/default workspace identity, provider identities, and internal retry plumbing.

## 1. Add MCP server instructions

Configure the MCP server's standard instructions/capability mechanism using the installed official SDK version.

The instructions should be concise enough to be useful in model context and should cover cross-tool behavior that individual tool descriptions cannot express clearly.

At minimum teach:

### Existing project recovery

```text
- If the user refers to an existing/previous project, search/list first.
- Do not create a new app unless the user asks for a new app or no intended project exists.
- Use workspace.ensure to open/recover a selected project.
- Project discovery does not require a workspace ID; VibeEasy derives personal ownership from authentication.
```

Do not instruct the model to discover/cache workspace IDs, GitHub repositories, branches, provider IDs, or internal source identities.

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
- create/deploy recovery should use normal VibeEasy resource/operation discovery; do not teach the model to manufacture opaque retry tokens as ordinary workflow.
```

Task 37 researches and finalizes the public idempotency/retry mechanics after the full beta surface exists. Do not imply a specific transport identity is safe for deduplication unless current protocol research proves it.

### Production

Once Task 32 exists, instructions must explain the deploy handoff without embedding provider implementation details or asking the model for Git/SHA/D1 identities that deployment can derive.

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

- `apps.list`/`apps.search` operate within authenticated accessible projects and do not require workspace identity;
- `apps.create` expresses project-creation intent without making the model understand provider provisioning or internal durable idempotency state;
- `workspace.ensure` returns the user-facing live preview and need not be repeated after every edit;
- `workspace.write` changes the live checkout immediately but does not make it durable;
- after Task 36, local preview DB writes also remain uncheckpointed until `workspace.checkpoint` succeeds;
- `workspace.checkpoint` makes the supported development checkpoint durable and must not claim complete success if source/DB durability is incomplete;
- `workspace.logs` is bounded/observational and does not wake compute;
- `workspace.exec` is not exactly once;
- `apps.search` should be used before creating when the user references an existing project.

Do not compensate for a bad schema with a long tool description explaining how to find/pass internal IDs. Fix the schema/service contract instead.

## 3. Structured results should reinforce the model

Do not rely only on prose instructions.

Review successful MCP `structuredContent` so important state is explicit and compact.

For example `workspace.ensure` should make it trivial to understand:

```text
workspace is ready
preview URL
hot reload/live development expectation when appropriate
```

List/search results should be compact enough for project selection. Richer detail belongs in inspect/status tools.

After Task 36, checkpoint results should expose enough high-level durability state to distinguish a complete recoverable checkpoint from a failed/incomplete one without leaking storage-provider identities.

Do not expose:

```text
workspace_id merely as relational ownership
provider process IDs
Sandbox identities
R2 keys
D1 IDs
GitHub repository/branch/raw SHA
Workflow/provider operation IDs
```

unless an explicit public product need exists.

Where existing results are already sufficient, leave them alone.

## 4. Keep security/correctness server-side

MCP instructions are guidance, not enforcement.

Do not move any of these into prompt-only policy:

```text
authorization
OAuth scope enforcement
path validation
provider credential isolation
idempotency/retry safety
workspace serialization
preview access control
quota enforcement
archive/delete safety
checkpoint source/DB coherence
ownership/default-workspace resolution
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

The agent never supplies these scopes as tool inputs; they are derived from the OAuth grant.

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

At this stage, assert basic agent-first shape where the relevant tools already exist:

```text
no user_id inputs
no required workspace_id for ordinary personal-project calls
no provider/source IDs in ordinary schemas/results
app_id remains explicit for app-specific operations
```

Task 37 performs the final comprehensive schema/context regression after Tasks 27–34/36 add the rest of the beta surface.

Retain Task 12 as the real-cloud proof of OAuth + MCP execution. Task 35 provides the final named Claude/Gemini/ChatGPT web interoperability proof.

## 7. Context-size discipline

Set a practical instruction-size target and test against accidental bloat.

Do not paste the entire architecture into MCP initialization context.

The instructions should describe product workflow. Detailed schemas remain attached to tools; provider internals remain server-side.

Avoid spending context explaining parameters that should not exist. Task 37 later measures the combined initialize/instructions/tools surface and adds the final regression guard.

## Tests

Prove at least:

- initialize exposes the intended standard instructions;
- tools/list is sufficient to discover project/workspace operations;
- descriptions encode the important retry/durability/live-preview distinctions;
- instructions do not tell agents to discover/cache workspace/provider/source identity;
- ordinary project discovery is described in authenticated-user terms;
- schemas available at this stage do not require auth-derived identity fields;
- after Task 36, checkpoint guidance explicitly covers recoverable local DB state and the fact that preview rows are not copied into production;
- instructions tell the agent to search before duplicating an existing project;
- MCP scopes still fail closed and remain server-derived;
- no provider IDs/secrets appear in instructions/tool results;
- protocol-level tests use the public MCP handler.

## Documentation impact

Update `docs/architecture.md` to establish the durable invariant that cross-tool agent guidance is part of the public MCP contract and that VibeEasy does not depend on a private owned-agent prompt.

Task 37 later adds the broader durable public-API invariant: derivable auth/platform context stays server-side, resource selection remains explicit, and agent context/error rate are first-class interface concerns.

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
- instructions/tool descriptions never require the agent to reason about workspace/provider/source identity that the platform can derive;
- app-specific operations retain explicit stable `app_id` selection rather than hidden current-project state;
- tool descriptions accurately state live-preview/durability/retry semantics;
- tool schemas/results available at this stage follow the agent-first shape and do not rely on explanatory prose to justify internal plumbing;
- after Task 36, checkpoint semantics cover both supported source and local development DB recovery without provider-detail leakage;
- instructions remain compact;
- security/business/idempotency enforcement remains server-side;
- MCP OAuth/scopes remain fail-closed;
- real-cloud acceptance still works.

## Non-goals

- No VibeEasy AI agent.
- No client-specific prompts for ChatGPT/Claude/Gemini/Cursor.
- No hidden mutable current-project session state.
- No model routing/inference.
- No Skills marketplace in this task.
- No protocol fork or custom MCP extension solely for VibeEasy.
- No final cross-surface idempotency redesign here; Task 37 owns the comprehensive beta audit after the full surface exists.
