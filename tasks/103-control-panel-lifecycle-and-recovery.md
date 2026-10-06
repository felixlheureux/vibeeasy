# Task 103 — Control Panel Lifecycle and Recovery UX

**Status:** Superseded before implementation — removed from Phase K by human direction on 2026-10-06.

<<<<<<< HEAD
**Status:** Queued — next after Task 256’s completed live-refresh scope. Retry/cancel controls were explicitly deferred by the user on 2026-10-06 and do not block Settings.
=======
>>>>>>> ed1300a5c7516189655c7a70af7794de7609684a
**Priority:** P0

**Parent:** [33 — Closed-Beta Human Control Panel](33-control-panel-mvp.md)

## Decision

Do not execute this task.

The prior version expanded Phase K into Project lifecycle/recovery product features such as:

~~~text
rename
archive
reopen
Project Settings
generic recovery-action mapping
~~~

Those features were not part of the requested Phase-K UI/UX work and are explicitly removed from the current control-panel scope.

Existing backend lifecycle capabilities, including Task 63, remain unchanged. This supersession does **not** remove or redesign backend semantics; it only prevents the control-panel plan from inventing a UI surface for them.

## Current Phase-K scope

After the in-flight Task 256 completes, continue directly to:

[257 — Phase K Project Workspace UX Coherence and Acceptance](257-phase-k-project-workspace-ux-coherence.md)

Task 257 is presentation/accessibility work over the existing Overview and Deployments surfaces only.

## Non-goals

~~~text
No Settings route
No rename UI
No archive UI
No reopen UI
No delete/purge UI
No generic recovery framework
No new lifecycle mutations
No provider-management UI
~~~

Keep this file as historical evidence of the removed proposal. Do not re-add any of the above to Phase K without an explicit new human request.
