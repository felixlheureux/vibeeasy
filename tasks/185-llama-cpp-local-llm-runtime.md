# Task 185 — Replace LM Studio with llama.cpp in Local-LLM MCP Acceptance

**Priority:** P1 cleanup — after completed Task 183. May execute independently of Task 184.

## Task-size gate — must pass before implementation

One outcome: preserve Task-183's proven local-Qwen MCP agent scenarios while replacing the heavy LM Studio/llmster runtime dependency with a minimal owned `llama-server` process.

```text
- one inference-runtime adapter migration;
- existing agent loop/MCP/Auth/PostgreSQL fixtures remain authoritative;
- same Qwen3 4B baseline when current llama.cpp supports it correctly;
- no MCP/public-contract changes;
- no model benchmark framework;
- no desktop app requirement.
```

Task 183 remains completed historical evidence and must not be rewritten. Task 185 changes the **current active implementation/docs**, not the historical task record.

---

# Goal

`pnpm test:llm:mcp:local` runs the existing real-model MCP scenarios using only a lightweight `llama.cpp` command-line/server installation plus an explicitly supplied GGUF model, with no LM Studio, llmster, daemon, application bundle, private app settings or LM Studio API token.

---

# Why now

Task 183 proved the model-usability architecture successfully:

```text
real Qwen model
→ OpenAI-compatible structured function calling
→ bounded VibeEasy agent loop
→ official MCP discovery/callTool
→ real local Auth/OAuth/MCP
→ isolated PostgreSQL
→ independent state assertions
```

After the Task-183 pivot, LM Studio contributes only:

```text
model process lifecycle
/v1/chat/completions
structured function calls
```

Those are directly provided by `llama-server`.

Keeping a large desktop application and llmster daemon solely for that narrow role adds unnecessary installation size, lifecycle complexity and app-specific configuration.

The long-term design should therefore be:

```text
Qwen3 4B GGUF
      ↓
llama-server (local loopback, owned child)
      ↓
existing VibeEasy agent loop
      ↓
official @modelcontextprotocol/client
      ↓
real VibeEasy MCP/Auth/PostgreSQL fixture
```

Task 184 separately uses MCP Inspector for OAuth-host interoperability. No LM Studio role remains after Task 185.

## Current branch ownership split after the Task-184 merge conflict

The branch previously merged a stale LM Studio OAuth-host implementation from commit `48af248...`.

**Task 184 owns removing all LM Studio code/docs that were introduced only for OAuth-host acceptance.**

Task 185 starts only after that distinction is clean.

After Task 184, the LM Studio references that are still expected to exist are only the **completed Task-183 local-inference implementation**:

```text
tests/llm-mcp/lm-studio.ts
scripts/llm-mcp-test.ts
tests/llm-mcp/agent.ts inference request dependency
tests/llm-mcp/config.ts LM Studio model/server settings
Task-183 lifecycle tests in tests/llm-mcp-harness.test.ts
package.json test:llm:mcp:local
docs/testing.md local-LLM section
docs/local-development.md local-LLM section
historical tasks/183-headless-local-llm-mcp-agent-acceptance.md
```

Task 185 then replaces/removes those **active Task-183 runtime dependencies** with llama.cpp.

Do not re-delete or rewrite Inspector Task-184 code, OAuth-host docs, or `test:mcp:oauth-host` while performing this migration.

At completion the ownership should be unambiguous:

```text
OAuth host acceptance
→ MCP Inspector only

Local LLM inference
→ llama.cpp only

Historical evidence
→ Task 183 may still mention LM Studio
```

---

# Required context

Read current:

```text
tasks/183-headless-local-llm-mcp-agent-acceptance.md   # historical completion/evidence only
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md

tests/llm-mcp/agent.ts
tests/llm-mcp/assertions.ts
tests/llm-mcp/config.ts
tests/llm-mcp/fixture.ts
tests/llm-mcp/lm-studio.ts
tests/llm-mcp/projects.llm.test.ts
tests/llm-mcp-harness.test.ts
scripts/llm-mcp-test.ts
vitest.llm-mcp.config.ts
tsconfig.llm-mcp.json
package.json
```

