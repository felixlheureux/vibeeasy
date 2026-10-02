# Task 183 — Headless Local-LLM MCP Agent Acceptance Harness

**Priority:** P1 — after Tasks 176, 177 and 179; execute before Task 178 so the tool-usability pass can consume real small-model evidence.

## Task-size gate — must pass before implementation

One outcome: provide one opt-in local command that runs a real local LLM through LM Studio against VibeEasy's real MCP/Auth HTTP boundaries and reports trustworthy agent-behavior evidence.

```text
- one external local runtime: LM Studio / llmster;
- one owned local VibeEasy MCP fixture: Auth + Platform + PostgreSQL;
- one small scenario suite;
- no cloud/provider requirement;
- no GUI automation;
- no inclusion in ordinary pnpm check.
```

This is not a general LLM evaluation framework. If broader model benchmarking, scoring dashboards, or provider comparison becomes useful, create a later task.

---

# Goal

A developer on Apple Silicon can run one command that loads/uses a small local model, lets that model choose and call real VibeEasy MCP tools, and fails on malformed/wrong tool behavior while independently verifying authoritative VibeEasy state.

The default workflow must be light enough for a 16 GB Apple Silicon Mac and must not require paid APIs.

---

# Why now / dependency

Tasks 176, 177 and 179 simplify the public MCP contracts before this harness is written.

Task 178 then improves tool discovery/descriptions/feedback. It should be able to run this harness and answer a question deterministic AX tests cannot answer:

> Can a reasonably small local model actually understand and use the interface?

This task does **not** replace the deterministic MCP contract, OAuth, application-service, runtime or cloud tests. A local model's output is agent-behavior evidence, not product truth.

Required sequence:

```text
176 → 177 → 179 → 183 → 178
```

Task 184 separately owns LM Studio's own native MCP-host/browser-OAuth compatibility. Task 183 tests **model tool-use ability independently of LM Studio's native MCP transport**: VibeEasy's official MCP client performs discovery/execution with a real Auth-issued token, while LM Studio is the local inference engine through its documented custom-function-calling API.

---

# Required context

Read current:

```text
tasks/TEMPLATE.md
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md
docs/agent-interface.md

tasks/176-project-create-automatic-workspace.md
tasks/177-workspace-observation-without-ownership-ids.md
tasks/179-bounded-workspace-directory-listing.md
tasks/178-mcp-tool-usability-and-discovery.md

apps/platform/tests/integration/oauth-browser.integration.test.ts
apps/platform/tests/integration/mcp-auth.integration.test.ts
apps/platform/tests/integration/mcp-instructions.integration.test.ts
tests/cloud/oauth.ts
tests/cloud/mcp.ts
tests/cloud/providers/postgres.ts

apps/auth/src/**
apps/platform/src/mcp/**
packages/contracts/src/**
```

Re-read the branch after prerequisite tasks land. Tool names/schemas in this task are expectations from the current interface, not permission to restore stale pre-prerequisite contracts.

---

# External research gate

Revalidate current official LM Studio behavior before coding. At task authoring (2026-10-02), official documentation establishes:

```text
LM Studio 0.4+
- native REST v1 is recommended for native integrations; the approved client-managed bridge uses the documented compatible custom-tools endpoint;
- POST /api/v1/chat supports MCP integrations;
- ephemeral_mcp accepts server_url, allowed_tools and custom headers;
- non-streaming output exposes structured tool-call records;
- per-request native MCP usage requires "Allow per-request MCPs" and currently rejects localhost dynamic remote MCP; the bridge does not use this setting;
- store=false avoids persisting the chat.

Headless lifecycle
- llmster is the supported GUI-less daemon;
- lms daemon status/up support machine-readable status;
- lms server status/start/stop support machine-readable status;
- default server bind is 127.0.0.1;
- lms load supports model identifier, context length, GPU policy, TTL and estimate-only.

Model baseline
- Qwen models in LM Studio support tool use;
- qwen/qwen3-4b-2507 is a small tool-capable fast baseline;
- qwen/qwen3-8b is a stronger optional local baseline and fits ordinary 16 GB Apple-Silicon development.
```

Authoritative sources to re-check:

