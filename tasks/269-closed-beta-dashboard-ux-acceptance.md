# Task 269 — Closed-Beta Dashboard UX Acceptance

**Status:** Queued — execute after Task 268.

**Priority:** P0 — closed-beta human-control-plane release gate.

**Basis:** [Dashboard UI/UX Foundation discussion](../discussions/dashboard-ui-ux-foundation.md)

**Depends on:** Tasks 261–268 complete.

**Successor:** [111 — Auth + Platform Sentry Defect Capture and Source Maps](111-sentry-defect-capture-and-source-maps.md).

## Task-size gate — must pass before implementation

~~~text
[x] one outcome: prove the completed beta dashboard is coherent, discoverable, compact, accessible and understandable to a non-technical user
[x] acceptance/polish only
[x] no new backend/product semantics
[x] one browser journey matrix
[x] <=3 milestones
~~~

If a missing product capability is discovered, create a separate task instead of expanding this one.

---

# Engineering-quality gate

## A. Expected final dashboard

~~~text
Global
→ Projects
→ Guide
→ account menu
   → Account
   → Security
   → Appearance
   → Sign out

Project
→ Overview
→ Deployments
→ Your app
   → Working · Private
   → Live · Public

Guide
→ assistant setup
→ prompt recipes
→ Working/Live help

Account
→ email
→ Appearance
→ Security

Security
→ change password
→ sign out other sessions
~~~

This task audits the integrated result; it does not redesign those domains.

## B. Required beta journeys

### First-time user

~~~text
sign in
→ empty Projects state
→ find Guide
→ choose assistant
→ copy connection URL
→ copy starter prompt
→ understand that the assistant creates the Project
~~~

### Returning user

~~~text
Projects
→ open Project
→ Working is the default app view
→ Private meaning is clear
→ resting/starting/connecting/ready feedback is understandable
→ raw preview URL never appears
~~~

### Live/shareable app

~~~text
Live view
→ current public URL clearly Live/Public
→ open/copy live link
→ current Live remains visibly safe while a newer update runs/fails
→ Deployments provides details
~~~

### Resume in another chat

~~~text
Guide
→ Continue existing Project recipe
→ copy prompt
→ no MCP/tool jargon
~~~

### Account/security

~~~text
account menu
→ Account email
→ Appearance
→ Security
→ change password
→ sign out other sessions
→ sign out
~~~

## C. Discoverability / language

A new user must find Projects, Guide, Working, Live, Deployments, Account, Security, Appearance and Sign out without hidden hover-only affordances.

Prefer:

~~~text
Project
Your app
Working
Private
Live
Public
Guide
Account
Security
Appearance
Deployments
~~~

Avoid normal-user copy containing MCP, Sandbox, checkpoint, HMR, Worker, Workflow, D1, KV, provider IDs, preview tokens, development environment or production environment.

Deployments detail may retain release/deployment terminology where useful.

## D. Feedback / affordance

Important truth is inline, not toast-only.

Prove:

~~~text
Copy → local Copied feedback
Refresh → Refreshing
Working startup → in-canvas status
password change → inline success/error/unknown
session revocation → inline success/unknown
failed Live update → current Live safety explained
expired session → clear sign-in recovery
~~~

Disabled actions explain why when the reason is not obvious.

## E. Visual direction

Target:

~~~text
modern
compact
quiet
Cloudflare-like density
consistent Vega/shadcn primitives
main content dominant
minimal decorative chrome
~~~

Correct concrete problems such as oversized headings, excess padding, giant settings cards, nested card clutter, inconsistent spacing/radii, weak selected state, overflow, undersized Working viewer, or wasted settings space.

Do not replace the design system.

## F. Accessibility / responsive proof

~~~text
logical heading hierarchy
named global and Project navigation
selected/current state beyond color
visible focus
keyboard-complete menus/forms/navigation
focus restoration for menus/dialogs
form labels/errors/status announcements
status meaning independent of color
375px reflow without page overflow
light/dark contrast
~~~

## G. Truth/privacy states

Audit:

~~~text
Projects loading/empty
Project loading
Working resting/starting/connecting/ready/unavailable
Live not published/updating/failed-next-release
Deployments empty/history/detail
Guide copy failure
Account loading/error
Security known failure/unknown outcome
expired session
~~~

Confirm:

~~~text
no skeleton implies Ready/Live
no signed Working capability in visible UI/storage
no raw provider/internal IDs
no password outside Form lifecycle
no email in generic telemetry/Sentry user context
no stale cross-account rendering
~~~

---

# Prohibited shortcuts

Do not add fake metrics/activity/settings, Coming-soon nav items, new product capabilities, a separate mobile information architecture, or post-beta features such as 2FA/billing/teams/domains.

---

## Goal

Prove the closed-beta dashboard behaves like one intentional non-technical product with discoverable navigation, clear Working/Live ownership, useful guidance, basic account/security controls, strong feedback and compact accessible design.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
discussions/dashboard-ui-ux-foundation.md
tasks/CLOSED_BETA.md
tasks/261–268 completion evidence
current control-panel routes/features
~~~

## Locked decisions

~~~text
no global sidebar
desktop nav = Projects + Guide + account menu
Project model = Working/Private vs Live/Public
Guide = ongoing usage help
beta Account = email + Appearance
beta Security = password + sign out other sessions
no 2FA/email/profile expansion
compact Cloudflare-like design
no new product capability in acceptance
~~~

## Scope

Only small presentation/copy/layout/accessibility corrections supported by the integrated review, focused regressions, browser acceptance assertions and final frontend guidance.

Do not change backend product semantics, auth capabilities, deployment/runtime protocols, MCP contracts or Sentry.

# Engineering proof obligations

Produce an evidence matrix covering at least:

~~~text
desktop 1440px light
desktop 1280px dark
mobile 375px light
mobile 375px dark
keyboard-only core journey
logout/account-replacement private-state teardown
~~~

Screenshots may support visual review but cannot be the only correctness evidence.

## Implementation playbook

### Milestone 1 — integrated audit
Run the completed dashboard as a user and record concrete discoverability/hierarchy/feedback defects.

### Milestone 2 — narrow coherence fixes
Fix only presentation/accessibility/copy issues. Split missing capabilities.

### Milestone 3 — beta browser acceptance
Run final local/development desktop/mobile/light/dark/keyboard evidence.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

# Acceptance criteria

- [ ] global, Project and account navigation are coherent and discoverable;
- [ ] first-time users can find Guide/setup without manual instruction;
- [ ] returning users understand Working/Private vs Live/Public;
- [ ] only Live exposes a shareable URL;
- [ ] Account/Appearance/Security basics are discoverable and truthful;
- [ ] important actions/states provide inline feedback;
- [ ] loading/empty/error/unknown states never fabricate truth;
- [ ] desktop/mobile/light/dark/keyboard evidence passes;
- [ ] no fake post-beta features or raw internals appear;
- [ ] full deterministic gate passes.

# Stop condition

Stop when the existing beta dashboard feels like one intentional product. New capabilities become separate tasks.

# Non-goals

~~~text
No 2FA
No billing
No teams
No custom domains
No activity feed
No command palette
No global search
No embedded AI chat
No observability console
~~~

# Completion report

Append:

~~~text
Integrated UX findings:
Changes made:
Navigation evidence:
Guide evidence:
Working/Live evidence:
Account/Security evidence:
Feedback/error evidence:
Desktop/mobile/light/dark evidence:
Keyboard/accessibility evidence:
Privacy/session-isolation evidence:
Tests:
Hosted evidence if run:
Docs impact:
Accepted limitations:
Follow-ups split out:
~~~