Preserve the existing scenario semantics and proof boundaries unless current source demonstrates a correction is required.

---

# External research gate

Re-check current official `llama.cpp` documentation before implementation.

Authoritative sources:

```text
Install:
https://github.com/ggml-org/llama.cpp/blob/master/docs/install.md

llama-server:
https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md

Function calling:
https://github.com/ggml-org/llama.cpp/blob/master/docs/function-calling.md
```

Current documented facts relevant to this task:

```text
- macOS/Apple Silicon prebuilt install is supported through Homebrew:
  brew install llama.cpp
- llama-server is a lightweight C/C++ HTTP server;
- default bind is loopback unless overridden;
- /health and /v1/health report loading vs ready state;
- OpenAI-compatible /v1/chat/completions is supported;
- function calling/tool use is supported through llama-server;
- --jinja enables chat-template/function-call handling;
- generic function calling exists when a native format handler is unavailable;
- current server supports Metal/Apple Silicon inference.
```

Important current caveat:

```text
llama.cpp's tool-call parsing and strict OpenAI wire shape have had model/version-specific regressions.
```

Therefore record:

```text
llama.cpp version/commit:
install source:
server command:
model GGUF identity + hash:
chat template/handler reported by server:
observed tool_calls wire shape:
whether Qwen3 4B 2507 works without template override:
any compatibility normalization required:
```

Do not silently work around a current llama.cpp parser defect with prose extraction.

---

# Locked decisions / invariants

## No LM Studio dependency after completion

Delete active runtime dependencies/references to:

```text
LM Studio
llmster
lms
LM_API_TOKEN
LmStudioLifecycle
LM Studio daemon/server/model ownership
LM Studio per-request MCP setting guidance
```

from code and active docs.

Historical Task-183 markdown may retain its completion evidence and must not be rewritten.

## Keep the existing model/agent proof as stable as practical

First choice is the same proven Task-183 baseline:

```text
Qwen3 4B Instruct 2507
Q4_K_M GGUF
8192 context
temperature 0
bounded output/tool turns
```

The point is runtime migration, not changing both runtime and model.

If current stable llama.cpp cannot correctly return structured tool calls for that exact GGUF after testing its embedded/tool-use template and current recommended flags:

```text
- document the precise current blocker;
- inspect current official llama.cpp function-calling recommendations;
- do not silently swap models merely to make the suite green;
- if a model change is required, either obtain explicit human direction or split it into a small follow-up with measured evidence.
```

A current llama.cpp-specific transport parser normalization is allowed only when the server returns structured function-call data but differs narrowly from strict OpenAI field encoding. It must be isolated in the llama.cpp adapter and covered by deterministic tests. Raw prose/tool-tag parsing is not allowed.

## Model download remains explicit

The harness must **never automatically download multi-GB model weights**.

Require an explicit local model path, for example:

```text
VIBEEASY_LLM_MODEL_PATH=/path/to/qwen3-4b-2507-q4_k_m.gguf
```

or an equivalent CLI `--model-path`.

The setup docs may give an explicit one-time download command, but running `test:llm:mcp:local` with a missing model must fail immediately with setup guidance.

Do not depend on `~/.lmstudio` as the durable model location.

If the already-downloaded Task-183 GGUF exists there during migration, the developer may point the harness at it temporarily or move/copy it manually; the harness must not mutate/delete LM Studio-owned files.

## Simple owned-process lifecycle

Unlike LM Studio, `llama-server` needs no daemon/model manager.

The harness owns one child process:

```text
choose loopback port
→ spawn llama-server
→ load exact GGUF
→ poll /health until 200 ready
→ run Vitest scenarios
→ SIGTERM owned child
→ escalate only if bounded shutdown fails
```

