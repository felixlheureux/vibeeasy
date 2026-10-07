# Task 284 — Project Settings Database Control

**Status:** Complete — Project Settings Database control and local acceptance passed.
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
Enabling is permanent.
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

- [x] Project Settings route exists in selected-Project shell;
- [x] Settings contains only Database;
- [x] copy is non-technical and truthful;
- [x] enable reuses existing BFF/service mutation;
- [x] unknown response recovers by Project inspection;
- [x] no provider/D1 jargon or IDs shown;
- [x] no disable action exists;
- [x] responsive/accessibility/browser proof passes;
- [x] full deterministic gate passes.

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


## Implementation and validation — 2026-10-07

- Route: `/projects/:projectId/settings`, within ProjectSelection and contextual
  Overview / Deployments / Settings navigation. Navigation uses existing styled
  links with native link semantics; the Database section is the only setting.
- Read owner: the existing account-scoped Project query, with no additional
  polling/store. Scoped responses reject a mismatched Project ID. Recoverable
  background read failures retain the view and inline retry feedback.
- Mutation owner: ProjectsService via exact same-origin BFF POST
  `/api/projects/:projectId/database/enable` → Platform REST. Empty input,
  canonical selector and dashboard-origin checks run before the Service Binding;
  only the session cookie/empty JSON cross that boundary. Provider headers and
  cookies never return to the browser. BFF disconnects preserve `inspect_first`.
- Copy: Off/On, permanent beta enablement, no immediate Live database, and
  assistant-owned database source. No provider jargon/IDs or disable action.
- Lost-response recovery: one enable request, then fresh Project inspection.
  An authoritative On settles success; Off permits explicit retry; failed
  inspection offers only Check database status. Confirmed cache writes cancel
  stale reads and guard account generation/route teardown. Inline success
  receives focus after the action disappears.
- Accessibility/browser proof: focused real Chromium → BFF → Platform →
  PostgreSQL passed acknowledged and lost-acknowledgement writes, injected
  authorization denial, pending duplicate blocking, keyboard/focus/reload,
  light/dark text and button contrast ≥4.5:1 and 1280/375/320px reflow. Screenshots
  `/private/tmp/vibeeasy-284-*.png` were visually inspected. Exact owned account,
  Workspace and Projects were cleaned; zero checkpoints/provider resources.
  Evidence: `/private/tmp/vibeeasy-284-settings-browser.log`.
- Local prerequisites: applied only existing additive migrations 0013–0015 to
  the persistent local database. No reset, shared development migration or
  deployment. The owned local launcher/listeners were stopped before the gate.
- Tests: dashboard suite 172/172 passed; repository typecheck (11 tasks),
  architecture and documentation checks passed. Full gate evidence follows below.
- Research: current [TanStack Query cancellation guidance](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation)
  and [Cloudflare HTTP Service Bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/)
  / [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
  checked against the existing Query 5.104.0, Router 1.170.41 and Worker boundary.
  No external API/version change.
- Docs impact: control-panel-frontend.md and testing.md describe the narrow
  setting, scoped recovery and actual validation commands.

First-failure evidence is retained in `/private/tmp/vibeeasy-284-*.log`.
An attempted Base UI non-native-button composition changed link roles; native
styled links corrected it and all affected navigation tests passed. Browser
fixture corrections removed a tsx-only nested-function serialization helper,
used actual Tab focus modality, and awaited the intentionally retained Account
menu becoming hidden before resizing. Mutation fixtures are separate from the
read pagination fixtures because enablement intentionally updates Project
activity. The broad smoke also intermittently failed its pre-existing Account
Escape-focus assertion before reaching Settings (final2/final8 logs); no cause
claim, timeout increase, retry, suite weakening or shell change was made. The
focused runner executes the same Settings assertions with independently owned
real auth/database fixtures, and passed. Task 285 retains optional-database
Sandbox/production end-to-end acceptance.


Full deterministic gate: all 27 tasks passed, with 1,718 tests on the first full
run (`/private/tmp/vibeeasy-284-check.log`). The final access-loss regression
passed in the 172-test dashboard suite; the explicit browser acceptance is also
included in repository tooling typecheck. The final unchanged repository gate passed all 27 tasks and 1,719 tests
(`/private/tmp/vibeeasy-284-check-final.log`). No deployment; Task 285 is next.


Post-acceptance cleanup inspection found zero owned Database Settings users and
zero Database fixture Projects in persistent local PostgreSQL. Local Worker and
dashboard listeners were absent before the deterministic gate. The final
172-test dashboard suite includes recovery discovering revoked access and hiding
retained Project data/actions. No unrelated pending notes/parent-plan edits were
reverted.
