# Task 103 — Control Panel Project Settings and Recovery UX

**Status:** Queued — next after Task 256’s completed live-refresh scope. Retry/cancel controls were explicitly deferred by the user on 2026-10-06 and do not block Settings.
**Priority:** P0
**Parent:** [33 — Closed-Beta Human Control Panel](33-control-panel-mvp.md)
**Depends on:** [63 — Project Rename, Archive, and Reopen Lifecycle](63-project-rename-and-archive-lifecycle.md), [102 — Control Panel Production Overview and Deployment History](102-control-panel-deployments.md), and [256 — Control Panel Deployment Controls and Live Release UX](256-control-panel-deployment-controls-live-release-ux.md).
**Successor:** [257 — Phase K Project Workspace UX Coherence and Acceptance](257-phase-k-project-workspace-ux-coherence.md).

## Task-size gate — must pass before implementation

~~~text
[x] one outcome: add a real Project Settings route for rename/archive/reopen plus closed safe recovery actions
[x] one lifecycle/recovery failure model
[x] no new backend business semantics
[x] <=3 milestones
[x] one reviewable frontend slice
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Task 63 already owns lifecycle semantics:

~~~text
ACTIVE --rename--> ACTIVE
ACTIVE --archive--> ARCHIVED
ARCHIVED --reopen--> ACTIVE

stable project_id
server-owned name/slug normalization
no synchronous provider rename/delete
convergent archive/reopen
~~~

Target control-panel path:

~~~text
Project workspace shell
→ Settings route: /projects/:projectId/settings

Settings
→ General
   → Rename Project form
→ Lifecycle
   → Archive active Project
   → Reopen archived Project
→ Recovery guidance
   → closed mapping from canonical public error/state
~~~

Mutations flow through the existing feature API/mutation/BFF/REST/ProjectsService path, followed by authoritative invalidate/refetch. The browser never invents slug rules, provider cleanup, or lifecycle transitions.

## B. Known-good repository pattern

Reuse Task-102 Project workspace navigation, the TanStack Form contract in docs/control-panel-frontend.md, canonical Project schemas from @vibeeasy/contracts, current Field/Input/Button/AlertDialog primitives, account-scoped Query/mutation ownership, safe API error normalization, and Task-249 semantic statuses.

Do not create another form or recovery framework.

## C. State / race / mutation model

### Rename

~~~text
form initial value = current server Project name
user edits
→ shared schema validation
→ one rename request
→ no optimistic durable rename
→ known success: invalidate/refetch Project + list queries
→ unknown outcome: refetch Project before enabling another submit
~~~

Stable public Project ID remains the route key when name/slug changes. Background Project refresh must not silently overwrite a dirty rename form.

### Archive

~~~text
active Project
→ explicit Archive action
→ AlertDialog explains:
   Project becomes inactive
   resources/data are not claimed deleted
→ one archive request
→ authoritative refetch
~~~

No fake confirmation boolean is sent to the backend.

### Reopen

~~~text
archived Project
→ explicit Reopen action
→ one server mutation
→ authoritative refetch
→ active UI only after server confirms
~~~

Task 63 confirms reopen exists.

### Unknown mutation outcome

~~~text
transport outcome uncertain
→ no automatic replay
→ inspect/refetch Project truth
→ intended final state observed: converge UI
→ otherwise show safe retry guidance only when canonical semantics allow
~~~

## D. Recovery model

Recovery UI is a closed mapping from canonical public state/error/next_action to predeclared UI behavior. Use the exact current public NextAction enum names at implementation time.

Conceptually:

~~~text
authenticate
→ shell auth flow

correct_request
→ form/validation guidance

retry / retry_with_backoff
→ explicit bounded user retry where safe

inspect_workspace_before_retry
→ refresh Development status first

inspect-first equivalent
→ inspect authoritative state before another mutation

unknown future action
→ neutral refresh / try later / support guidance
→ never execute arbitrary instructions
~~~

Never evaluate URLs, commands, provider text, or raw error messages.

## E. Trust boundary

Never render raw stacks, SQL, provider payloads, Workflow IDs, WfP scripts, D1 IDs, source bodies, auth secrets, or internal enum dumps.

A public safe error_id may be copyable only if currently exposed by contract and intentionally useful for support.

## F. Frontend ownership

~~~text
Settings URL → TanStack Router
rename form → TanStack Form
Project/lifecycle state → TanStack Query
dialog open state → React local state
lifecycle mutation → feature mutations.ts
recovery mapping → one typed frontend owner
status → Task-249 StatusBadge
~~~

Use AlertDialog for archive. Reopen is not destructive and should not use destructive styling.

---

# Prohibited shortcuts

Do not:

~~~text
put Settings state in Zustand
hand-roll form state with useState
duplicate name/slug validation
optimistically archive/reopen as durable truth
auto-retry unknown mutations
parse error.message for action selection
execute arbitrary next_action content
claim archive deletes provider resources
add Delete/Purge
rename provider/WfP/D1 resources
change Project route identity after rename
add unsupported infra/framework/runtime settings
show raw diagnostics under advanced details
~~~

