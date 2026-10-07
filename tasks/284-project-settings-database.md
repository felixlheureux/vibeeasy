# Task 284 — Project Settings Database Control

**Status:** Queued — execute after Task 283.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Depends on:** Task 283 public/service enablement.
**Successor:** [285 — Optional Database End-to-End Acceptance](285-optional-database-acceptance.md)

## Task-size gate
```text
[x] one dominant outcome: one narrow Project Settings page for DB capability
[x] existing dashboard shell/query/BFF patterns reused
[x] one mutation
[x] no broad settings/lifecycle expansion
[x] <=3 milestones
```

## Goal
Give non-technical users one clear Project setting to enable persistent application data without exposing Cloudflare/D1/provider concepts.

## Information architecture
Current Project sections:
```text
Overview
Deployments
```
Add:
```text
Settings
```
Route:
```text
/projects/:projectId/settings
```
Reuse ProjectSelection identity/header and subsection navigation.

Do not create a new global Settings destination and do not resurrect superseded Task 103 scope.

## Settings v1 scope
Only:
```text
Database
```
No rename/archive/domain/auth/billing/team/runtime controls.

## Read state
Use existing scoped Project query and `database_enabled` from ProjectResource. No new polling or duplicated store.

## Mutation path
Dashboard BFF maps only the exact enable endpoint to Platform REST. Client feature mutation uses the existing same-origin API layer.

On confirmed success:
```text
update/invalidate scoped Project query
render Enabled
```

On lost/unknown HTTP response:
```text
inspect/refetch ProjectResource
if database_enabled=true → settle success
else show recoverable retry
```
Do not blindly repeat before inspection.

## User-facing copy
Disabled state should communicate approximately:
```text
Database
Off

Your app currently has no persistent VibeEasy database capability.
Enable it when your app needs shared data such as accounts, form submissions,
leaderboards, saved progress, or other server-side records.

[Enable database]
```

Before action, visible supporting copy:
```text
Enabling is permanent for this beta.
It does not create a Live database immediately.
Your assistant still needs to add database-backed code to the app.
```

Enabled state:
```text
Database
On

Your app can use persistent data.
A Live database is created only when a released version actually uses it.
```

Keep copy concise and aligned with current dashboard tone.

Do not show `D1`, provider IDs, migration internals, database UUIDs, or environment jargon to normal users.

## UX / accessibility
Use existing Vega/shadcn primitives and status treatments. Outcome feedback must be visible inline, not toast-only.

Prove keyboard access, focus management, narrow-screen reflow, light/dark contrast, pending/disabled state, and error recovery.

## Testing
Focused UI/query/BFF tests plus real local browser → dashboard BFF → Platform/PostgreSQL journey.

Prove:
```text
disabled render
one enable request
pending control disabled
success → enabled
response loss → authoritative Project inspection
validation/auth errors inline
enabled view has no duplicate enable/disable action
mobile/focus/light/dark
```

No Cloudflare provider credential is needed because enablement itself is PostgreSQL-only.

## Acceptance criteria
- [ ] Project Settings route exists in selected-Project shell;
- [ ] Settings contains only Database;
- [ ] copy is non-technical and truthful;
- [ ] enable reuses existing BFF/service mutation;
- [ ] unknown response recovers by Project inspection;
- [ ] no provider/D1 jargon or IDs shown;
- [ ] no disable action exists;
- [ ] responsive/accessibility/browser proof passes;
- [ ] full deterministic gate passes.

## Stop condition
Stop when a user can understand and enable the capability. Do not add unrelated Project settings.

## Non-goals
```text
No source editor
No DB console/data browser
No migrations UI
No disable/delete
No auth settings
No custom domains
No lifecycle-settings expansion
```

## Completion report
```text
Route:
Read owner:
Mutation owner:
Copy:
Lost-response recovery:
Accessibility/browser proof:
Tests:
Full gate:
Deviations:
```
