# Task 33 — Closed-Beta Human Control Panel — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 33 combined auth/session integration, Project discovery/create, Project overview, live preview, deployment history/action, lifecycle settings, error/recovery UX, and deployed smoke acceptance. Those are separate executable UI slices.

## Goal

Provide the minimum human oversight surface needed to authenticate, find/open Projects, understand development/production state, open preview, deploy, and perform safe lifecycle/recovery actions during closed beta.

## Locked product invariants

```text
- Auth Worker remains the Better Auth human identity/session owner;
- platform Worker/application services remain product authorization/business-logic owner;
- no second auth/session system;
- control panel consumes the final researched Task-46/99 human identity boundary; browser convenience may not weaken auth topology;
- `dash.vibeeasy.dev` is the single canonical deployed human control-panel origin; do not create a separate dev-dashboard hostname for environment selection;
- until production infrastructure is ready, `dash.vibeeasy.dev` intentionally connects to development Auth/Platform services through explicit server-side configuration; later cutover preserves the hostname and swaps the upstream environment;
- do not solve cross-origin auth by broadening the human session cookie to `.vibeeasy.dev` or another parent scope that includes untrusted generated preview hosts;
- long-lived session/bearer credentials are not stored in localStorage/sessionStorage/IndexedDB merely to make API calls easier;
- platform independently verifies product requests server-side; frontend session state is not authorization;
- trusted Origins/CORS/cookie scope are explicit and minimal;
- if the control panel needs a narrow same-origin BFF/handoff to preserve HttpOnly host-scoped credentials, it remains an adapter rather than a second product service and the browser cannot forge its internal assertion;
- no provider credentials/provider IDs/internal runtime IDs are exposed to browser UI;
- UI does not duplicate Projects/Workspace/Deployment business rules or product state machines;
- server responses/errors are consumed through canonical runtime-validated public contracts;
- list/history/search pagination uses server cursor/keyset semantics; UI does not recreate OFFSET pagination;
- unknown mutation responses trigger authoritative refetch/recovery, never automatic duplicate POST loops;
- live preview uses the same canonical per-Project origin/bootstrap path as agents;
- tokenized preview bootstrap capability is fetched on demand, never persisted in browser storage/query persistence/analytics, and the generated application opens isolated from the control-panel window;
- provider-neutral deployment state + `current`/active product fields drive UI; latest timestamp is not production truth;
- UI polling/refetch loops are bounded/cancellable and stop on navigation/logout/terminal state;
- normal users see safe product errors/recovery actions through a closed mapping of canonical error/next_action values, never raw stack/provider payloads or arbitrary executable recovery instructions;
- auth/user switch clears user-scoped cache/error/recovery state;
- control panel is human oversight, not browser IDE/terminal/Monaco or AI chat;
- zero-Project state is intentional beginner onboarding, not a blank list;
- primary first/new-Project path teaches the user to connect an AI assistant and ask it to build; do not front-load framework/database/runtime choices;
- technical MCP/OAuth/runtime details use progressive disclosure and are not required knowledge for the beginner path;
- Getting started / How to use VibeEasy remains discoverable after Projects exist;
- client connection/completion status is shown only when authoritative evidence exists;
- client-specific ChatGPT/Claude/Gemini setup instructions are revalidated against current official documentation rather than fossilized UI paths;
- no team/org administration for beta.
```

## Frontend implementation direction

The authoritative frontend architecture is [`../docs/control-panel-frontend.md`](../docs/control-panel-frontend.md).

Canonical human-facing origin:

```text
https://dash.vibeeasy.dev
```

There is no separate development dashboard. For the current pre-production/beta stage, the canonical dashboard connects to development Auth/Platform infrastructure. Production cutover later changes its upstream bindings/configuration while preserving the same dashboard URL.

The beta control panel is a React + TypeScript + Vite SPA on the current Cloudflare Vite/Static Assets path.

Canonical core stack:

~~~text
React + Vite + TypeScript
TanStack Router
TanStack Query
TanStack Form
Zod + @vibeeasy/contracts
Zustand for client-only UI state
Tailwind + shadcn/ui
Lucide + Sonner
date-fns
react-error-boundary
Vitest + Testing Library + MSW + Playwright
~~~

Do not introduce SSR/full-stack framework machinery merely for routing/auth convenience. The frontend architecture doc also owns the approved optional dependency catalog so later agents can add an established package when a real feature requires it instead of inventing a competing library.

## Executable child tasks

1. [`99-control-panel-authenticated-shell.md`](99-control-panel-authenticated-shell.md) — minimal production-shaped shell + secure Auth Worker human session → platform REST identity path without broad-domain cookies/JS token storage.
2. [`100-control-panel-projects-page.md`](100-control-panel-projects-page.md) — typed/race-safe recent list/search/create/open Projects with server-state authority and lost-response recovery.
3. [`157-beginner-first-project-onboarding-and-persistent-help.md`](157-beginner-first-project-onboarding-and-persistent-help.md) — zero-Project beginner journey, client-specific AI connection guidance, AI-first new-Project flow, and persistent Getting started help.
4. [`101-control-panel-project-overview-and-preview.md`](101-control-panel-project-overview-and-preview.md) — authoritative development/production summary + ephemeral canonical preview-open capability.
5. [`102-control-panel-deployments.md`](102-control-panel-deployments.md) — bounded keyset history/status + non-auto-retried deploy action + cancellable polling.
6. [`103-control-panel-lifecycle-and-recovery.md`](103-control-panel-lifecycle-and-recovery.md) — server-confirmed lifecycle + closed canonical recovery mapping + deployed beta-like smoke.

## Parent completion condition

Task 33 is complete when Tasks 99–103 and Task 157 are complete and the deployed control-panel smoke proves the minimum human oversight loop without introducing a second business/auth implementation, broad preview-visible auth credential, or client-side product state machine.

Do not implement this parent directly.