No global lifecycle lock is needed solely for llama.cpp unless current implementation proves another shared resource requires one.

Never kill a developer-owned `llama-server` process by name or port scan.

## Localhost only

Start with:

```text
--host 127.0.0.1
```

Use no LAN bind and no CORS relaxation.

The harness communicates server-to-server from Node, so browser CORS is irrelevant.

## Keep MCP/Auth fixture unchanged

Do not change:

```text
real local Auth-issued OAuth flow
official MCP client discovery
official MCP client callTool execution
isolated Testcontainers PostgreSQL
read/write scope scenarios
independent durable state checks
bounded agent loop
tool definitions derived from real MCP discovery
```

The only intended behavioral seam change is the inference server adapter/lifecycle.

---

# Scope

## Expected delete

```text
tests/llm-mcp/lm-studio.ts
```

and any LM-Studio-only deterministic lifecycle fixtures/helpers that become dead.

## Expected add

```text
tests/llm-mcp/llama-cpp.ts
```

or an equivalent narrowly named runtime adapter owning:

```text
llama-server version preflight
owned child lifecycle
health readiness
bounded OpenAI-compatible request
safe response-body parsing
shutdown/reconciliation
```

## Expected change

```text
tests/llm-mcp/agent.ts
tests/llm-mcp/config.ts
tests/llm-mcp-harness.test.ts
scripts/llm-mcp-test.ts
package.json
docs/testing.md
docs/local-development.md
tasks/README.md
```

## May change if required

```text
tests/llm-mcp/assertions.ts
  only for a narrowly observed llama.cpp response-shape normalization.

.gitignore
  only if the documented setup uses a repository-local ignored model path; prefer user cache/path instead.
```

## Do not change

```text
apps/auth/**
apps/platform MCP implementation
@vibeeasy/contracts public schemas
Project business rules
Task-183 historical task/completion report
cloud/provider tests
control-panel UI
ordinary pnpm check inclusion rules
```

---

# Implementation playbook

## Milestone 1 — llama.cpp runtime adapter

### 1. Preflight

Require:

```text
llama-server on PATH
configured model path exists and is a regular readable file
model path is not under the repository unless explicitly gitignored
```

On macOS, docs should prefer the official supported package-manager path:

```bash
brew install llama.cpp
```

Record `llama-server --version`.

Do not install Homebrew or llama.cpp automatically.

### 2. Start owned server

Use the current documented flags after exact-version research.

Conceptual minimum:

```bash
llama-server   --model "$VIBEEASY_LLM_MODEL_PATH"   --host 127.0.0.1   --port "$PORT"   --ctx-size 8192   --jinja   --n-gpu-layers 99
```

Do not cargo-cult flags if the pinned/current release changed semantics. Record the actual command minus private local file paths when useful.

Prefer a dynamically selected free loopback port over a fixed global port when the current server supports it reliably through explicit port assignment.

Capture stdout/stderr with producing-side bounds. Default test output should not dump full model prompts/responses.

### 3. Readiness

Poll:

```text
GET /health
```

until:

```json
{"status":"ok"}
```

within a bounded model-load deadline.

HTTP 503 "Loading model" is retryable during startup.

Any process exit, incompatible model/template error or deadline produces a clear failure with safe recent server diagnostics.

No arbitrary fixed sleep.

### 4. Shutdown

On completion/interruption:

```text
SIGTERM exact owned child
→ wait bounded period
→ SIGKILL exact owned child only if it did not exit
```

Do not scan/kill processes by executable name.

**Gate:** deterministic lifecycle tests prove start/readiness/failure/shutdown ownership without model inference.

---

## Milestone 2 — migrate the inference adapter without changing agent semantics

Replace LM Studio-specific `lmRequest` with a runtime-neutral/local-inference request function backed by:

```text
POST http://127.0.0.1:<port>/v1/chat/completions
```