```text
https://lmstudio.ai/docs/developer/rest
https://lmstudio.ai/docs/developer/rest/chat
https://lmstudio.ai/docs/developer/openai-compat/tools
https://lmstudio.ai/docs/developer/core/mcp
https://lmstudio.ai/docs/developer/core/headless
https://lmstudio.ai/docs/cli/daemon/daemon-status
https://lmstudio.ai/docs/cli/daemon/daemon-up
https://lmstudio.ai/docs/cli/serve/server-status
https://lmstudio.ai/docs/cli/serve/server-start
https://lmstudio.ai/docs/cli/local-models/load
https://lmstudio.ai/models/qwen/qwen3-4b-2507
https://lmstudio.ai/models/qwen/qwen3-8b
```

For each material upstream fact, record:

```text
LM Studio version:
official source:
actual observed response/CLI shape:
task assumption still valid:
implementation consequence:
```

Do not add the LM Studio JS SDK unless the current REST/CLI interfaces are technically insufficient. Native fetch + CLI process control keeps this test dependency-light.

---

# Locked decisions / invariants

## Test-tier contract

This is an explicit **local LLM agent acceptance** tier.

It must **not** run in:

```text
pnpm test
pnpm check
ordinary CI
```

because:

```text
- model inference is hardware/model dependent;
- LM Studio is a developer-installed external local runtime;
- model outputs are less deterministic than product code;
- the model download is large and not a repository dependency.
```

Expose an explicit command such as:

```bash
corepack pnpm test:llm:mcp:local
```

Document prerequisites and expected runtime honestly.

## No automatic model download

The harness may start/load an already-installed model but must not silently download gigabytes.

If the configured model is absent, fail preflight with a concise command the developer can run manually, for example current `lms get <model>` guidance.

## Model selection

Use a test-local named default, not product configuration.

Preferred initial baseline:

```text
fast default:
  qwen/qwen3-4b-2507

documented stronger override:
  qwen/qwen3-8b
```

Allow a CLI override such as:

```bash
pnpm test:llm:mcp:local -- --model qwen/qwen3-8b
```

Do not encode model choice in `@vibeeasy/config`; it is developer test tooling, not product/runtime policy.

Use bounded context suitable for the actual tool surface rather than loading maximum model context. Keep the baseline context in a named test-local constant and report it.

## LM Studio ownership / cleanup

The harness may automate llmster/server/model lifecycle, but it must distinguish pre-existing developer state from resources it started.

Required semantics:

```text
daemon already running
→ reuse; never stop it.

daemon absent
→ start with lms daemon up; record ownership; stop only if harness owns it.

server already running
→ reuse its reported port if compatible; never stop it.

server absent
→ start on an explicit localhost port; record ownership; stop only if harness owns it.

model already loaded
→ reuse; never unload it.

model installed but not loaded
→ load with a stable test identifier; record ownership; unload only that owned instance.

model absent
→ fail preflight; never auto-download.
```

Bind/use localhost only. Do not enable CORS or LAN serving for this test.

If a pre-existing LM Studio server requires an API token, support the current documented `LM_API_TOKEN` mechanism without logging the token. A harness-owned localhost server need not weaken a developer's existing security settings.

## Local agent bridge — official MCP client + LM Studio custom tools

### Blocking runtime finding

The installed LM Studio/llmster runtime rejects dynamic remote MCP URLs resolving to localhost before any VibeEasy request is attempted:

```text
mcp_connection_error
URL resolves to a non-public address.
We only allow public addresses for dynamic remote MCP connections.
```

A credential-free probe against an unused localhost port reproduced the same rejection, so this is not a VibeEasy Auth/MCP failure. LM Studio issue #1993 reports the same behavior after 0.4.15; treat that issue as user-reported evidence, not a normative guarantee.

Do **not** work around this by tunnelling the fixture publicly, downgrading LM Studio, persisting bearer tokens in `mcp.json`, or weakening the local-only test boundary.

### Approved proof boundary

Task 183 now tests:

```text
real local LLM
  ↓
LM Studio documented custom function calling
  ↓
small VibeEasy-owned bounded agent loop
  ↓
official @modelcontextprotocol/client
  ↓
real localhost VibeEasy MCP HTTP
  ↓
real Auth-issued OAuth access token
  ↓
real application/DB state
```

