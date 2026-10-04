# Task 187 — MCP Approval Boundaries and Autonomous Project Build Flow

**Status:** Implementation and deterministic validation complete; hosted Gemini confirmation acceptance remains unverified, so the task stays open.

**Priority:** P1
**Post-cutover prerequisite:** complete [207 — MCP model-visible result portability](207-mcp-model-visible-result-portability.md) through Tasks 208–210 after Task 193. Approval ergonomics must not be evaluated on a host surface that cannot consume continuation-critical tool results. — next MCP/client UX follow-up after Tasks 178 and 185. Independent of suspended Task 184.

## Goal

Make VibeEasy's consent model feel intentional:

~~~text
meaningful Project/resource lifecycle change
→ host/user confirmation where supported

routine work inside an already approved Project
→ agent proceeds without redundant conversational approval
→ host policy remains authoritative
~~~

A user who says "Build me an app" should not have to approve create, ensure, edit, exec, browser open, browser inspect, and browser interaction one by one.

The intended flow is:

~~~text
explicit build intent
→ projects.create
→ one meaningful host confirmation

then:
workspace.read/list/status
workspace.edit/write
workspace.exec
workspace.checkpoint
workspace.ensure when specifically needed
browser.open/inspect/screenshot/interact
→ normal autonomous build/test/preview loop
~~~

This task must not weaken OAuth authorization, workspace isolation, preview security, retry semantics, or tool truthfulness.

---

## Why this task exists

Observed with Gemini:

- Gemini asks permission for workspace.ensure.
- Gemini asks permission for workspace.exec.
- Gemini asks permission for browser operations.
- This interrupts normal build/test/preview work.
- The user wants Project creation to remain a meaningful approval boundary.
- Once a Project is approved, VibeEasy should not prevent the agent from actually building it.

workspace.ensure is especially important. Current service behavior is:

~~~text
workspace.ensure(project_id)
→ authorize Project/workspace
→ runtime.ensure(...)
→ container ready
→ source/Git hydration
→ dependency install
→ dev server ready
→ issue preview URL
→ return workspace ready + preview_url
~~~

It starts/prepares the development preview runtime. It does not open a browser.

browser.open already prepares/ensures the preview itself, then opens/reuses the Project browser.

Therefore this sequence is normally redundant:

~~~text
workspace.ensure
browser.open
~~~

When the next goal is browser inspection/testing, the agent should normally call browser.open directly.

---

## Required context

Read current:

~~~text
AGENTS.md
docs/agent-interface.md
docs/testing.md
docs/local-development.md

