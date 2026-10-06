# Task 262 — Project Overview Working/Live Product Model

**Status:** Queued — execute after Task 261.

**Priority:** P0

**Depends on:** [261 — Secure Embedded Working-App Viewer](261-secure-embedded-working-app-viewer.md), completed production observation Task 102, and completed Phase-K coherence Task 257.

**Successor:** [263 — Working-App Startup and Automatic Recovery UX](263-working-app-startup-and-recovery-ux.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    redesign Project Overview around one non-technical "Your app" model
    with a private Working version and a public Live version
[x] frontend information architecture/presentation only
[x] one Router-owned Working/Live view state
[x] one embedded working viewer from Task 261
[x] one existing production summary/public URL
[x] <=3 milestones
[x] no backend deployment/runtime redesign
~~~

Mandatory split if implementation starts changing deployment semantics, preview security, automatic readiness polling, production routing, or custom domains.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative Project Overview

Current Project Overview is a two-column Development + Production page beneath the existing Overview / Deployments navigation.

The Development surface currently exposes Ready/Asleep/Stopped and Open Preview. The Production surface exposes Current production, Desired release, Latest release and Open production.

Those terms remain useful internally and on the advanced Deployments screen, but they are the wrong primary mental model for non-technical users.

## B. Product model — locked

~~~text
Your app

Working · Private
= the version being built right now
= available only while development is running
= updated by the connected assistant
= not a stable/shareable URL

Live · Public
= the confirmed published version
= stable/public URL
= safe surface to open/copy/share
~~~

Do not ask the Project Overview user to understand preview, development environment, production environment, deployment routing, checkpoint, Sandbox or HMR.

Those terms may remain in advanced technical documentation and the Deployments subsection where genuinely useful.

## C. Information architecture

Target:

~~~text
Project identity / Project navigation

Your app
[ Working · Private ] [ Live · Public ]

selected app surface:
Working → Task-261 embedded WorkingAppViewer
Live    → public-state presentation
~~~

Working/Live selection is meaningful browser state and must use TanStack Router URL/search state, not component-local Tabs state.

Preferred shape:

~~~text
/projects/:projectId?app=working
/projects/:projectId?app=live
~~~

Default to Working. Do not auto-switch because server state changes.

## D. Working view

Working uses the embedded viewer from Task 261.

Show:

~~~text
Working
Private
<embedded app canvas>
Changes appear here while your assistant works.
~~~

Do not show the raw preview URL, Copy link, Share link, Production, Development or Open Preview.

A secondary Open full size action is allowed only if it opens a dashboard-owned route:

~~~text
/projects/:projectId/app
~~~

That route remains authenticated, shows Project identity plus Working · Private, hosts the same viewer, and never displays/copies the raw preview capability.

## E. Live view

Live consumes Task-96/102 production truth.

No current release:

~~~text
Live
Not published yet
Your working app is private. When a release is ready, your live app will appear here.
~~~

Current release:

~~~text
Live · Public
<stable public URL>
[ Open live app ]
[ Copy live link ]
~~~

Only Live exposes copy/share affordance.

If current A is live while desired B is running, A remains the Live app and B is subordinate Updating state. If B fails, A remains Live and the failure may link to Deployments detail.

Never infer Live from latest release ordering.

## F. Deployments remains advanced history

Keep Overview / Deployments navigation.

Deployments may continue using release/deployment terminology and detailed history. Do not rebuild that screen here.

Overview should link to Deployments for detailed failures/reconciliation rather than duplicating six-step internals.

## G. Terminology

Preferred on Overview/full-size Working route:

~~~text
Your app
Working
Private
Live
Public
Updating
Open full size
Open live app
Copy live link
~~~

Avoid Preview, Development, Production, Environment, Sandbox, Checkpoint, Deployment ID, HMR and Route on the primary app surface.

Exception: top-level Deployments navigation remains.

## H. State ownership

~~~text
Working/Live selection → TanStack Router
workspace/readiness → existing scoped Query owner
production/current/desired/latest → productionQuery
iframe capability → Task-261 transient local state only
copy feedback → component-local React state
no server data in Zustand
~~~

## I. Accessibility / responsive model

Selector has visible labels, selected state beyond color, keyboard access and back/forward semantics.

Desktop gives the viewer visual priority. Mobile keeps selector/viewer/actions within viewport, wraps Live URL safely and has no page-level horizontal overflow.

Full-size Working route keeps enough VibeEasy chrome to communicate Private status; it is not a raw iframe-only page.

## J. Research basis

Current v0 product/docs keep the working app inside the builder and make Publish the operation that creates/updates the real live URL.

References:
- https://api2.v0.dev/docs/quickstart
- https://api2.v0.dev/docs/sandbox
- https://vercel.com/academy/v0-foundations/publish-and-customize-your-domain

VibeEasy intentionally simplifies the vocabulary further to Working/Private versus Live/Public.