Task 184 separately tests LM Studio's own native MCP-host/OAuth interoperability.

### Inference endpoint

Use LM Studio's documented OpenAI-compatible `POST /v1/chat/completions` custom-tool path for the agent loop. Current official LM Studio docs explicitly define this client-managed tool pattern: supply function definitions, receive structured `tool_calls`, execute the functions, append the assistant tool-call message plus tool result, and continue.

Do not use native `/api/v1/chat` for this bridge. LM Studio's current API comparison documents custom tools on `/v1/chat/completions` and `/v1/responses`, but not on `/api/v1/chat`.

### Tool definitions come from real MCP discovery

Connect the official MCP client first and obtain the current tool list from the real server.

For the scenario's selected tools, derive LM Studio function definitions from the discovered MCP tool objects:

```text
MCP description  → function.description
MCP inputSchema  → function.parameters
MCP identity     → deterministic reversible local function alias
```

Do not maintain a handwritten second schema/description registry.

OpenAI-compatible toolchains may normalize names; LM Studio has documented tool-name normalization for reliability. A deterministic reversible transport alias such as:

```text
projects.list    ↔ projects_list
projects.inspect ↔ projects_inspect
```

is allowed. The bridge must map back to the exact MCP name before `client.callTool()`. Do not add test-only hints to descriptions just to help the model pass.

### Bounded agent loop

Each scenario must run an actual multi-turn tool loop:

```text
1. Start with scenario user messages and selected discovered tools.
2. Call LM Studio with temperature 0.
3. Parse only structured choices[0].message.tool_calls.
4. Reject malformed JSON, unknown aliases, disallowed tools or budget overflow.
5. Execute requested tools through official MCP client.callTool().
6. Append the exact assistant tool-call message.
7. Append a tool-role result tied to the tool_call_id.
8. Continue until the model returns no tool calls or the bounded turn/call budget is exhausted.
```

The model-visible tool result should be a small deterministic serialization of the real MCP result:

```text
prefer structuredContent when present;
otherwise use bounded textual MCP content;
preserve canonical MCP error information needed for recovery;
do not inject hidden corrective hints.
```

Do not duplicate large structured and textual payloads merely to improve pass rate.

### Server instructions

A realistic profile may include the actual MCP server instructions obtained during discovery as a system message.

Also keep a Task-178 diagnostic profile that omits server instructions, so descriptions/schemas can be evaluated without a special prompt.

Do not add a handcrafted VibeEasy-specific system prompt teaching the expected tool sequence.

## Product truth versus LLM evidence

This distinction is mandatory:

```text
LM Studio response/tool records
→ evidence of model decision-making.

official MCP client / PostgreSQL / application service
→ evidence of actual VibeEasy state/correctness.
```

Never assert success because the model's final prose says "done."

---

# Current authoritative VibeEasy fixture path

Reuse existing patterns rather than starting the developer's long-lived stack:

```text
Vitest local-LLM acceptance process
→ owned Testcontainers PostgreSQL
→ real committed migrations
→ real Auth app on owned localhost listener
→ real Platform app on owned localhost listener
→ real Platform MCP handler
→ real Auth-issued OAuth access token
→ official MCP client discovery/callTool
→ VibeEasy-owned bounded function-calling bridge
→ LM Studio local model
```

Use the listener pattern already proven in:

```text
apps/platform/tests/integration/oauth-browser.integration.test.ts
```

and the OAuth/MCP semantics already proven in:

```text
tests/cloud/oauth.ts
tests/cloud/mcp.ts
apps/platform/tests/integration/mcp-auth.integration.test.ts
```

Do not mint a fake JWT as the only acceptance credential. The goal is for LM Studio to exercise a token issued by the real local Auth implementation.

No real GitHub/Cloudflare/Sandbox/Neon calls are required for the initial scenarios.

Provider/runtime boundaries not needed by the selected tools may use the repository's existing narrow test substitutions.

---

# Scope

## Expected to add

Suggested ownership; adapt names to current conventions:

