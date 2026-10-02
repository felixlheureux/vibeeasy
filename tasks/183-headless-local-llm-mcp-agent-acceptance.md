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

Task 184 separately owns LM Studio's own browser-OAuth host compatibility. This task injects a real Auth-issued test access token into an ephemeral MCP integration so browser consent does not make every local regression slow or interactive.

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
- native REST v1 is the recommended API;
- POST /api/v1/chat supports MCP integrations;
- ephemeral_mcp accepts server_url, allowed_tools and custom headers;
- non-streaming output exposes structured tool-call records;
- per-request MCP usage requires "Allow per-request MCPs";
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

## MCP integration shape

Use LM Studio's per-request ephemeral MCP integration.

Conceptual request:

```json
{
  "model": "<local model>",
  "input": "<synthetic scenario prompt>",
  "temperature": 0,
  "store": false,
  "integrations": [
    {
      "type": "ephemeral_mcp",
      "server_label": "vibeeasy-test",
      "server_url": "http://127.0.0.1:<owned-port>/mcp",
      "allowed_tools": ["..."],
      "headers": {
        "Authorization": "Bearer <real local Auth-issued token>"
      }
    }
  ]
}
```

Never write the access token to `mcp.json`, disk artifacts, snapshots, console output or test names.

The harness must detect/preflight LM Studio's "Allow per-request MCPs" setting. If current LM Studio provides no supported API to enable it, fail with a precise setup instruction rather than editing undocumented app state.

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
→ LM Studio ephemeral MCP
→ local model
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

# LM Studio response contract

Inspect the actual current `/api/v1/chat` response and define a small local parser for only the fields this test needs.

Recognize at minimum:

```text
message/reasoning records as informational;
successful MCP tool calls;
invalid tool calls when LM Studio exposes them;
tool name;
arguments;
tool output;
provider/server label;
basic inference stats when present.
```

Do not snapshot the entire LM Studio response.

Do not parse model prose to recover tool arguments when structured tool records exist.

Unknown/malformed response shape must fail loudly with the safe response type names/keys, not dump authorization headers or full hidden reasoning.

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

that does not set `allowed_tools` and lets the model see the complete current VibeEasy surface.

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

per-request MCP disabled
→ fail with exact LM Studio setting to enable.

LM Studio API token required
→ consume LM_API_TOKEN if provided; never print it.

local Auth/Platform listener failure
→ fail fixture setup before inference.

MCP token/auth failure
→ fail as product fixture error, not "model failed."

invalid_tool_call
→ fail scenario with safe tool/schema detail.

model calls disallowed tool
→ fail; allowed_tools is part of scenario isolation.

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
Allow per-request MCPs setting
model download examples
test command
stronger 8B override
process/model ownership cleanup
common preflight failures
```

Do not add LM Studio as a required prerequisite for ordinary VibeEasy development.

---

# Acceptance criteria

- [ ] one explicit `test:llm:mcp:local` command exists and is excluded from ordinary `pnpm check`;
- [ ] suite uses LM Studio native v1 REST API rather than GUI automation;
- [ ] suite uses per-request ephemeral MCP, not persistent global `mcp.json`;
- [ ] MCP credential is issued by real local VibeEasy Auth/OAuth and remains memory-only;
- [ ] Auth/Platform are reachable through real localhost HTTP listeners;
- [ ] PostgreSQL is isolated and disposable;
- [ ] no real GitHub/Cloudflare/Neon/Sandbox call is required for baseline scenarios;
- [ ] harness safely reuses or owns/cleans llmster/server/model state without stopping developer-owned resources;
- [ ] absent model causes a clear preflight failure rather than automatic download;
- [ ] focused tool sets use LM Studio `allowed_tools`;
- [ ] tests assert structured tool calls and independently verify VibeEasy state;
- [ ] model final prose is never the sole correctness assertion;
- [ ] list, search→inspect and authorization/recovery scenarios pass with the documented lightweight baseline;
- [ ] invalid/malformed tool calls fail visibly;
- [ ] no hidden semantic retry masks a weak tool interface;
- [ ] no credentials/tokens are logged;
- [ ] current tool-usability defects discovered by the model are reported for Task 178 rather than fixed opportunistically;
- [ ] docs and normal deterministic repository checks remain green.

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
