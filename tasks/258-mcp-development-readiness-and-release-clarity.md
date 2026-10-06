# Task 258 — MCP Development Readiness and Release Follow-Up Clarity

**Status:** Complete — 2026-10-06.

**Priority:** P0

**Depends on:** completed MCP usability Task 178, preview Tasks 247–248, production observation Tasks 96/98, and current deployed development topology.

**Successor:** [259 — Atomic Multi-Edit `workspace.edit`](259-workspace-edit-atomic-multi-edit.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    an agent can distinguish workspace/runtime readiness, local dev-process health,
    preview reachability, and production-release progress without manually
    correlating several tools

[x] one public workspace observation contract
[x] one preview-readiness observation path
[x] model-facing checkpoint/deployment follow-up only; no deployment backend change
[x] <=3 milestones
[x] no retry framework
[x] one reviewable PR-sized diff
~~~

If implementation starts redesigning preview routing, Browser Run, deployment orchestration, or observability infrastructure, stop and split the actual defect into its owning domain.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current workspace observation:

~~~text
workspace.status
→ HeadlessIdeService.state
→ AdmittedIdeOperations.state
→ WorkspaceRuntime.inspect
→ { workspace: { status: ready | cold | stopped } }
~~~

Current `WorkspaceRuntime.inspect` treats an observed dev-server process as `ready`; it does not prove the external Project preview origin is reachable.

Current ensure:

~~~text
workspace.ensure
→ WorkspaceRuntime.ensure
→ source/dependencies
→ dev process
→ local port readiness
→ issue signed preview URL
→ { workspace.ready, preview_url }
~~~

Issuing a preview URL is not proof that the external preview route can currently serve the app.

Current Browser path:

~~~text
browser.open
→ workspace.ensure
→ Browser Run session
→ navigate to signed preview URL
~~~

The dogfood failure showed the ambiguity:

~~~text
workspace = ready
dev process = running
local Vite/localhost = healthy
browser.open = preview.unavailable
~~~

Current production follow-up already exists:

~~~text
workspace.checkpoint
→ returns exact deployment_id/status/handoff

deployments.inspect(project_id, deployment_id)
→ fixed release steps + public release status

production.inspect(project_id)
→ confirmed current / desired / latest
~~~

Do not add another deployment-status tool.

## B. Known-good repository pattern

Reuse:

~~~text
canonical @vibeeasy/contracts workspace schemas
HeadlessIdeService / AdmittedIdeOperations observation boundary
WorkspaceRuntime.inspect non-waking behavior
PreviewUrlIssuer
existing warm-only preview capability from Task 248
typed VibeEasyError / safe public details
registerVibeEasyTool model summaries
Task-96 deployment observation tools
real-cloud preview/browser test harness
~~~

Do not create a generic health subsystem.

## C. Readiness model

Keep the existing `workspace.status` field for compatibility, but make the result explicitly separate development layers.

Target conceptual result:

~~~text
workspace:
  status: ready | cold | stopped

development_process:
  status: running | not_running | unknown

preview:
  status: available | unavailable | unknown
  reason:
    none
    workspace_not_ready
    development_process_not_running
    preview_route_unavailable
    application_unavailable
    observation_failed
~~~

Use the exact final enum names chosen in the canonical contract, but preserve these semantic distinctions.

Rules:

~~~text
workspace cold/stopped
→ no preview network probe
→ development_process = not_running
→ preview = unavailable / workspace_not_ready

workspace ready
→ development_process derived from current non-waking runtime observation
→ perform ONE bounded observational preview reachability check
→ no ensure
→ no Browser Run session
→ no retry loop

preview probe reaches VibeEasy preview boundary + generated app successfully
→ available

VibeEasy preview origin/route cannot serve the request
→ unavailable / preview_route_unavailable

preview boundary is reachable but generated app upstream cannot serve
→ unavailable / application_unavailable

probe transport/timeout cannot classify safely
→ unknown / observation_failed
~~~

Provider vocabulary such as Worker route IDs, Durable Objects, Sandbox IDs or Cloudflare error bodies must not cross the public contract.

### What "preview available" means

Lock the definition narrowly:

> the canonical signed preview path is currently reachable through VibeEasy's preview boundary to the generated app for a bounded lightweight request.

It is **not** proof that every JS asset, browser interaction, or application feature works. `browser.open` remains the actual browser-verification tool.

## D. No-wake / retry model

`workspace.status` remains observational:

~~~text
must not:
- hydrate source
- install dependencies
- start compute
- restart dev server
- acquire Browser Run
- sleep/retry waiting for convergence
~~~

One status request performs at most one preview reachability observation after runtime state says ready.

An unavailable/unknown preview result is returned as state, not converted into a blind retry loop.

`browser.open` may consume the richer ensure/readiness result to avoid spending a browser session when preview is already known unavailable, but it must not add internal retries.

## E. Actionable model-facing semantics

Model summaries must distinguish:

~~~text
workspace ready + preview available
→ "Development is ready; preview is reachable. Use browser.open to verify the app."

workspace ready + preview unavailable
→ "Development is running, but VibeEasy preview is unavailable (<safe reason>).
   The app/runtime may still be healthy; do not repeatedly call browser.open.
   Inspect workspace.logs/processes if app health is uncertain."

workspace cold/stopped
→ "Development is not running. Use workspace.ensure only if the user's intent
   requires starting development."
~~~

This is the trust distinction from dogfood:

~~~text
code/runtime failure
!=
VibeEasy preview infrastructure failure
~~~

Do not claim customer code is broken solely because external preview is unavailable.

## F. Checkpoint → deployment follow-up

Do not change checkpoint durability or deployment orchestration.

Improve only the existing MCP result/description guidance:

~~~text
workspace.checkpoint success
→ "Development checkpoint saved."
→ exact deployment_id
→ current release status/handoff
→ explicit statement: saved/queued is not live production
→ explicit next tool:
   deployments.inspect(project_id, deployment_id)

deployments.inspect
→ keep fixed step truth
→ make it obvious this is the canonical progress/failure follow-up

production.inspect
→ remains the canonical confirmation of current/live production
~~~

Do not add a `deployment.status` alias.

## G. Trust and data boundary

Public readiness may expose only semantic VibeEasy state/reason.

Never expose:

~~~text
Sandbox/container/process IDs
internal PIDs
preview token
signed preview URL from workspace.status
provider routing identifiers
Cloudflare response body
Browser Run session ID
raw dev-server output
~~~

`workspace.ensure` may continue returning the signed preview URL as its existing navigation capability.

## H. Configuration / timeout ownership

No new retry interval or environment variable is expected.

If a preview probe needs a bound, first search for the existing operation/preview request deadline. Reuse the narrowest existing canonical timeout when semantically correct.

Do not increase any timeout to fix preview behavior.

If a new tiny observation timeout is genuinely required, classify it under RuntimeConfig and document the exact evidence per docs/testing.md before implementation.

---

# Prohibited shortcuts

Do not:

~~~text
add preview.status as a new MCP tool
add deployment.status as a new MCP tool
make workspace.status wake compute
call workspace.ensure from workspace.status
open Browser Run from workspace.status
retry preview internally until it works
sleep for route convergence
return Cloudflare/provider reason strings
treat workspace.ready as preview-ready
treat preview failure as customer-code failure
add Python or shell diagnostics for the agent
redesign deployment statuses
expose signed preview capability from status
~~~

---

## Goal

Make the existing MCP surface clearly distinguish development runtime health, external preview reachability, and release progress so an agent can diagnose "app vs VibeEasy" without manual multi-tool correlation.

## Why now

A real MCP dogfood session successfully built, typechecked and checkpointed an app but repeatedly observed `workspace ready` while `browser.open` returned `preview.unavailable`.

The platform already owns the relevant signals; the public MCP contract does not correlate them cleanly.

Fix this before Sentry so later defect telemetry observes the final agent-facing behavior rather than an ambiguous readiness contract.

## Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
tasks/178-mcp-tool-usability-and-discovery.md
tasks/247-preview-availability-status-ux.md
tasks/248-warm-only-dashboard-preview.md
tasks/96-production-deployment-public-surface.md
tasks/98-production-deployment-cloud-acceptance.md
packages/contracts/src/workspace.ts
packages/contracts/src/deployments.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/browser/service.ts
apps/platform/src/deployments/mcp.ts
apps/platform/src/sandbox/preview-app.ts
current preview cloud tests
~~~

## Locked decisions

~~~text
workspace/dev-process/preview/release are distinct concepts
workspace.status is enriched; no new status tool
workspace.status remains non-waking
preview readiness uses one observational probe, no retry loop
safe preview reasons are VibeEasy-level, not provider-level
browser.open remains actual browser verification
deployment observation reuses deployments.inspect + production.inspect
workspace.checkpoint explicitly points to deployments.inspect
no Python/runtime-package work
~~~

## Implementation decisions still open

~~~text
- exact narrow PreviewReadinessObserver/port name
- exact existing fetch/service-binding mechanism for the one preview probe
- exact enum spelling for the locked semantic states/reasons
- whether workspace.ensure reuses the same readiness presenter directly or maps it after ensure
~~~

Do not make the core readiness distinctions open.

## Scope

### Expected to change

~~~text
packages/contracts/src/workspace.ts + tests
apps/platform/src/ide/service.ts
apps/platform/src/ide/mcp.ts
one narrow preview-readiness observation helper/port
apps/platform/src/browser/service.ts only if it consumes readiness before Browser Run
apps/platform/src/deployments/mcp.ts model guidance
focused MCP/runtime/cloud tests
docs/agent-interface.md
~~~

### May change if required

~~~text
apps/platform/src/ide/http.ts / REST workspace observation parity
apps/control-panel parsing if additive strict schema changes affect it
canonical normalized MCP manifest/tests
evals/ax scenario wording/assertions
~~~

### Do not change

~~~text
preview routing architecture
Browser Run provider implementation
deployment state machine
workspace checkpoint implementation
control-panel UX
Sentry tasks
~~~

# Engineering proof obligations

Prove:

~~~text
cold workspace
→ one status call
→ no compute start / no preview request
→ explicit not-running/unavailable reason

ready local runtime + reachable preview
→ workspace ready
→ development_process running
→ preview available

ready local runtime + preview-route failure
→ workspace still ready
→ development_process running
→ preview unavailable/route reason
→ no Browser Run acquisition
→ no retry loop

ready process but app upstream unavailable
→ preview reason distinguishes application unavailability from route unavailability

observation transport uncertain
→ preview unknown
→ workspace truth preserved

browser.open after known preview unavailable
→ does not blindly loop/retry

checkpoint
→ exact deployment_id
→ model text explicitly directs deployments.inspect

deployments.inspect
→ high-level fixed steps remain sufficient
→ no provider internals
~~~

## Implementation playbook

### Milestone 1 — canonical layered readiness contract

Add the additive readiness fields/reasons and implement one non-waking preview observer over the existing runtime/preview boundary.

### Milestone 2 — MCP behavior and release handoff

Update workspace.status/ensure/browser.open model behavior and checkpoint/deployment summaries without adding tools or retries.

### Milestone 3 — dogfood regression proof

Add deterministic classification tests plus a focused development-cloud journey that proves the ordinary reachable case and verifies the contract remains truthful if preview observation fails. Preserve first-failure evidence if the original routing defect still reproduces.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm eval:ax
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
~~~

Run the smallest existing focused cloud preview/MCP journey after deterministic gates pass. No production deployment.

# Acceptance criteria

- [x] workspace.status separately exposes workspace, development-process and preview truth;
- [x] status observation never wakes compute or opens Browser Run;
- [x] ready runtime + unavailable external preview is representable without contradiction;
- [x] preview unavailability uses bounded VibeEasy-level reasons and never exposes provider internals;
- [x] no blind preview retry/sleep loop is introduced;
- [x] agent-facing text clearly distinguishes customer-app/runtime health from VibeEasy preview failure;
- [x] workspace.checkpoint directs the exact returned deployment_id to deployments.inspect;
- [x] existing deployments.inspect/production.inspect remain the only release observation tools;
- [x] deterministic/AX/focused cloud proof passes.

# Stop condition

Stop when the agent can distinguish runtime, preview and release truth through the existing MCP surface. Route/provider defects discovered during proof become separate owning tasks.

# Non-goals

~~~text
No new MCP tool
No retry framework
No preview routing redesign
No deployment redesign
No Python
No multi-edit behavior (Task 259)
~~~

# Completion report

**Implemented:** Layered development readiness through the existing REST/MCP application-service path, a narrow preview observer, a warm-only observation RPC, and model-facing release follow-up. No new tool, retry loop, checkpoint semantics or deployment state-machine change.

**Readiness contract:** Existing workspace status remains authoritative. Current producers also return `development_process` and `preview` with the canonical states/reasons above. These additive fields are optional for legacy consumer compatibility; missing fields do not establish preview availability. Cold/stopped states return not-running and workspace-not-ready without issuing a capability or making a preview request.

**Preview observation:** One authenticated public-origin `HEAD /` reuses the signed preview capability as the existing reserved preview cookie, avoiding a bootstrap redirect or credential-bearing request URL. A private response marker distinguishes the preview boundary from application rejection; customer response markers are stripped. The warm-only RPC neither starts compute nor records mutable activity. Responses are classified without reading bodies. Transport failures remain unknown. The observer reuses the existing 120,000ms operation bound; no timeout increased and no configuration knob added. Platform enables `global_fetch_strictly_public` for its same-zone public-origin fetch, verified against official Workers Fetch documentation and workerd flag source.

**Model-facing guidance:** Status/ensure text identifies workspace, process and preview independently. Available previews direct browser verification; unavailable/unknown observations discourage repeated browser opens and preserve uncertainty about customer-code health. Known unavailable ensure results fail before Browser Run quota/session acquisition.

**Checkpoint/release guidance:** Checkpoint summaries retain exact deployment identity/status/handoff, distinguish saved/queued from live production, direct `deployments.inspect` with the returned ID, and name `production.inspect` as current/live confirmation. Existing release steps and tools remain authoritative. The normalized manifest remains within the existing tool/description budget.

**Dogfood regression evidence:** The new real OAuth/MCP development-cloud journey proved cold observation, reachable ready/running preview, application rejection while runtime stayed ready/running, canonical browser-open rejection, and restored availability after removing the rejection fixture. It does not establish the historical dogfood routing failure's root cause.

**Tests:** The full deterministic `corepack pnpm check` gate passed 26/26 tasks and 1,578 tests (`/tmp/vibeeasy-258-final-check.log`). Contracts passed 52/52; focused PostgreSQL readiness passed 13/13 and existing transport/hydration regressions passed 35/35. AX passed 15/15 scenarios, 60 tool calls and zero unsafe retries. Architecture, documentation, cloud TypeScript and diff whitespace checks passed. Focused tests cover no-wake/no-activity, ownership-first authorization, credential/header isolation, route/application/unknown classification, bounded abort and exact release guidance.

**Cloud evidence:** Development preflight passed. `corepack pnpm deploy:development --platform-only` published the tested Platform/Dispatch/Ingress development topology (`/tmp/vibeeasy-258-deploy.log`), without production deployment or production-release fixtures. The first cloud run preserved its failure evidence in `/tmp/vibeeasy-258-cloud.log`: the test expected an error result while its MCP helper throws on tool errors; the intended `preview.unavailable` rejection occurred and cleanup succeeded. Correcting only that assertion produced a passing 1/1 journey in 73.12s (`/tmp/vibeeasy-258-cloud-final.log`). Verified cleanup receipt: `prj_01m49ded3veehb3rgyvc512e7x`, 2026-10-06T20:11:59.991Z. No product retry or timeout change was used.

**Docs impact:** Updated active agent-interface, architecture, configuration and testing docs, plus this completion record and queue ordering. Corrected Task 250's preexisting link to a nonexistent future Task 107 so the documentation gate can validate the queue. Preserved unrelated task notes.

**Deviations:** The observation is implemented at `AdmittedIdeOperations`, the authoritative observation application boundary, rather than duplicating logic in service/transports. A native warm-only RPC was necessary to avoid the normal request path's activity marking. Both status and ensure use the same readiness presenter. Public-root cookie authentication keeps the existing preview trust model while permitting exactly one observational request.

**Follow-ups intentionally not done:** Task 259 atomic multi-edit, Tasks 261–269 dashboard redesign, Sentry Phase M, production-release changes, and unrelated routing/provider redesign.