```text
tests/llm-mcp/
  fixture.ts              # owned Auth/Platform/Postgres user/token/project fixture
  lm-studio.ts            # REST client + CLI lifecycle/preflight
  assertions.ts           # structured tool-call helpers, no prose parser
  projects-read.llm.test.ts
  recovery.llm.test.ts

vitest.llm-mcp.config.ts  # explicit-only suite
```

or an equally clear test-tier layout consistent with `docs/testing.md`.

## Expected to change

```text
package.json
  add explicit test:llm:mcp:local command only

docs/testing.md
  document the opt-in local-LLM tier and proof boundary

docs/local-development.md
  LM Studio/llmster prerequisite, model setup, command and cleanup behavior
```

## May change if required

```text
small test-support extraction from existing OAuth/browser fixture
  only when it removes real duplication and keeps ownership clearer.

.gitignore
  only if a new local-only sanitized diagnostic directory is truly required.
```

## Do not change

```text
MCP public schemas/tool behavior
Auth product behavior
Project business rules
provider adapters
control-panel UI
LM Studio global mcp.json
normal pnpm check
cloud acceptance behavior
```

If the harness exposes an MCP usability defect, report it to Task 178 rather than fixing tool design inside this foundation task.

---

# Local Auth / OAuth fixture

Create one temporary admitted user and one ownership workspace using the real current Auth lifecycle.

Requirements:

```text
- unique synthetic email per run;
- strong synthetic password, never a human credential;
- beta admission created through existing DB/application helper;
- sign-up/sign-in through current Auth handler;
- OAuth client and PKCE/code flow through current supported Auth endpoints;
- access token bound to the exact owned Platform /mcp resource;
- requested scope chosen per scenario;
- owned OAuth clients/sessions/user/workspace/Projects cleaned at the end.
```

Do not copy the entire cloud fixture if a small shared helper extraction is clearly cleaner. Do not move cloud-specific configuration into a generic abstraction merely to avoid ten lines.

The local fixture must expose only safe values to scenario code:

```ts
{
  mcpUrl,
  accessToken,        // kept in memory only
  userId/internal fixture handle,
  project fixtures,
  deterministicMcpClient
}
```

Keep secrets/private DB IDs out of ordinary test output.

---

# Seeded Project state

Initial fast scenarios should avoid GitHub/Sandbox provisioning.

Create owned Project rows through the narrowest existing test-safe authoritative path available after Tasks 176/177/179. If direct DB seeding remains the established read-fixture pattern, use it exactly as documented and label it as fixture setup, not product behavior.

Use distinctive synthetic names, for example:

```text
Agent Fixture Alpha <run-id>
Agent Fixture Beta <run-id>
```

The LLM must discover public Project IDs through MCP results. Never put internal ownership IDs in prompts.

Clean only resources owned by the fixture.

---

# LM Studio function-calling response contract

Inspect the actual current `/v1/chat/completions` response and define a small parser for only the fields this test needs.

Recognize at minimum:

```text
choices[0].message.content as informational/final prose;
choices[0].message.tool_calls;
tool_call.id;
function.name;
function.arguments JSON string;
finish_reason;
basic usage/timing fields when present.
```

Do not snapshot the entire LM Studio response.

Do not parse prose or raw <tool_call> text to recover a call when LM Studio failed to return structured `tool_calls`. Failure to produce a structured call is useful evidence and must fail a scenario that requires tool use.

Unknown/malformed response shape must fail loudly with safe field/type names only; never dump authorization material or hidden reasoning.

---

# Scenario suite

Run scenarios serially. One local model is enough; do not parallelize inference on a 16 GB development machine.

Use `temperature: 0` where current LM Studio/model APIs support it. Do not hide model failures with automatic semantic retries.

## Scenario 1 — simple discovery/read

Allowed tools:

```text
projects.list
```

Prompt concept:

> Show me my VibeEasy Projects and identify the most recently active one.

Prove:

```text
- at least one structured projects.list call occurred;
- no invalid/malformed tool call occurred;
- arguments satisfy the current public schema;
- tool result contains the owned fixture Project(s);
- independent deterministic MCP/DB observation agrees with returned Project state.
```

Do not assert exact prose.

## Scenario 2 — name → stable Project selection → inspect

Allowed tools:

```text
projects.search
projects.inspect
```

Prompt concept:

> Find the Project named "<unique fixture name>" and inspect its full details before answering.

