# Task 33 — Closed-Beta Human Control Panel MVP

**Priority: P0 — required human ownership/oversight surface**

## Goal

Add the smallest human control panel needed to own, observe, deploy, and recover VibeEasy projects during the closed beta.

The control panel is **not** a browser IDE and is **not** where VibeEasy provides an AI chat.

Its job is:

```text
find projects
understand project state
open live preview
understand whether work is durable
see production/deployment state
perform safe lifecycle actions
recover when something needs attention
```

The user's chosen LLM/client remains where coding conversation happens.

## Architecture constraint

Preserve the existing two-deployable MVP architecture:

```text
apps/platform
apps/dispatch
```

Do not add a third control-panel Worker/application unless the existing platform Worker cannot reasonably serve the UI because of a concrete runtime/security constraint.

Prefer a small UI served by `apps/platform` and backed by the same REST/application services used by MCP.

Do not implement business rules directly in UI route handlers.

## 1. Authentication/session

Reuse Better Auth and the existing platform session.

A signed-in human should land on the control panel without a second identity/session system.

Unauthenticated users are redirected/served through the existing sign-in path.

The control panel must not receive or display GitHub/Cloudflare provider credentials or IDs.

## 2. Navigation

Keep beta navigation minimal:

```text
Projects
Settings / Account only if actually needed
```

Inside a project:

```text
Overview
Deployments
Settings
```

Do not add a generic Activity top-level page unless there is a real implemented data model to support it.

## 3. Projects page

Required behavior:

```text
list recent projects
search by name
create project
open project
show archived state/filter if useful
```

Use Task 25 REST/application semantics. Do not duplicate SQL/project logic in frontend loaders.

Each card/row should show only useful product concepts, e.g.:

```text
name
last activity
Development: Ready / Sleeping / Needs attention / Not started
Production: Live / Not deployed / Deployment failed
```

Do not display provider/runtime implementation details.

## 4. Project Overview

The project overview is the main human surface.

Show at minimum:

### Development

```text
logical workspace state
open/start live preview action
last checkpoint / durability status if available
useful needs-attention state
```

If exact dirty-file count cannot be derived authoritatively without waking compute or adding fragile behavior, do not fabricate it. A simpler `Checkpointed / Uncheckpointed changes detected / Unknown while sleeping` contract is acceptable if supported by real runtime state.

### Production

```text
current production state
production URL when deployed
latest deployment status
Deploy action where appropriate
```

A failed deployment must explicitly reassure the user that the previous production version remains active when that invariant is true.

### Errors/status

Translate canonical platform states into human-readable concepts.

Good:

```text
Development needs attention
The development server could not start.
[Retry development]
```

Bad:

```text
sandbox_state=FAILED
container_id=...
```

## 5. Live preview

Beta requirement is a clear `Open Live Preview` action to the same preview used by the agent.

Do not create a separate dashboard preview environment.

Embedded preview is optional only if origin/security behavior is clean after Task 27. Opening in a new tab is sufficient for beta.

Do not embed Browser Run Live View in this task.

## 6. Deployments page

Show bounded deployment history with meaningful information:

```text
status
created/started/finished time
duration
current/live indication
safe failure summary
production URL where relevant
```

A detail view may show semantic phases when the deployment task records them reliably:

```text
Source
Build
Database migration
Upload
Health verification
Activation
```

Do not expose raw Workflow/provider IDs.

Do not implement raw provider log streaming unless it already exists through a safe deployment diagnostic surface.

## 7. Project settings

Keep settings small:

```text
rename project
archive project
```

If permanent deletion/tombstoning is implemented and safe after Task 34, expose it behind a clear destructive confirmation. Otherwise do not fake a complete delete capability.

Do not add custom domains, secrets UI, team members, integrations, billing, or capability management in this beta task.

## 8. Account/beta settings

Only implement what beta operation actually needs, such as:

```text
signed-in email/name
sign out
```

Do not build profile management or organization administration without a requirement.

## 9. Frontend implementation

Choose the smallest maintainable frontend approach compatible with the current repository and platform Worker.

If using React/Vite for the control panel, keep dependencies deliberate and avoid importing the entire customer starter architecture blindly. If a smaller Hono/HTML approach satisfies the UX cleanly, that is acceptable.

Requirements regardless of framework:

- CSP/security headers appropriate for platform pages;
- no unsafe interpolation of customer/app names;
- accessible basic interactions;
- loading/error states are explicit;
- API errors use canonical error semantics/correlation IDs;
- frontend release/source maps can integrate with Task 16.

## 10. REST/service reuse

The control panel must call the same REST/application paths used by external clients.

Do not let the browser invoke Cloudflare/GitHub/Sandbox provider APIs directly.

If a required project overview query would otherwise cause many chatty API calls, add a focused read-model/application-service endpoint such as `GET /v1/apps/:id/overview` that composes authorized platform state. Do not create dashboard-only shadow business logic.

## 11. Tests

Use appropriate frontend/browser tests plus real PostgreSQL-backed API tests.

Prove at least:

- unauthenticated access requires sign-in;
- Projects list/search/create uses authorized REST path;
- inaccessible apps are not visible by URL guessing;
- project overview displays development/production state correctly;
- Open Preview uses Task 27's same preview URL/origin;
- rename/archive actions reuse AppsService semantics;
- Deploy invokes Task 32 public deployment path and shows async status;
- failed later deployment shows previous production remains live when true;
- canonical errors render safely with correlation reference;
- no provider IDs/secrets appear in rendered pages/client payloads.

Run at least one deployed browser smoke of the actual control panel before beta.

## Documentation impact

Update:

- `docs/architecture.md` for the human control-plane/UI boundary and API reuse;
- `docs/local-development.md` for control-panel dev/build workflow;
- root/README quick start if the normal human entry point changes;
- Task 16 later adds frontend Sentry/source-map specifics.

## Verification

Run frontend-specific tests/build plus:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

Verify the deployed control panel against beta/staging with real auth, one preview, and one deployment.

## Acceptance criteria

- beta user can sign in and find/create/open projects without understanding workspace IDs;
- project overview exposes understandable Development and Production state;
- human opens the same live preview the agent operates;
- deployment history/current production are visible;
- rename/archive/deploy actions call canonical services/APIs;
- failed deployment UX preserves/reports previous production invariant correctly;
- no IDE/editor/terminal/AI-chat product is introduced;
- no provider IDs/credentials leak into the browser.

## Non-goals

- No Monaco/VS Code/file tree.
- No browser terminal.
- No VibeEasy AI chat.
- No Browser Run Live View/session recording UI.
- No custom domains.
- No team/admin/billing UI.
- No generic infrastructure/resource dashboard.