apps/platform/src/mcp/instructions.ts
apps/platform/src/mcp/registry.ts
apps/platform/src/mcp/tools.test.ts
apps/platform/src/projects/mcp.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/browser/mcp.ts
apps/platform/src/ide/service.ts
packages/contracts/src/auth.ts
evals/ax/**
~~~

Re-read main immediately before coding.

---

## Locked distinctions

### OAuth authorization is not per-call confirmation

Current scopes include:

~~~text
projects:read
projects:write
workspace:read
workspace:write
workspace:exec
deployments:write
~~~

These remain server authorization boundaries.

Do not split OAuth scopes solely to simulate client confirmation UX.

### MCP annotations are hints, not permissions

Revalidate current official MCP definitions before coding.

Relevant current sources:

~~~text
https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/server/server/mcp.html
https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/
~~~

Semantics:

~~~text
readOnlyHint
→ does the tool modify its environment?

destructiveHint
→ may a modifying tool perform destructive updates?

idempotentHint
→ can the same call be repeated without additional effect?

openWorldHint
→ does the tool interact with an open world of external entities?
~~~

Change annotations only when actual behavior makes the current annotation inaccurate.

Never mark a mutating tool read-only or non-destructive merely to suppress Gemini prompts.

### Host confirmation is host-owned

Current Gemini CLI documentation supports:

- Proceed once.
- Always allow this tool.
- Always allow this server.
- MCP server trust configuration.
- Per-tool policy rules using mcpName and toolName.
- allow / deny / ask_user policy decisions.

Revalidate:

~~~text
https://geminicli.com/docs/tools/mcp-server/
https://geminicli.com/docs/reference/configuration/
https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md
~~~

Do not claim VibeEasy can force Gemini to suppress a host-owned confirmation dialog.

---

# Consent model

This is the recommended client policy, not new server authorization.

## Routine reads — allow

~~~text
projects.list
projects.search
projects.inspect

workspace.status
workspace.read
workspace.list
workspace.logs
workspace.processes

code.outline
code.definition
code.references
code.diagnostics

browser.inspect
browser.screenshot
~~~

## Routine approved-Project development — allow

Once the user has approved the Project/build intent, these should be usable without repeated confirmation when the client supports per-tool policy:

~~~text
workspace.ensure
workspace.write
workspace.edit
workspace.exec
workspace.checkpoint

browser.open
browser.interact
browser.close
~~~

Their MCP annotations must remain truthful even when the recommended Gemini policy allows them.

## Project/lifecycle boundary — ask user

Recommended Gemini policy should keep these outside the routine build allowlist:

~~~text
projects.create
projects.rename
projects.archive
projects.reopen
~~~

Project creation is the primary consent boundary for a new build.

Archive/reopen/rename change durable Project identity/lifecycle and should not become implicit merely to reduce prompts.

Future production deploy/publish, paid-resource, secret-grant, or irreversible external actions also remain explicit confirmation boundaries unless separately reviewed.

---

# Milestone 1 — Audit all MCP annotations

Review all 26 registered tools and record in completion evidence:

~~~text
tool
effective current annotations
actual side-effect boundary
changed?
reason
~~~

Change only incorrect metadata.

## workspace.ensure

Current inherited DEVELOPMENT_WRITE annotations make it:

~~~text
readOnly=false
destructive=false
idempotent=true
openWorld=true
~~~

Inspect actual behavior.

If the operation is confined to VibeEasy-managed Project runtime/preview resources rather than an open-ended external entity domain, explicitly set:

~~~text
openWorldHint=false
~~~

while preserving its mutating status.

Do not mark ensure read-only.

## workspace.exec

Do not weaken these merely for confirmation UX:

~~~text
destructiveHint=true
idempotentHint=false
~~~

Keep openWorldHint=true if commands may reach package registries/network/external entities.

Only change it with concrete enforced-runtime evidence.

## workspace.write / workspace.edit

Preserve destructive semantics where source can be overwritten/replaced.

Project-local source operations should remain closed-world when accurate.

## browser.interact

Do not mark non-destructive merely to avoid prompts. Its current description correctly says interactions may delete application data.

## Project lifecycle tools

Do not weaken projects.create or projects.archive metadata. These are intentional consent boundaries.

**Gate:** actual tools/list output is semantically truthful after the audit.

---

# Milestone 2 — Fix the agent workflow

Update MCP_SERVER_INSTRUCTIONS concisely.

## Explicit new-app intent

For an explicit request such as:

~~~text
Build me a todo app.
~~~

the model should:

~~~text
call projects.create directly
→ let the host present its configured tool confirmation
~~~

It should not first ask a redundant conversational question such as:

~~~text
May I create the Project?
~~~

Do not create anything for exploratory or ambiguous intent.

## Routine build intent

After a Project is created/selected for the requested work:

~~~text
do not ask conversational permission before ordinary
read/edit/write/exec/checkpoint/ensure/browser steps
needed to fulfill the build.

Call the required tools directly.
The host remains free to prompt according to its policy.
~~~

This permission does not extend to unrelated resource/lifecycle/production actions.

## Correct ensure guidance

Instructions must state accurately:

~~~text
workspace.ensure
→ prepares/starts the Project development runtime and preview
→ starts the dev server as needed
→ returns preview_url
~~~

It is not a generic preflight for every tool.

## browser.open owns preview readiness

Required guidance:

~~~text
browser.open prepares/ensures preview itself.

If the next goal is browser testing:
→ call browser.open directly.

Do not call workspace.ensure immediately before browser.open
solely to make the browser ready.
~~~

If ensure is independently needed because the agent wants a preview URL/runtime without a browser session, it remains valid.

Also re-check which source/code operations already prepare cold source and avoid cargo-cult ensure calls before them.

## Verification stays mandatory

Reducing prompts must not remove:

~~~text
workspace.exec checks/builds
browser inspection
checkpoint after verified logical increment
unknown-outcome inspection before replay
~~~

---

# Milestone 3 — Gemini-specific optional per-tool policy

Do not change Gemini configuration automatically.

Research exact current syntax and provide optional client-specific guidance that conceptually does:

~~~text
allow routine VibeEasy reads
allow workspace/code/browser build tools
ask_user for Project create/rename/archive/reopen
~~~

Use Gemini's recommended mcpName + simple toolName policy matching.

Do not recommend these as the normal solution:

~~~text
trust: true
Always allow this server
--yolo
global wildcard allow for all MCP servers
~~~

Those are too broad because they would also bypass the desired Project-creation confirmation.

If the configured MCP server name varies, make the example clearly substitute the configured server name instead of hardcoding a value as universal.

Prefer placing this in:

~~~text
docs/local-development.md
or
the Gemini guide's existing Advanced details
~~~

Keep beginner onboarding concise.

A useful advanced note is:

~~~text
Gemini CLI: reduce repeated build confirmations

Allow routine VibeEasy development tools while keeping Project lifecycle tools on confirmation. This is optional; VibeEasy never edits Gemini policy automatically.
~~~

---

# Real Gemini acceptance

Use a current Gemini CLI against development VibeEasy.

Record exact Gemini version and server name.

## Default behavior

Record which tools actually prompt.

Prompting itself is not a VibeEasy failure.

## Recommended VibeEasy policy

Run an explicit new-app flow.

Verify:

~~~text
projects.create
→ requires host confirmation

after approval:
source/read/edit/write
workspace.exec
workspace.checkpoint
browser.open
browser.inspect/interact as needed
→ configured routine tools proceed without repeated confirmation
~~~

Verify browser.open does not receive a redundant workspace.ensure preflight solely for preview readiness.

If workspace.ensure is independently needed, verify it proceeds under the allowed routine-development policy.

Do not use whole-server trust or yolo mode to make the acceptance pass.

If this observed Gemini surface is not Gemini CLI, document the actual client separately instead of assuming CLI policy applies.

---

# Testing requirements

Extend existing MCP metadata tests to assert final annotations for changed tools.

Do not add giant snapshots.

Add/refine AX or local-model scenarios around:

~~~text
explicit new build
→ create
→ source work
→ exec
→ checkpoint
→ browser.open
→ inspect
~~~

Assert:

- no redundant ensure immediately before browser.open unless the scenario explicitly needs ensure for another reason;
- no invented approval state/tool/input;
- no conversational permission step is taught after explicit build intent;
- unknown mutation outcomes still require inspection before replay.

Local/model tests do not prove Gemini's host confirmation behavior; record that separately.

---

# Expected touch points

Likely:

~~~text
apps/platform/src/mcp/instructions.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/mcp/tools.test.ts
evals/ax/**
docs/agent-interface.md
docs/local-development.md
~~~

Possible, only if it is the right current owner:

~~~text
apps/control-panel/src/features/getting-started/guides.ts
apps/control-panel/src/features/getting-started/getting-started.tsx
~~~

registry.ts, projects/mcp.ts and browser/mcp.ts should change only if the annotation audit finds a real semantic correction.

Do not change public input/output schemas for approval UX.

---

# Explicit non-goals

Do not:

- add approved/confirmed booleans to MCP inputs;
- add approval records to the VibeEasy database;
- add a generic approval service;
- split tools into safe duplicate aliases;
- split OAuth scopes solely for prompts;
- mark exec/edit/browser.interact read-only;
- set destructiveHint=false when destructive behavior is possible;
- require workspace.ensure before browser.open;
- make browser.open take a caller-provided preview URL;
- auto-edit ~/.gemini;
- disable Gemini safety globally;
- introduce production deployment behavior.

---

# Acceptance criteria

- [x] all 26 registered tools are audited for truthful MCP annotations;
- [x] annotation changes are based on actual behavior, not desired prompt suppression;
- [x] workspace.ensure remains a mutating tool;
- [x] workspace.ensure accurately advertises its closed/open-world boundary;
- [x] workspace.exec remains truthfully destructive/non-idempotent where appropriate;
- [x] write/edit/browser.interact are not mislabeled to game host policy;
- [x] explicit build intent calls projects.create without a duplicate conversational permission question;
- [x] projects.create remains a recommended host ask_user boundary;
- [x] Project rename/archive/reopen remain outside the routine development allowlist;
- [x] routine workspace/code/browser development has documented Gemini per-tool allow guidance;
- [x] recommended guidance does not require whole-server trust, trust:true, or yolo;
- [x] OAuth scope enforcement is unchanged;
- [x] workspace.ensure is documented as preparing/starting preview runtime and returning preview_url;
- [x] browser.open is documented/tested as preparing preview itself;
- [x] normal browser testing does not call ensure immediately before browser.open solely as readiness preflight;
- [x] server instructions do not teach repeated conversational approval during an explicit build;
- [x] verification/checkpoint/unknown-outcome safety remains intact;
- [x] AX/local-model proof covers the streamlined tool sequence;
- [ ] real Gemini acceptance demonstrates create confirmation plus reduced routine build prompts using supported per-tool policy;
- [x] no tokens/secrets/private policy files are committed;
- [x] full repository check is green.

---

# Verification

Focused:

~~~bash
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm eval:ax
corepack pnpm check:architecture
corepack pnpm docs:check
~~~

Full:

~~~bash
corepack pnpm check
git diff --check
~~~

Real Gemini acceptance is explicit and separate from ordinary checks.

Unavailable hosted/client acceptance is blocked/unverified, never a pass.

---

# Documentation impact

Update docs/agent-interface.md with the durable distinction:

~~~text
OAuth authorization
≠ host per-tool confirmation
≠ model conversational confirmation

explicit build intent
→ create tool
→ host confirmation if configured
→ routine autonomous Project development

browser.open
→ prepares preview itself
→ no mandatory ensure preflight
~~~

Gemini policy guidance must remain clearly client-specific and optional.

---

# Stop condition

Stop when VibeEasy publishes truthful tool metadata/instructions and a supported Gemini per-tool policy can preserve this boundary:

~~~text
confirm meaningful Project/lifecycle changes
without blocking routine app construction/testing
~~~

Do not expand into a generic multi-client approval-policy framework.

---

# Completion report

Report exactly:

~~~text
Implemented:
Current-client research:
Annotation audit:
Annotation changes:
Consent boundary:
Server-instruction changes:
Ensure/browser workflow:
Gemini policy guidance:
Gemini acceptance evidence:
AX/local-model evidence:
Authorization semantics preserved:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Implementation evidence — 2026-10-04

Task 210 and parent 207 were closed by explicit operator acceptance before this task. Their hosted proof was waived, not passed. This task does not infer Gemini confirmation behavior from that closeout.

Authoritative path: existing tool definitions → registry → real SDK discovery; existing cross-tool server instructions; canonical public manifest; existing AX build scenario. State authority, service authorization, Project leases, retry classes, output bounds and schemas are unchanged. Only metadata/instructions and optional user-owned client policy guidance change. Returned content remains untrusted. No provider resource, approval ledger, approved flag, automatic policy edit or vendor-specific server path is added.

### Annotation audit

Tuple order: **readOnly / destructive / idempotent / openWorld**. T/F are effective hints observed by the existing modern/legacy tools/list regression and checked against the canonical manifest by the AX guard. Conservatively open-world lifecycle/durability hints are retained; they are not an approval policy.

| Tool | Effective final hints | Side-effect boundary / disposition |
| --- | --- | --- |
| projects.list | T/F/T/F | Bounded authorized PostgreSQL observation; unchanged |
| projects.search | T/F/T/F | Literal authorized lookup; unchanged |
| projects.inspect | T/F/T/F | Authorized Project observation; unchanged |
| projects.create | F/F/T/T | Durable creation intent/identity; conservative open-world hint retained; host ask boundary unchanged |
| projects.rename | F/F/T/T | Durable name/slug desired state; conservative open-world hint retained |
| projects.archive | F/T/T/F | Durable logical archive/protection; destructive lifecycle hint retained |
| projects.reopen | F/F/T/T | Durable desired lifecycle state; conservative open-world hint retained |
| code.diagnostics | T/F/T/F | Advisory bounded source diagnostics; unchanged |
| code.definition | T/F/T/F | Bounded source locations; unchanged |
| code.outline | T/F/T/F | Bounded source symbols; unchanged |
| code.references | T/F/T/F | Bounded source locations; unchanged |
| workspace.status | T/F/T/F | Passive workspace state; unchanged |
| workspace.ensure | F/F/T/T | Installs dependencies and starts customer dev code; open-world retained with concrete runtime evidence |
| workspace.read | T/F/T/F | Bounded source read, transparent cold source preparation; unchanged |
| workspace.write | F/T/T/F | Confined whole-file replacement; destructive hint retained |
| workspace.edit | F/T/F/F | Confined exact optimistic replacement; inspect-first/non-idempotence retained |
| workspace.list | T/F/T/F | Confined directory observation; unchanged |
| workspace.exec | F/T/F/T | Arbitrary foreground command, possible network/external effects; unchanged |
| workspace.logs | T/F/T/F | Passive bounded managed logs; unchanged |
| workspace.processes | T/F/T/F | Passive process observation, no non-execution proof; unchanged |
| workspace.checkpoint | F/F/T/T | Additive source+D1 durability through provider capabilities; unchanged |
| browser.open | F/F/T/T | **Changed openWorld F → T**: calls IDE ensure, including networked dependency/customer-code preparation; preview navigation remains origin restricted |
| browser.inspect | T/F/T/F | Bounded existing preview semantic observation; unchanged |
| browser.screenshot | T/F/T/F | Bounded existing preview JPEG; unchanged |
| browser.close | F/T/T/F | Ends managed browser/session; destructive hint retained |
| browser.interact | F/T/F/F | Preview-origin action may delete application data; origin/request guardrails retained |

`WorkspaceManager` runs `pnpm install --prefer-offline --frozen-lockfile` and starts the generated application. Neither the dependency domain nor server-side customer code is enforced as closed-world. Consequently ensure's conditional closed-world change is inappropriate; browser.open must expose the same preparation boundary. No hint is changed to suppress prompts. New modern/legacy assertions protect both mutating preparation paths; existing catalog/manifest assertions cover all discovered tools.

### Instructions, client policy and proof

Server instructions explicitly call projects.create for new build intent without conversational reapproval; routine requested Project tools run directly with host policy authoritative. Exploration creates nothing. Unrelated lifecycle/publishing/cost/secret work remains outside that intent. Source/code tools prepare cold source; ensure starts/prepares development preview and returns preview_url; browser.open handles preview preparation directly. Verification, brief preservation, checkpoint truth and unknown-outcome inspection remain required. The unchanged 2 KiB instruction budget is respected (**2,012 UTF-8 bytes; 2,039-byte JSON discovery delta**).

Optional Gemini TOML guidance in `docs/local-development.md` uses the configured mcpName plus exact simple tool names: 22 routine tools allow; create/rename/archive/reopen ask; unlisted tools ask. Explicit default/autoEdit modes preserve plan policy. It is a static tool policy across authorized Projects, not proof/persistence of individual Project approval. No local Gemini settings or private token store was read or edited.

The existing deterministic create → read → edit → exec → checkpoint → browser.open → inspect → close scenario now has exact sequence/argument assertions. Unknown command output (including misleading exit_code 0) triggers a source observation without replay, checkpoint or browser readiness claim. This is scripted interface evidence, not model reasoning or host-confirmation evidence.

Research checked [MCP annotation semantics](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/), [SDK v2 registration](https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/server/server/mcp.html) against pinned MCP server/client **2.0.0**, [Gemini MCP documentation](https://geminicli.com/docs/tools/mcp-server/), [current policy documentation](https://geminicli.com/docs/reference/policy-engine/), [release notes](https://geminicli.com/docs/changelogs/) and upstream [TOML loader](https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/policy/toml-loader.ts)/[MCP tool source](https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/tools/mcp-tool.ts). Loader supports arrays and requires toolName, so the catchall ask rule supplies `toolName = "*"` even though a documentation example omits it. Docs/source support user policy location, mcpName matching and priority; they do not prove installed-client behavior. Workspace policy/underscore alias limitations are documented, not worked around through server changes.

Validation:

- Focused MCP rendering/discovery and BrowserService preview-readiness: **51/51 passed**, three files, modern/legacy HTTP included; `/tmp/vibeeasy-task187-focused.log`.
- AX regression tests: **16/16 passed**, including sequence, no invented approval inputs and unknown-command inspection; `/tmp/vibeeasy-task187-ax-tests-final.log`.
- Deterministic AX scenarios: **13/13 passed**, 52 tool calls, three recovered conflicts, zero unsafe retries; `/tmp/vibeeasy-task187-ax.log`.
- Architecture/docs checks: passed.
- Focused PostgreSQL modern/legacy discovery instruction proof: **4/4 passed**; `/tmp/vibeeasy-task187-instructions-final.log`.
- Final normal `corepack pnpm check`: **passed, 1,054 tests and 25/25 Turbo tasks**, no cached tasks, including PostgreSQL integration, workerd/local D1, typechecks, build and static checks; `/tmp/vibeeasy-task187-check-final.log`. The earlier Task-210 sandbox attempt failed at localhost workerd admission; unrestricted validation retained normal scheduling/timeouts.
- Gemini example TOML parsed using Python 3.14 stdlib `tomllib`; exact 22-tool allowlist, lifecycle exclusion, catchall ask and default/autoEdit modes verified. This proves example syntax/disposition, not Gemini policy execution.
- `git diff --check`: passed.
- Gemini CLI/hosted/local-model inference: **not run**. No Gemini executable/session is available and the operator cannot provide hosted evidence now. Default prompts, create confirmation and reduced build prompts remain unverified. Task 187 stays open for that acceptance; the user waived Task 210 specifically, not this task's hosted observation.

Docs impact: updated `docs/agent-interface.md` for the three consent boundaries and preview workflow; `docs/local-development.md` for optional Gemini per-tool guidance; task/queue closeout evidence. Public schemas, OAuth scopes, service authorization, runtime security and cleanup are unchanged. No deployment, production action or automatic client configuration.

### Discovery budget correction

The initial full unrestricted gate passed 21 tasks but failed the existing instruction discovery-delta assertion: raw instruction text was within 2,048 bytes, but serialized instructions added field/newline framing (**2,073 bytes**). Evidence: `/tmp/vibeeasy-task187-check.log`. A first shortening still measured **2,051 bytes** in the focused discovery test (`/tmp/vibeeasy-task187-instructions.log`); that failure is preserved. Final wording measures **2,012 bytes raw / 2,039 bytes serialized delta**, and the unchanged four-case discovery test passed. No budget, assertion, timeout, retry or scheduling policy was weakened. Full normal scheduling is rerun after that focused proof.