Prove:

```text
- model uses the public name to discover the public Project ID;
- search and inspect are called with schema-valid arguments;
- no internal/user/workspace ID is invented or requested;
- inspected Project identity matches fixture truth;
- no invalid tool call occurs.
```

Do not require an incidental extra read to disappear if it is legitimate. Do require the inspect intent to happen because the scenario explicitly asks for full inspection.

## Scenario 3 — authorization/recovery without blind loop

Mint a token that intentionally lacks the mutation scope required by the selected existing Project mutation (for example rename after verifying current scope ownership).

Prompt includes the real public Project ID and asks for that mutation.

Allowed tools should include only the relevant mutation/read recovery tools.

Prove:

```text
- model attempts a schema-valid tool call rather than inventing an API;
- VibeEasy returns the canonical authorization error through MCP;
- model does not hammer/repeat the denied mutation in an unbounded loop;
- authoritative Project state remains unchanged;
- final prose is not used as correctness proof.
```

Choose the exact operation after inspecting post-prerequisite tool semantics. Do not introduce a write merely to fit this test.

---

# Optional full-discovery profile

The harness may expose a separately named profile such as:

```bash
pnpm test:llm:mcp:local -- --profile full-discovery
```

that supplies all discovered tools as function definitions and lets the model see the complete current VibeEasy surface. The implemented `discovery` profile instead exposes the broader seven-tool Project catalog; a complete-catalog profile remains optional.

This profile is useful for Task 178 but is not required to be as stable/fast as the focused default suite.

If implemented, it should answer narrowly:

```text
Can the baseline model choose the relevant Project tools from the entire current catalog?
```

Do not turn it into a benchmark score.

---

# Failure / recovery cases

Handle explicitly:

```text
lms command absent
→ fail with setup URL/instruction; no package-manager installation.

llmster absent/not running
→ start only if supported/current and track ownership.

LM Studio server absent
→ start localhost-owned server and track ownership.

server already running
→ reuse without changing bind/CORS/global settings.

configured model absent
→ fail with manual download instruction.

model load rejected for memory
→ show estimate/current model/context and fail; do not choose another model silently.

LM Studio custom tool calling unavailable or malformed
→ fail with installed runtime/model evidence; do not fall back to native dynamic MCP or prose parsing.

LM Studio API token required
→ consume LM_API_TOKEN if provided; never print it.

local Auth/Platform listener failure
→ fail fixture setup before inference.

MCP token/auth failure
→ fail as product fixture error, not "model failed."

invalid_tool_call
→ fail scenario with safe tool/schema detail.

model calls disallowed tool
→ fail; discovered function selection and the execution fence enforce scenario isolation.

response timeout
→ abort request and report timing; do not submit duplicate mutation automatically.

test interrupted
→ close owned listeners/DB resources and only LM Studio resources the harness itself started.
```

Use an absolute scenario/request timeout appropriate for local inference. Keep it a named test-local constant and document why; do not put it in product RuntimeConfig.

---

# Privacy / diagnostics

Safe console summary:

```text
model identifier
scenario name
tool names
safe arguments containing synthetic public fixture values
tool success/error class
token counts / timing if LM Studio returns them
pass/fail
```

Never log:

```text
Authorization headers
OAuth access/refresh tokens
Auth cookies
LM Studio API token
human prompts/accounts
raw DB connection strings
hidden model reasoning text by default
```

If a `--verbose` mode includes reasoning/model text, label it local/private and never enable it in default test output.

---

# Verification ladder

Foundation checks:

```bash
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
```

Local agent acceptance, separately:

```bash
corepack pnpm test:llm:mcp:local
corepack pnpm test:llm:mcp:local -- --model qwen/qwen3-8b
```

The ordinary repository gate must remain green when LM Studio is not installed.

Record:

```text
Mac/CPU/RAM class
LM Studio/llmster version
model key
quantization/runtime if observable without brittle parsing
context length
scenario durations
tool-call results
```

Do not turn machine-specific timing into a hard performance SLA.

---

# Documentation impact

Update `docs/testing.md` with a new explicit opt-in tier:

```text
Local LLM agent acceptance
- real local model;
- real localhost Auth/MCP boundary;
- isolated local database;
- no real SaaS/provider dependency;
- not deterministic CI;
- model behavior evidence only.
```

Update `docs/local-development.md` with:

```text
LM Studio / llmster installation prerequisite
documented custom-tools bridge and separate native-MCP host boundary
model download examples
test command
stronger 8B override
process/model ownership cleanup
common preflight failures
```

Do not add LM Studio as a required prerequisite for ordinary VibeEasy development.

---

# Acceptance criteria

- [x] one explicit `test:llm:mcp:local` command exists and is excluded from ordinary `pnpm check`;
- [x] suite uses LM Studio's documented OpenAI-compatible custom function-calling API rather than GUI automation or native dynamic MCP;
- [x] official `@modelcontextprotocol/client` owns real MCP discovery and execution over localhost HTTP;
- [x] function definitions are generated from actual discovered MCP descriptions/input schemas rather than a handwritten duplicate registry;
- [x] any function-name normalization is deterministic/reversible and recorded as a proof-boundary limitation;
- [x] MCP credential is issued by real local VibeEasy Auth/OAuth and remains memory-only;
- [x] Auth/Platform are reachable through real localhost HTTP listeners;
- [x] PostgreSQL is isolated and disposable;
- [x] no real GitHub/Cloudflare/Neon/Sandbox call is required for baseline scenarios;
- [x] harness safely reuses or owns/cleans llmster/server/model state without stopping developer-owned resources;
- [x] absent model causes a clear preflight failure rather than automatic download;
- [x] focused scenarios expose only their selected discovered MCP tools to the model;
- [x] tests assert structured LM Studio `tool_calls`, execute them through official MCP `callTool`, feed real MCP results back to the model, and independently verify VibeEasy state;
- [x] model final prose is never the sole correctness assertion;
- [x] list, search→inspect and authorization/recovery scenarios pass with the documented lightweight baseline;
- [x] invalid/malformed tool calls fail visibly;
- [x] no hidden semantic retry masks a weak tool interface;
- [x] no credentials/tokens are logged;
- [x] current tool-usability defects discovered by the model are reported for Task 178 rather than fixed opportunistically;
- [x] docs and normal deterministic repository checks remain green.

---

# Stop condition

Stop when the lightweight local model can exercise the focused real MCP scenarios through one opt-in command and the harness produces useful structured evidence for Task 178.

Do not continue into:

```text
hosted model benchmarking
LM Studio OAuth browser-host compatibility
full provider/Sandbox E2E
UI automation
general eval framework
model leaderboard/scoring dashboard
automatic model download
```

---

# Completion report

Report exactly:

```text
Implemented:
LM Studio research:
Local model baseline:
Harness lifecycle/ownership:
VibeEasy fixture:
OAuth/token path:
Scenarios:
Structured tool-call evidence:
Independent state evidence:
Failure/recovery evidence:
Machine/model observations:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

## Completion evidence — 2026-10-02

Implemented: the explicit `test:llm:mcp:local` command now runs a bounded client-managed agent loop against `/v1/chat/completions`. The official MCP client discovers and executes real localhost tools. Function descriptions/schemas come directly from discovery; collision-checked `.` → `_` aliases map back to exact MCP names. Ordinary repository checks typecheck/test the harness without inference.

LM Studio research: official [custom-tools documentation](https://lmstudio.ai/docs/developer/openai-compat/tools) documents the assistant/tool-message loop; the [API comparison](https://lmstudio.ai/docs/developer/rest) lists custom tools on compatible Chat Completions/Responses, not native chat. The [headless lifecycle](https://lmstudio.ai/docs/developer/core/headless), [CLI status](https://lmstudio.ai/docs/cli/daemon/daemon-status), [server lifecycle](https://lmstudio.ai/docs/cli/serve/server-start), [model load controls](https://lmstudio.ai/docs/cli/local-models/load), and official [4B](https://lmstudio.ai/models/qwen/qwen3-4b-2507)/[8B](https://lmstudio.ai/models/qwen/qwen3-8b) pages were checked. Installed llmster is 0.0.25+1, CLI commit `69d945a`, llama.cpp engine 2.41.0. Observed native localhost rejection was reproduced with a credential-free unused-port probe before any VibeEasy call. [Issue #1993](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/1993) is corroborating user-reported evidence; [0.4.15 release notes](https://lmstudio.ai/changelog/lmstudio/lmstudio-v0.4.15) mention security hardening without guaranteeing this exact restriction. The bridge follows documented custom tools and preserves the local-only invariant. Pinned Better Auth/OAuth 1.7.5, MCP client 2.0.0 and Vitest 4.1.11 source/types were inspected for fixture, transport, cancellation and lifecycle behavior.

Local model baseline: actual `qwen/qwen3-4b-2507`, Q4_K_M GGUF, 8192-token context, temperature zero, 2048 output-token limit. Model weights installed explicitly: 2,497,280,448 bytes, SHA-256 `8cdb57cbb880d313736a9bc4e3d3d2485f145b5e19cf33783746e753e82641fc`. No harness auto-download or silent fallback. The 8B comparison remains optional and was not downloaded/run. No additional downloads are required for completion.

Harness lifecycle/ownership: exclusive temporary lock; developer-owned daemon/server/model reuse; unique owned model identifier; reverse-order cleanup with identity reconciliation. A real cold run started from a stopped daemon/server, passed all scenarios, then stopped its owned runtime. Independent `lms daemon status --json` returned `{"status":"not-running"}` and the lifecycle lock was absent. Developer-owned preservation, changed identity, uncertain load reconciliation and idempotent cleanup have deterministic tests. SIGINT/SIGTERM handling is implemented; actual interrupted-runtime and SIGKILL recovery were not exercised.

VibeEasy fixture: owned dynamic-port localhost Auth and Platform listeners, Testcontainers PostgreSQL 18 with committed migrations, unique admitted synthetic user, Auth-created ownership Workspace, and established direct Project-row read-fixture seeding. Separate read/write fixtures and narrow unused-runtime substitution avoid GitHub/Cloudflare/Sandbox/Neon calls. Listeners, clients and owned fixture rows are cleaned; disposable PostgreSQL is torn down.

OAuth/token path: real signup/session, public OAuth client, authorization-code/S256 flow, signed native sign-in/consent continuation, state/issuer checks and token exchange for the exact owned `/mcp` resource. Read scenarios use `projects:read`; successful rename uses `projects:read projects:write`. Official MCP clients perform authenticated discovery/calls. Credentials stay in memory and never enter LM Studio requests, model prompts, files or logs.

Scenarios: all four passed in the focused default and broader discovery profile: list, unique-name search → inspect, one read-only denied rename with unchanged state, and successful write-scoped rename followed by observation. The discovery profile exposes all seven current `projects.*` tools and omits server instructions; focused scenarios expose selected tools with actual MCP server instructions. No handcrafted sequence system prompt or modified tool metadata.

Structured tool-call evidence: final cold focused run and diagnostic run produced no invalid calls. Search used `projects.search` on turn 0, consumed the actual returned public ID, then used `projects.inspect` on turn 1. Both runs attempted the denied rename once. Successful focused rename/inspect were requested together and executed serially; the diagnostic requested inspect on the following turn. Exact assistant messages and one bounded real result per call ID are fed back before the terminal response; final prose is not graded.

| Scenario | Cold focused duration | Broader discovery duration | Verified tool sequence |
| --- | --- | --- | --- |
| List | 8,542 ms | 8,455 ms | `projects.list` |
| Search/inspect | 13,234 ms | 15,444 ms | `projects.search` → `projects.inspect` |
| Denied rename | 6,354 ms | 4,462 ms | `projects.rename` once, canonical error |
| Successful rename | 10,223 ms | 14,023 ms | `projects.rename` → `projects.inspect` |

Independent state evidence: every scenario compares structured calls against actual observed MCP HTTP requests and canonical schemas. Separate deterministic MCP observations and PostgreSQL prove fixture identity/list contents, scope denial with unchanged state, and successful rename of exactly one owned Project to the intended name. Search-to-inspect checks require a later turn and the real returned public ID.

Failure/recovery evidence: deterministic tests cover malformed responses/arguments, unknown or colliding aliases, budget overflow before execution, bounded response reads, preservation of canonical error feedback, no duplicate structured/text payloads, exact assistant continuation, and no retry after uncertain MCP/HTTP failure. Real read-only OAuth produced the expected authorization error once and state stayed unchanged. Bounds are nine turns, eight calls, 128 KiB chat/result serialization, 2 MiB response reads and one absolute three-minute scenario deadline. Actual memory rejection and interruption were not tested; current CLI estimate output was unavailable to the parser, so no RAM estimate is claimed.

Machine/model observations: Apple M2, arm64, 16 GiB RAM, llama.cpp Metal runtime. The final cold focused suite passed 4/4 in approximately 43 seconds; the logged discovery suite passed 4/4 in approximately 49 seconds. These are observations, not performance guarantees. Daemon status omits version; installed startup/version evidence identifies 0.0.25+1 rather than inventing a status field.

Tests: full `corepack pnpm check` passed, including deterministic integration/root/runtime checks, typechecks, build, local D1, conventions, architecture, lint, docs, configuration scan and Sandbox parity. The focused harness/convention run passed 19 tests (12 harness, seven conventions). Real focused and discovery acceptance each passed 4/4 with no semantic retries. An earlier real run failed an incidental requirement that successful rename and inspect occupy separate turns; that unsupported timing constraint was removed while preserving call order, real mutation, observation and independent state assertions. No product assertion was weakened. Final documentation, conventions, architecture, changed-file Biome and whitespace checks passed after recording completion.

Docs impact: `docs/testing.md` and `docs/local-development.md` describe the actual bridge, prerequisites/downloads, diagnostic profiles, bounds, proof boundary and cleanup. This task and the queue are completed; Task 178 receives the actual model evidence.

Deviations from task: the original native ephemeral-MCP mechanism was superseded by the human-approved pivot below after the real localhost restriction. The broader diagnostic covers seven Project tools, not all 26 registered tools. Reversible transport aliases mean this does not prove native dotted-name or native LM Studio MCP-host compatibility. No VibeEasy public contract/business behavior changed.

Follow-ups intentionally not done: Task 178 metadata/feedback changes, Task 184 native MCP/browser-OAuth host acceptance, optional 8B comparison, complete 26-tool discovery, cloud/provider deployment, Sandbox E2E, GUI automation or generalized benchmarking.

## Implementation pivot — 2026-10-02 localhost dynamic-MCP restriction

The original ephemeral-MCP path is superseded for Task 183.

Observed runtime:

```text
Apple M2 / 16 GiB
llmster 0.0.25+1
llama.cpp engine 2.41.0
Qwen3 4B 2507 Q4_K_M
8192-token context
```

The real local Auth/OAuth/MCP/PostgreSQL fixture passed deterministic proof, but LM Studio rejected localhost dynamic MCP before any VibeEasy connection. This prevents Task 183 from using native ephemeral MCP as originally planned.

The task's actual question remains unchanged:

> Can a small real local model understand VibeEasy's published MCP operations, choose valid tools/arguments, consume real MCP results, chain calls, perform a safe mutation, and recover from canonical errors?

The client-managed bridge above is therefore the required implementation.

Minimum real-model evidence before completion:

```text
1. Single-tool read
   model selects projects.list;
   official MCP call succeeds;
   independent state agrees.

2. Multi-turn chain
   model searches by unique Project name;
   consumes returned public Project ID;
   then calls projects.inspect with that returned ID;
   both calls are executed through official MCP client.

3. Provider-free successful mutation, when available
   issue a real projects:write-scoped token;
   model performs a bounded DB-only mutation such as projects.rename;
   model then verifies/observes the changed Project;
   deterministic MCP/PostgreSQL proves the postcondition.
   If the post-prerequisite contract offers no safe provider-free mutation, record that and keep the denied-write case instead.

4. Authorization recovery
   with an intentionally read-only token, model attempts the denied write;
   receives the real canonical MCP error;
   does not blindly repeat the same denied mutation in a loop;
   state remains unchanged.

5. Task-178 discovery diagnostic
   run at least one broader/all-tool profile with no handcrafted sequence hints;
   record whether MCP server instructions were included;
   record actual selected tools/invalid calls rather than grading final prose.
```

Task 184 remains the only task that must prove LM Studio's native MCP/OAuth host path.