Preserve the existing request intent:

```text
model/messages/tools
temperature = 0
bounded max tokens
stream = false
bounded AbortSignal
no semantic retry
```

Remove `store:false` if llama.cpp does not define/need it; do not send provider-specific fields merely because LM Studio accepted them.

Keep `agent.ts` as inference-runtime-neutral as practical. It should depend on a tiny request function contract, not llama.cpp process APIs.

### Tool-call parsing

Use structured `message.tool_calls` only.

Never parse:

```text
<tool_call>...</tool_call>
raw assistant prose
reasoning text
server logs
```

to manufacture a missing structured call.

If current llama.cpp returns `function.arguments` as an object rather than a JSON string despite its compatibility contract, the adapter may normalize that **specific structured field** to the existing internal shape, provided:

```text
- exact current version/behavior is recorded;
- deterministic tests cover string and observed object form;
- arbitrary/non-object values fail closed;
- downstream canonical argument validation is unchanged.
```

Do not weaken `validateArguments`.

### Model/template proof

Before full scenarios, run one tiny synthetic tool-call probe through the actual loaded model.

Prove:

```text
tools are accepted;
structured tool_calls is produced;
function name survives;
arguments are structurally recoverable;
second-turn tool result can be supplied.
```

This is inference-runtime preflight, not VibeEasy product proof.

**Gate:** existing agent-loop unit tests pass against the new adapter contract.

---

## Milestone 3 — rerun full Task-183 real-model acceptance and remove LM Studio residue

Run the same four focused scenarios already proven by Task 183:

```text
projects.list
search → inspect
scope-denied rename without blind repeat
successful write-scoped rename → inspect
```

Then run the existing Project-tool discovery profile.

Acceptance is based on the same invariants:

```text
- real discovered schemas/descriptions;
- structured model tool calls;
- official MCP callTool;
- real Auth-issued scopes;
- independent MCP/PostgreSQL state;
- no model-prose correctness assertion.
```

Do not lower scenario requirements to accommodate the runtime migration.

### Remove active LM Studio residue

After real-model acceptance passes, search active code/docs for:

```text
LM Studio
llmster
LM_API_TOKEN
LmStudioLifecycle
lms daemon
lms server
lms load
~/.lmstudio
```

Expected remaining matches:

```text
historical Task-183 completion/evidence only
possibly git history, never active developer guidance/code
```

Update active docs to describe llama.cpp as the optional local inference prerequisite.

---

# Configuration / CLI contract

Preserve:

```bash
corepack pnpm test:llm:mcp:local
```

Prefer:

```bash
VIBEEASY_LLM_MODEL_PATH=/absolute/model.gguf   corepack pnpm test:llm:mcp:local
```

Optional CLI override:

```bash
corepack pnpm test:llm:mcp:local -- --model-path /absolute/model.gguf
```

Keep existing profile selection:

```text
focused
no-instructions
discovery
```

Remove:

```text
--model <LM Studio model key>
LM_API_TOKEN
VIBEEASY_LLM_MODEL_INSTANCE
LM Studio server port discovery
```

The spawned server's chosen port may still be passed internally to Vitest through an explicit test-only env value.

Do not add llama.cpp values to product `@vibeeasy/config`.

---

# Failure / recovery cases

```text
llama-server missing
→ fail with brew/install documentation; never auto-install.

model path missing/unreadable
→ fail before process spawn; never auto-download.

model load OOM/failure
→ bounded startup failure with safe recent stderr; no fallback model.

health remains 503
→ wait until startup deadline then terminate owned child.

server exits during inference
→ fail current scenario; no blind restart/replay of mutations.

tool_calls absent for required-tool scenario
→ model/runtime acceptance failure; no prose parser fallback.

malformed structured arguments
→ fail before MCP call.

current llama.cpp response-shape deviation
→ only narrow adapter normalization allowed as described above.

SIGINT/SIGTERM
→ cancel Vitest/inference, then terminate exact owned child.

SIGKILL/crash
→ OS cleans child when parent group semantics permit; next run must not assume prior process state.
```

