# Task 269 — Closed-Beta Dashboard UX Acceptance

**Status:** Complete — deterministic, local Chromium and hosted development acceptance passed; deployed to development on 2026-10-06.

**Priority:** P0 — closed-beta human-control-plane release gate.

**Basis:** [Dashboard UI/UX Foundation discussion](../discussions/dashboard-ui-ux-foundation.md)

**Depends on:** Tasks 261–268 complete.

**Successor:** [273 — App Starter Visual UI Foundation](273-app-starter-visual-ui-foundation.md), following the Task 272 starter plan and the queue's required order before the late API audit and Sentry.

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

- [x] global, Project and account navigation are coherent and discoverable;
- [x] first-time users can find Guide/setup without manual instruction;
- [x] returning users understand Working/Private vs Live/Public;
- [x] only Live exposes a shareable URL;
- [x] Account/Appearance/Security basics are discoverable and truthful;
- [x] important actions/states provide inline feedback;
- [x] loading/empty/error/unknown states never fabricate truth;
- [x] desktop/mobile/light/dark/keyboard evidence passes;
- [x] no fake post-beta features or raw internals appear;
- [x] full deterministic gate passes.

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

## Acceptance evidence — 2026-10-06

Integrated UX findings: Working inspection disabled its refresh action without local
Refreshing feedback; Account settings selection relied on its surface color;
release guidance exposed checkpoint terminology. Narrow reading/form pages and
wide Project pages had inconsistent centering. The operator explicitly selected
centered content beneath the top navigation. Browser acceptance also caught menu
focus-return failures and a late popup-close route-focus handoff that could
interrupt the next keyboard action.

Changes made: Centered shared navigation/page-context/content canvas capped at
80rem; centered narrower Guide/onboarding/settings regions; Project/app surfaces
use the shared wide canvas. Selected settings have a visible underline. Working
refresh changes its label and announces inspection inline without changing readiness.
Release guidance uses saved work/release language. The retained Account menu
targets its current trigger for Escape return; delayed popup closure focuses the
route only when focus remains in the closing popup/trigger or falls to the body,
preserving a newly focused page control. No backend/product/runtime/MCP semantics
or dependencies changed.

Navigation evidence: Projects/Guide and Account/Security/Appearance/Sign out are
visible named destinations. Desktop and the same mobile navigation are keyboard
accessible; menu Escape returns focus, route selection focuses content, and Project
Overview/Deployments and Working/Live retain their current-state cues. The existing
full journey passed again after the popup handoff correction.

Guide evidence: Both empty-account and Guide setup entries exercise all four
assistant choices, connection/starter copy feedback, keyboard disclosures and
clipboard values. Continue an existing Project copies the canonical plain-language
recipe in all four matrix cases. Clipboard denial and local error feedback remain
covered by focused UI tests; no assistant-connection success is inferred.

Working/Live evidence: Actual local authenticated DB observation remains warm-only.
Owned HTTP presentation fixtures cover resting/starting/connecting/ready/unavailable,
private embedded/full-size viewing, HTTP 503 load/recovery and retained capability/frame.
PostgreSQL release fixtures cover unpublished/confirmed Live, exact public URL copying,
running/reconciling/failed next updates, history/detail and adaptive observation without
replacing current Live. These fixtures create no production provider resources and are
not hosted release/build or physical-mobile proof. Working exposes no visible share URL.

Account/Security evidence: Actual dashboard→BFF→Platform→Auth→PostgreSQL acceptance
passed email-only no-store reads, password rotation, current-session continuity,
peer revocation, rejected credentials and lost acknowledgements after real mutations.
Unknown password/revocation outcomes remain inline and are not automatically replayed.

Feedback/error evidence: Existing focused regressions retain loading/empty/error
separation, failed reads without fabricated Ready/Live, safe expired-session recovery,
Guide clipboard denial and security known/unknown outcomes. The added controlled
in-flight Working read proves disabled Refreshing feedback, retained resting state,
no Ready claim, no capability issuance and normal settlement.

| Evidence matrix | Scope | Result |
| --- | --- | --- |
| 1440px light | Eight main routes; confirmed Live/history/detail | Passed |
| 1280px dark | Eight main routes; confirmed Live/history/detail | Passed |
| 375px light | Eight main routes; menus/reflow; Live/history/detail | Passed |
| 375px dark | Eight main routes; menus/reflow; Live/history/detail | Passed |
| Keyboard | Named navigation, recipe copying, forms, focus/menus/table regions | Passed |
| Logout/account replacement | Real A→logout→B sessions and private data teardown | Passed |

Desktop/mobile/light/dark evidence: `tests/local/dashboard-ux-acceptance.ts` is
part of the existing smoke, with assertions for one main/primary heading, named
navigation, settings underlines, centered/bounded canvas, private/unpublished truth,
clipboard feedback and no page overflow. Reviewed `/tmp/task269-{guide,account,working}-1440-light.png`
and `/tmp/task269-working-375-dark.png`; the existing viewport/theme release fixture
now includes 1440 light and 1280 dark. The shared CSS contrast proof still passes
text ≥4.5:1 and semantic border/fill ≥3:1; 640px zoom-equivalent and 320px history
stress remain in the full local journey. Screenshots support the assertions.

