# Task 33 — Closed-Beta Human Control Panel — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 33 combined auth/session integration, project discovery/create, project overview, live preview, deployment history/action, lifecycle settings, error/recovery UX, and deployed smoke acceptance. Those are separate executable UI slices.

## Goal

Provide the minimum human oversight surface needed to authenticate, find/open projects, understand development/production state, open preview, deploy, and perform safe lifecycle/recovery actions during closed beta.

## Locked product invariants

```text
- Auth Worker remains the Better Auth human identity/session owner;
- platform Worker/application services remain product authorization/business-logic owner;
- no second auth/session system;
- control panel consumes the supported Task-46 cross-origin/session identity boundary;
- no provider credentials/provider IDs/internal runtime IDs are exposed to browser UI;
- UI does not duplicate Apps/Workspace/Deployment business rules;
- live preview uses the same canonical preview path as agents;
- provider-neutral deployment state drives UI;
- normal users see safe product errors/recovery actions, never stack/provider payloads;
- control panel is human oversight, not browser IDE/terminal/Monaco or AI chat;
- no team/org administration for beta.
```

## Executable child tasks

1. [`99-control-panel-authenticated-shell.md`](99-control-panel-authenticated-shell.md) — minimal shell + Auth Worker sign-in/session → platform REST identity path.
2. [`100-control-panel-projects-page.md`](100-control-panel-projects-page.md) — recent list/search/create/open projects.
3. [`101-control-panel-project-overview-and-preview.md`](101-control-panel-project-overview-and-preview.md) — development/production summary + canonical live preview action.
4. [`102-control-panel-deployments.md`](102-control-panel-deployments.md) — bounded deployment history/status + deploy action.
5. [`103-control-panel-lifecycle-and-recovery.md`](103-control-panel-lifecycle-and-recovery.md) — rename/archive/recovery UX + deployed beta-like smoke.

## Parent completion condition

Task 33 is complete when Tasks 99–103 are complete and the deployed control-panel smoke proves the minimum human oversight loop without introducing a second business/auth implementation.

Do not implement this parent directly.