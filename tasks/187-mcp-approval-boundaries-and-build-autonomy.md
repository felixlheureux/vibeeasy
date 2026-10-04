# Task 187 — MCP Approval Boundaries and Autonomous Project Build Flow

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

- [ ] all 26 registered tools are audited for truthful MCP annotations;
- [ ] annotation changes are based on actual behavior, not desired prompt suppression;
- [ ] workspace.ensure remains a mutating tool;
- [ ] workspace.ensure accurately advertises its closed/open-world boundary;
- [ ] workspace.exec remains truthfully destructive/non-idempotent where appropriate;
- [ ] write/edit/browser.interact are not mislabeled to game host policy;
- [ ] explicit build intent calls projects.create without a duplicate conversational permission question;
- [ ] projects.create remains a recommended host ask_user boundary;
- [ ] Project rename/archive/reopen remain outside the routine development allowlist;
- [ ] routine workspace/code/browser development has documented Gemini per-tool allow guidance;
- [ ] recommended guidance does not require whole-server trust, trust:true, or yolo;
- [ ] OAuth scope enforcement is unchanged;
- [ ] workspace.ensure is documented as preparing/starting preview runtime and returning preview_url;
- [ ] browser.open is documented/tested as preparing preview itself;
- [ ] normal browser testing does not call ensure immediately before browser.open solely as readiness preflight;
- [ ] server instructions do not teach repeated conversational approval during an explicit build;
- [ ] verification/checkpoint/unknown-outcome safety remains intact;
- [ ] AX/local-model proof covers the streamlined tool sequence;
- [ ] real Gemini acceptance demonstrates create confirmation plus reduced routine build prompts using supported per-tool policy;
- [ ] no tokens/secrets/private policy files are committed;
- [ ] full repository check is green.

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