Do not build a daemon/reconciliation framework for one owned child process.

---

# Privacy / diagnostics

Safe default output:

```text
llama.cpp version
model filename/basename and optional hash
context
architecture/CPU/RAM
server startup duration
scenario duration
tool names
turn counts
token usage if returned
pass/fail
```

Do not log:

```text
OAuth tokens/cookies
DATABASE_URL
full absolute home-directory path when unnecessary
human credentials
hidden reasoning
full prompts/tool results by default
```

Keep existing synthetic fixture privacy rules.

---

# Verification ladder

Deterministic:

```bash
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
```

Explicit real-model acceptance:

```bash
VIBEEASY_LLM_MODEL_PATH=/path/to/qwen3-4b-2507-q4_k_m.gguf   corepack pnpm test:llm:mcp:local

VIBEEASY_LLM_MODEL_PATH=/path/to/qwen3-4b-2507-q4_k_m.gguf   corepack pnpm test:llm:mcp:local -- --profile discovery
```

Record Apple Silicon machine/runtime/model observations without turning timing into an SLA.

Ordinary `pnpm check` must remain green when llama.cpp and model weights are absent.

---

# Documentation impact

`docs/testing.md` should end with one clear current architecture:

```text
Local LLM MCP acceptance
→ llama.cpp/llama-server local inference
→ VibeEasy bounded agent loop
→ official MCP client
→ real local Auth/MCP/PostgreSQL
→ opt-in, not pnpm check
```

`docs/local-development.md`:

```text
optional: brew install llama.cpp
explicit GGUF download/model-path setup
no LM Studio installation
no daemon/global application settings
test:llm:mcp:local command
startup/health/cleanup behavior
```

Do not recommend the 4 MB llama macOS app for this automated harness; the CLI/server is simpler and has no UI lifecycle. Developers may use that app independently if they want a GUI.

---

# Acceptance criteria

- [x] active local-LLM harness has no LM Studio/llmster dependency;
- [x] `tests/llm-mcp/lm-studio.ts` and LM-Studio-only lifecycle tests are removed;
- [x] a narrow llama.cpp runtime adapter owns one `llama-server` child;
- [x] macOS setup uses current official `brew install llama.cpp` guidance without automatic installation;
- [x] model weights remain an explicit/manual prerequisite and are never auto-downloaded by the test;
- [x] model path is supplied explicitly and does not depend on `~/.lmstudio`;
- [x] server binds only to `127.0.0.1`;
- [x] startup polls documented `/health`, not fixed sleeps;
- [x] current llama.cpp version and tool-call/template behavior are recorded;
- [x] Qwen3 4B 2507 Q4_K_M remains the baseline unless a separately documented/current runtime incompatibility blocks it;
- [x] function definitions still come directly from real MCP discovery;
- [x] structured function calls only are accepted; no raw tool-tag/prose recovery is added;
- [x] any narrow llama.cpp structured response normalization is isolated, tested and documented;
- [x] all four focused Task-183 scenarios pass unchanged in meaning;
- [x] Project-tool discovery profile passes;
- [x] official MCP client/Auth/PostgreSQL/state-verification behavior remains unchanged;
- [x] interrupted/failed runs terminate only the exact owned llama-server child;
- [x] active docs/package scripts contain no LM Studio prerequisite/token/settings;
- [x] ordinary deterministic repository checks pass with llama.cpp absent;
- [x] real-model acceptance passes on the target M2/16 GiB class machine.

---

# Stop condition

Stop when the existing local-LLM acceptance command uses lightweight `llama-server` + explicit Qwen GGUF and all Task-183 behavioral evidence remains green without LM Studio.

Do not continue into:

```text
model benchmarking
different default model selection without need
MCP Inspector OAuth acceptance
hosted LLM tests
production inference
GUI/local chat application work
general inference-provider abstraction
```