Privacy/session-isolation evidence: The actual local journey and focused scoped
Query tests retain no-store Account, no email/capabilities/passwords in storage,
no cross-account rendering, transient Form fields, no private Working capability
in visible copy, and no provider fields in public release data. Email is unchanged
in the private Account boundary and never added to generic reporting context.

Tests: Dashboard 160/160; dashboard typecheck/build; tooling typecheck;
architecture and docs checks; `git diff --check`; full local browser journey all
passed. Final browser evidence: `/tmp/task269-browser-settled-focus.log`.
Final `corepack pnpm check` passed all 26 tasks and 1,659 tests with cache disabled,
including starter live-D1, builds/typechecks, architecture, docs, lint, config and
Sandbox parity. Evidence: `/tmp/task269-check-final.log`.

Development deployment: `corepack pnpm deploy:development` completed successfully
under the operator's explicit deploy instruction. The tested working tree was built
and published through the existing deployment composition; no infrastructure apply,
database reset or customer-application publication was performed. Evidence:
`/tmp/task269-deploy.log`. Cloudflare publication versions:

| Worker | Version ID |
| --- | --- |
| Auth `auth-dev` | `5400fa19-40b9-4b44-b22f-624e1c3f1c88` |
| Platform `api-dev` | `d032f09d-cac3-4e3a-b30c-ba9166294888` |
| Dispatch `vibeeasy-dispatch` | `cfc41056-037a-4f48-bb3b-b1ea7ec75155` |
| Preview `sandbox-dev` | `59be63e4-6658-44fe-a2b9-25968d5c9633` |
| Dashboard `dash-dev` | `59f3ec72-65ec-4a98-ae25-d6704f821c1d` |

Hosted acceptance: `corepack pnpm test:cloud tests/cloud/control-panel.cloud.test.ts`
passed its real-cloud preflight and 1/1 Chromium journey at
[the development dashboard](https://dash.vibeeasy.dev). Auth/Platform ready endpoints
reported checkout release `c5dde88b21b3afbcc2258ee75668db22790b6a9e` and contract
version 1; that identifies the checkout HEAD, while the published task changes are
in the tested working tree and the version IDs above. The existing disposable-account
journey and cleanup passed, including session/BFF navigation and Appearance. Added
1920px Guide/Account/Security checks passed centered layout, no-store exact email-only
Account, blank password fields, session controls, selected settings and no overflow.
Reviewed `/tmp/task269-hosted-guide-1920.png` and
`/tmp/task269-hosted-security-1920.png`. Evidence: `/tmp/task269-hosted.log`.
Hosted wide-screen presentation proof does not repeat physical Sandbox recovery or
production release acceptance.

The first full gate passed all 1,659 tests and 25/26 tasks, then its starter
live-D1 seed returned 404: the owned dashboard Vite listener survived launcher
shutdown on port 5173. Process start times/ancestry identified this run's Auth,
Platform, dashboard and DB-log-follower groups; those exact groups were terminated
and the dashboard listener was confirmed absent. The unchanged final full gate
passed after that owned cleanup. Evidence: `/tmp/task269-check.log`.

First-failure evidence: A sandboxed launcher could not inspect sockets; authorized
local runtime access was used. The first browser invocation preceded server readiness
and failed connection; subsequent runs observed readiness first. Earlier runs caught
5-second Account Escape/route-focus failures; a fresh unchanged baseline passed once,
so it was not treated as proof of a cause. The later handoff correction preserves
newly moved focus instead of unconditionally refocusing content after animations.
The new matrix initially used an ambiguous Working-region locator, corrected to its
exact accessible name. A temporary widened settings experiment failed the existing
compact-width assertion; the operator's centered decision retains the original
compact settings bound. Evidence remains in `/tmp/task269-browser-{baseline,audit,audit-repeat,final,focus,final2,centered}.log`.
No test/runtime timeout, retry policy, worker cap or scheduling setting changed.

Research: Checked current [Base UI Menu focus API](https://base-ui.com/react/components/menu)
and [release guidance](https://base-ui.com/react/overview/releases) against pinned
Base UI 1.8.0 MenuPopup/FloatingFocusManager source. The documented `finalFocus`
element callback is used within the existing primitive. Checked current
[Wrangler deployment commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/)
and [Cloudflare Vite build/deploy guidance](https://developers.cloudflare.com/workers/vite-plugin/get-started/)
against repository deployment composition and pinned Wrangler 4.147.0. No upstream
mechanism, package version or provider guarantee was changed.

Docs impact: Updated `docs/control-panel-frontend.md` for centered layout, selected
settings, inline inspection feedback and popup focus lifetime; `docs/testing.md`
for the integrated local matrix and explicit hosted wide-screen route proof.

Accepted limitations: Chromium responsive/keyboard engineering acceptance does not
claim a human usability study, physical-device coverage or universal runtime-flake
closure. Existing local HMR and hosted preview/production acceptance remain the
separately completed owning tasks; this presentation task does not repeat those
provider effects. No new missing product capability was discovered.

Follow-ups split out: None. Task 273 is next under the queue's starter-foundation
order; the original Task 111 successor pointer was updated to match it. Sentry and
post-beta capabilities were not added.