---

## Goal

Give humans a clean Project Settings surface for rename/archive/reopen and safe recovery from common control-panel failures without duplicating backend rules or exposing internals.

## Why now

Tasks 102 and 256 make Overview and Deployments production-capable. Lifecycle actions should not be mixed into those operational views. A dedicated Settings route keeps identity/destructive actions discoverable but separated from daily development and deployment monitoring.

This task closes the remaining human recovery gap before Task 257's final Phase-K coherence pass.

## Required context

Read:

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
tasks/33-control-panel-mvp.md
tasks/63-project-rename-and-archive-lifecycle.md
tasks/102-control-panel-deployments.md
tasks/256-control-panel-deployment-controls-live-release-ux.md
packages/contracts Project lifecycle schemas
packages/contracts public error / NextAction schemas
current Project feature api/query/mutation conventions
~~~

Refresh current code first.

## Locked decisions

~~~text
- Settings is /projects/:projectId/settings
- Task-102 Project shell gains Settings only when this route exists
- rename uses TanStack Form + shared canonical schema
- stable project_id remains route identity
- archive is logical, not deletion
- reopen is supported and server-authoritative
- lifecycle mutations are not optimistic durable truth
- unknown mutation outcome requires authoritative inspection/refetch
- recovery behavior comes from a closed mapping, never error strings
- raw provider/internal/stack data remains absent
- no Delete/Purge/provider controls
~~~

## Scope

Expected:

~~~text
Settings route
Project workspace navigation extension
Project lifecycle browser API/mutations if not already present
rename form
archive confirmation / reopen action
typed recovery-action mapping
focused lifecycle/recovery tests
real browser lifecycle flow
~~~

May add a small reusable Settings section/action-row composition or Project invalidation helper.

Do not change ProjectsService lifecycle rules, provider cleanup/retention, production deployment semantics, auth implementation, raw diagnostics/log APIs, or maintenance/purge semantics.

# Engineering proof obligations

Prove:

~~~text
rename
→ shared validation
→ stable route ID
→ server-confirmed name/slug
→ conflict shown safely
→ same-name convergence

archive
→ explicit confirmation
→ server-confirmed archived state
→ no copy implying deletion

reopen
→ archived Project only
→ server-confirmed active state

unknown rename/archive/reopen response
→ no replay
→ authoritative Project refetch
→ UI converges only from server truth

dirty rename form + background refetch
→ user text not silently reset

next_action mapping
→ every current public value handled deliberately
→ unknown value safe fallback
→ no arbitrary execution

account/logout
→ dirty form/dialog/errors/recovery state do not cross identity
~~~

## Implementation playbook

### Milestone 1 — Settings route + rename

Extend the Project workspace with Settings and add General settings with a canonical TanStack Form rename flow.

### Milestone 2 — lifecycle section

Add archive/reopen using Task-63 semantics. Archive uses a clear confirmation; reopen does not pretend provider recreation is required.

### Milestone 3 — closed recovery mapping + browser proof

Centralize safe public error/recovery presentation for Phase-K Project surfaces where appropriate, and prove lifecycle plus one uncertain/recoverable path in the real browser/backend fixture.

# Tests / verification

Required:

~~~text
rename validation/conflict/success/no-op
stable route across rename
dirty form survives background refetch
archive confirmation/success/repeat
reopen success/repeat
unknown mutation outcome + inspection
known/unknown next_action mapping
logout/account replacement isolation
no provider/internal data
~~~

Run:

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

Task 257 owns final combined visual/AX review.

# Documentation impact

Update the frontend guide only for implemented Project Settings/lifecycle/recovery ownership if not already captured. Do not duplicate backend lifecycle protocol documentation.

# Acceptance criteria

- [ ] Settings is a real Router-owned Project subsection;
- [ ] rename uses TanStack Form + canonical schema and preserves stable Project route identity;
- [ ] archive/reopen exactly follow Task-63 server semantics;
- [ ] archive copy never implies deletion/provider cleanup;
- [ ] lifecycle mutations are single-send and unknown outcomes inspect/refetch before retry;
- [ ] recovery actions are closed and canonical, never raw error-string execution;
- [ ] dirty forms/account transitions remain safe;
- [ ] no provider/internal/raw diagnostic data appears;
- [ ] focused/browser/full gates pass.

# Stop condition

Stop when Project lifecycle and common safe recovery are usable from Settings. Do not add purge, provider management, raw logs, IDE/chat, billing, or team administration.

# Non-goals

~~~text
No physical delete/purge
No provider rename/delete
No raw diagnostics console
No IDE/terminal/chat
No billing/team settings
No custom domains
~~~

# Completion report

Append:

~~~text
Implemented:
Engineering evidence:
- rename/Form:
- archive/reopen:
- unknown mutation inspection:
- recovery mapping:
- account/form isolation:
Tests:
Browser evidence:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 257 final UX acceptance
~~~