---

# Completion report

Report exactly:

```text
Implemented:
llama.cpp research/version:
Install footprint/setup:
Model path/GGUF identity:
Server command/template:
Lifecycle/readiness:
Inference wire compatibility:
Agent-loop preservation:
Focused scenario evidence:
Discovery-profile evidence:
LM Studio code/docs removed:
Failure/recovery evidence:
Machine/runtime observations:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```


## Implementation evidence — 2026-10-02

Implemented: replaced the active inference adapter/launcher with one owned
`LlamaCppLifecycle` child, explicit `--model-path`/`VIBEEASY_LLM_MODEL_PATH`,
loopback health readiness and a synthetic two-turn structured function probe.
The existing official MCP/Auth/PostgreSQL agent loop and independent scenario
assertions remain authoritative. No public contracts or application code changed.

llama.cpp research/version: checked official
[installation](https://github.com/ggml-org/llama.cpp/blob/master/docs/install.md),
[current function calling](https://github.com/ggml-org/llama.cpp/blob/master/docs/function-calling.md),
[release history](https://github.com/ggml-org/llama.cpp/releases), and the
[server documentation at the installed commit](https://github.com/ggml-org/llama.cpp/blob/7fe450e19/tools/server/README.md).
Installed runtime is Homebrew **0.5.0, build 11146, commit 7fe450e19**, built with
AppleClang 21 for Darwin arm64. Pinned server HTTP/source inspection confirmed
health 503 while loading, CORS defaults, and the successful-listen message after
owned bind/load. Consequently readiness requires both that owned-child message
and documented `200 {"status":"ok"}`; a foreign listener cannot satisfy startup.
These source behaviors are pinned implementation evidence, not a promise across
future llama.cpp releases.

Install footprint/setup: the human installed Homebrew llama.cpp manually;
reported bottle size 4.6 MB, installed formula 16.2 MB, dependency ggml 4.9 MB.
Neither installation nor model downloading is performed by the harness.

Model path/GGUF identity: explicitly supplied the previously downloaded
`Qwen3-4B-Instruct-2507-Q4_K_M.gguf` without moving/mutating it. SHA-256:
`8cdb57cbb880d313736a9bc4e3d3d2485f145b5e19cf33783746e753e82641fc`.
Its existing legacy installation location was used temporarily for proof;
current setup accepts any explicit readable file and has no dependency on that
location. Repository-local requested paths and real targets must be gitignored.

Server command/template:

```text
llama-server --model <explicit GGUF> --host 127.0.0.1 --port <chosen free port>
  --alias vibeeasy-local-qwen --ctx-size 8192 --parallel 1 --jinja
  --n-gpu-layers 99 --offline --cors-origins '' --no-webui --log-colors off
```

The embedded GGUF template works without overrides. The bounded startup log did
not report a named chat handler (`not reported`); no handler name is inferred.
Actual tool-call probe and product calls prove supported behavior for this model
and runtime rather than relying on that label.

Lifecycle/readiness: one child handle per lifecycle; repeated/concurrent starts
fail before acquisition, no global daemon/lock/reuse. Startup deadline 120 seconds,
health-request ceiling 2 seconds, observation interval 100 ms; SIGTERM shutdown
budget 5 seconds, followed by bounded SIGKILL/exit verification only for that child.
A 16 KiB recent log tail is retained during draining; failure output uses categorical
allowlisted diagnostics and suppresses arbitrary server values. All budgets remain
local test-tooling policy in `tests/llm-mcp/config.ts`, not product configuration.

Inference wire compatibility: actual `message.tool_calls` contains function name,
call ID and **JSON-string arguments**. Probe accepts the first call and a subsequent
tool-result message; no object-field normalization, prose extraction, template
fallback, model substitution or semantic retry was required. `store:false`, API
tokens and model-manager fields were removed. Canonical argument validation is
unchanged.

Agent-loop preservation: real MCP discovery, transport aliases, official
`callTool`, Auth-issued scopes, isolated real PostgreSQL, independent durable
state checks, byte/call/turn/deadline budgets and inspect-first uncertain MCP
outcomes are preserved. Only parser error wording became runtime-neutral.

Focused scenario evidence: all four scenarios passed twice, including the final
owned-listener/CORS/UI flags. Final durations: list 8.47 s; search/inspect 11.82 s;
denied rename 6.99 s; successful rename/inspect 12.37 s. Calls/turns respectively
1/2, 2/3, 1/2, 2/3. State assertions passed independently of final model prose.

Removed runtime code/docs: deleted `tests/llm-mcp/lm-studio.ts`, replaced its
lifecycle tests, removed API-token/model-instance parsing and global lifecycle
lock, and updated both active setup/testing documents. Package command already
pointed at the canonical launcher and needed no change. Historical Task 183 and
Inspector Task 184 code/docs remain untouched; the pre-existing queue suspension
edit is preserved.

Failure/recovery evidence: 14 deterministic harness tests pass without real
inference, covering missing model/CLI, regular-file/repository-ignore checks,
503-to-ready, malformed/missing structured calls, canonical argument rejection,
uncertain MCP call without replay, HTTP error without retry, streaming response
byte cancellation, foreign healthy listener rejection, startup timeout/exit/
interruption, idempotent cleanup and owned-child SIGKILL escalation. Actual model
runs returned successfully only after fixture teardown and owned child exit.
A real OOM or hard parent SIGKILL was not induced; hard-crash cleanup remains
explicitly unsupported rather than claimed as proven.

Machine/runtime observations: Apple M2, arm64, 16 GiB RAM, context 8192,
temperature zero, unchanged 2048 scenario-output budget. Final focused startup
1.04 s; discovery startup 1.45 s. These timings are observations, not an SLA.

Docs impact: updated `docs/testing.md` and `docs/local-development.md` to make
llama.cpp the sole current local inference prerequisite and describe explicit
model setup, readiness/ownership, bounds and cleanup. OAuth-host documentation
remains MCP Inspector only.

Deviations from task: server readiness additionally verifies the pinned owned
listen message to close the selected-port race. Current llama.cpp defaults CORS
to `*`, so an empty allowed-origin value and disabled unused web UI make the
requested server-to-server boundary explicit. No model/runtime workaround.

Follow-ups intentionally not done: upstream Inspector #2517 acceptance, hosted
agents, provider/cloud product acceptance, model benchmarks, other model choices,
GUI work, installation automation and production inference.


Discovery-profile evidence: all four scenarios passed twice against the seven
real discovered Project tools, including final flags/readiness. Final durations:
list 14.04 s; search/inspect 12.35 s; denied rename 6.78 s; successful
rename/inspect 13.67 s. The denied mutation occurred once and left PostgreSQL
unchanged; successful mutation was independently inspected. No corrective retry.

Tests: focused TypeScript check and 14 deterministic harness tests passed;
`test:conventions`, `check:architecture`, `docs:check`, `git diff --check` and
full default-parallel `corepack pnpm check` passed. The full gate passed twice,
with the final run covering all implementation/test changes. Missing-binary
preflight is tested with PATH excluding llama-server; deterministic lifecycle
fixtures inject only the narrow owned-child/version/fetch capabilities and never
require actual llama.cpp or weights. The real local Auth/OAuth/MCP/PostgreSQL
fixture integration test remains in ordinary checks. Final docs/queue changes
were separately rechecked with docs validation and diff whitespace checks.

Provider/cloud/AX evidence: opt-in real Qwen inference and actual local
Auth/MCP/PostgreSQL acceptance passed (four focused + four discovery scenarios).
No cloud deployment, hosted client or external provider acceptance was executed;
those paths are outside this task and are not reported as passes.
