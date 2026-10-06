# Task 265 — Compact Top Navigation Dashboard Shell

**Status:** Queued — execute after Task 264.

**Priority:** P0 — closed-beta dashboard foundation.

**Basis:** [Dashboard UI/UX Foundation discussion](../discussions/dashboard-ui-ux-foundation.md)

**Depends on:** [264 — Working-App HMR Status Bridge](264-working-app-hmr-status-bridge.md) and completed Phase-K dashboard shell work.

**Successor:** [266 — Ongoing Guide and Prompt Recipes](266-dashboard-guide-and-prompt-recipes.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    replace the low-density global sidebar with one compact, accessible top navigation shell

[x] one global shell/navigation boundary
[x] one responsive mobile collapse
[x] no product feature additions
[x] <=3 milestones
[x] one reviewable frontend PR
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current authenticated shell:

~~~text
DashboardLayout
→ DashboardShell
→ AppSidebar
   → Projects
   → Getting started
   → Appearance
   → Sign out
→ SiteHeader
→ page content
~~~

Primary files:

~~~text
apps/control-panel/src/app/dashboard-layout.tsx
apps/control-panel/src/components/shell/dashboard-shell.tsx
apps/control-panel/src/components/shell/app-sidebar.tsx
apps/control-panel/src/components/shell/site-header.tsx
apps/control-panel/src/components/shell/theme-choice.tsx
apps/control-panel/src/routes/_dashboard.tsx
~~~

The sidebar currently spends permanent desktop width on two global destinations.

Project-specific navigation remains owned by the existing Project-selection/header composition and is not global shell navigation.

## B. Product/navigation model — locked

Desktop global navigation:

~~~text
VibeEasy
Projects
Guide
                              [account menu]
~~~

Rules:

~~~text
Projects and Guide are visible primary links on desktop
Projects is the signed-in home destination
no separate Home item
Project-level Overview/Deployments stay inside the Project header
account/security/settings links do not become primary nav items
no Activity/Usage/Billing/Teams/Integrations placeholders
~~~

Do not hide Projects/Guide inside one generic desktop dropdown.

## C. Account-menu scope in this task

The account menu may contain only functionality that already exists when Task 265 executes:

~~~text
signed-in account/email identity if currently available safely
Appearance shortcut/control
Sign out
~~~

Tasks 267–268 add Account/Security destinations later.

Do not add dead links to routes that do not exist yet.

## D. Responsive behavior

Desktop:

~~~text
single compact top bar
brand left
Projects / Guide directly visible
account menu right
main content uses reclaimed sidebar width
~~~

Mobile:

~~~text
brand remains visible
Projects / Guide collapse into one accessible menu/sheet
account controls remain discoverable
same labels/order/routes as desktop
no second mobile information architecture
~~~

Use existing shadcn primitives. Acquire one missing menu primitive through the documented shadcn CLI only if needed.

## E. Visual direction

Preserve the current Vega/shadcn design language and brand.

Target:

~~~text
compact
quiet
Cloudflare-like density
clear active state
subtle border/separator
no oversized nav controls
no giant top padding
content gets horizontal priority
~~~

Suggested dimensions are guidance, not immutable values:

~~~text
header around 48–56px
normal nav controls around 32–36px
page titles remain product-scale, not hero-scale
~~~

Do not copy Cloudflare pixel-for-pixel.

## F. Accessibility / navigation

Prove:

~~~text
semantic nav with accessible name
current route visible beyond color
aria-current on active link
keyboard access to all links/menu
visible focus
Escape closes mobile/account menus
focus returns to trigger
deep links/back-forward unchanged
route-change focus behavior preserved
~~~

Use link semantics for navigation rather than imperative buttons when a Link is appropriate.

## G. State ownership

~~~text
route selection → TanStack Router
mobile/account menu open state → component-local/shadcn state
theme → existing next-themes owner
session → existing Query/auth shell
~~~

No navigation state in Zustand.

---

# Prohibited shortcuts

Do not:

~~~text
keep sidebar hidden with CSS while retaining duplicate navigation
add a generic Dashboard dropdown on desktop
add placeholder nav items
move Project Overview/Deployments into global nav
change auth/session behavior
change brand/preset
add command palette
add global search
invent Account/Security routes
duplicate desktop/mobile navigation trees with different semantics
~~~

---

## Goal

Replace the persistent global sidebar with a compact top navigation that exposes Projects and Guide directly, preserves account/theme/sign-out access, and gives Project content more space.

## Why now

The dashboard has only two meaningful global destinations. The embedded Working app benefits directly from reclaimed horizontal space, and the beta should establish its navigation foundation before Account/Guide surfaces grow.

## Required context

Read:

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
discussions/dashboard-ui-ux-foundation.md
tasks/CLOSED_BETA.md
apps/control-panel/src/app/dashboard-layout.tsx
apps/control-panel/src/components/shell/**
apps/control-panel/src/routes/_dashboard.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
~~~

## Locked decisions

~~~text
desktop = visible Projects + Guide
mobile = collapsed equivalent navigation
no global sidebar
account menu owns utilities
Project tabs remain contextual
existing Vega/shadcn design remains
~~~

## Scope

### Expected to change

~~~text
dashboard shell/layout
site header
sidebar removal/replacement
mobile global navigation
account-menu composition using existing actions
shell tests
~~~

### May change if required

~~~text
one missing shadcn menu primitive
shared shell spacing tokens/classes
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
Project feature behavior
Working/Live viewer
Guide content itself
Account/Security feature semantics
auth backend
~~~

# Engineering proof obligations

Prove:

~~~text
desktop Projects page
→ no sidebar
→ Projects/Guide visible
→ active Projects state clear

desktop Guide
→ active Guide state clear

Project page
→ global nav + contextual Project nav visually distinct
→ embedded app gains useful width

mobile 375px
→ no overflow
→ Projects/Guide reachable in one menu
→ account/sign-out reachable

keyboard
→ complete navigation without pointer

route/account changes
→ menu state does not persist incorrectly
~~~

## Implementation playbook

### Milestone 1 — desktop shell

Replace SidebarProvider/AppSidebar ownership with the compact top shell and reclaim main-content width.

### Milestone 2 — responsive/account menu

Implement mobile collapse and move existing appearance/sign-out affordances into the top-shell account utility area.

### Milestone 3 — browser/accessibility proof

Verify Projects, Guide and Project routes at desktop/mobile, light/dark and keyboard/focus.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

# Acceptance criteria

- [ ] persistent global sidebar is removed;
- [ ] Projects and Guide are directly visible in desktop top navigation;
- [ ] mobile exposes the same destinations through a compact accessible menu;
- [ ] existing appearance/sign-out access remains available;
- [ ] Project Overview/Deployments remain contextual;
- [ ] active route, focus and keyboard behavior are clear;
- [ ] content gains reclaimed horizontal space without layout regression;
- [ ] focused/browser/full gates pass.

# Stop condition

Stop when global navigation is compact and coherent. Do not add Account/Security routes or rewrite Guide content in this task.

# Non-goals

~~~text
No Account/Security implementation
No command palette
No global search
No Activity
No billing/team/domain navigation
~~~

# Completion report

Append:

~~~text
Implemented:
Desktop navigation:
Mobile navigation:
Account utility handling:
Accessibility:
Responsive/browser evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 266 Guide
- Task 267 Account/Appearance
- Task 268 Security
~~~
