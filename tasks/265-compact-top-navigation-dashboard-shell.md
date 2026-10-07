# Task 265 — Compact Top Navigation Dashboard Shell

**Status:** Complete — fixture isolation, actual Chromium and the 26-task/1,618-test repository gate passed (2026-10-06); earlier failure evidence retained. No deployment.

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

- [x] persistent global sidebar is removed;
- [x] Projects and Guide are directly visible in desktop top navigation;
- [x] mobile exposes the same destinations through a compact accessible menu;
- [x] existing appearance/sign-out access remains available;
- [x] Project Overview/Deployments remain contextual;
- [x] active route, focus and keyboard behavior are clear;
- [x] content gains reclaimed horizontal space without layout regression;
- [x] focused/browser/full gates pass.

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


## Implementation evidence — 2026-10-06

**Implemented:** Removed global AppSidebar, SidebarProvider/Inset and the unused sidebar/mobile hook. The existing guarded DashboardLayout supplies Projects / Guide once to the desktop bar and mobile Sheet. Contextual Project identity, breadcrumb and Overview/Deployments remain unchanged. The content canvas spans the viewport.

**Desktop navigation:** Brand, Projects and Guide stay directly visible in a 56px top bar; Account is right-aligned. Current links use a visible border/font cue and `aria-current`.

**Mobile navigation:** The existing Sheet exposes the same links/order at 375px. Escape restores trigger focus. Successful pathname changes close both utilities and navigation; after modal teardown, route focus targets content. Pinned Base UI return-focus otherwise selects the first tabbable descendant of a non-tabbable container; navigation suppresses that default and focuses the content itself.

**Account utilities:** Appearance uses menu radio semantics and the existing next-themes owner; Sign out retains the existing mutation/inspection semantics. The account portal remains mounted while hidden to retain pending/unknown sign-out state. A regression proves Escape/reopen followed by Check session performs inspection without a second sign-out. Account replacement discards menus with private rendering. The existing safe identity DTO has no email; no identity schema or Account/Security route was added.

**Research:** Checked official [Base UI Menu](https://base-ui.com/react/components/menu) and [Dialog](https://base-ui.com/react/components/dialog) documentation against installed `@base-ui/react` 1.8.0, including controlled state, radio items and focus. The documented `corepack pnpm dlx shadcn@latest add dropdown-menu --yes` resolved CLI 4.21.3 and added one Base Vega primitive without dependency/lockfile changes. Pinned source and focused real Chromium reproduction established the non-tabbable return-focus behavior.

**Tests:** Control-panel typecheck, build and 136/136 tests passed. Real local Chromium passed Projects/Guide/Project/deployment navigation, 375px/mobile and zoom-equivalent reflow, light/dark, keyboard/focus, appearance persistence/cross-tab/system behavior, live refresh, preview embedding and unknown authentication results with owned DB cleanup. Screenshots in `/private/tmp/vibeeasy-265-*.png` were visually reviewed. Architecture and docs checks passed. The full repository gate has not passed. The first full gate failed on unchanged Workflow `expect.poll` state waits in deployment-workflow and production-workflow integration cases (`running` instead of `complete`/`errored`). Evidence is retained in `/private/tmp/task265-check.log`; no timeout, retry, worker cap or backend behavior changed. Both exact failing cases passed unchanged in focused real-PostgreSQL runs (2 passed; 18 unrelated cases filtered), recorded in `/private/tmp/task265-workflow-focused.log`. The earlier Workflow failure cause remains unestablished. After owned local-service cleanup, the normal-scheduling full rerun passed both Workflow cases but failed two unchanged PostgreSQL concurrency cases: project-admission's same-intent race and projects-naming's create-winning rename race. Both hit Vitest's unchanged 5,000ms test deadline; naming cleanup then reported PostgreSQL `40P01` (transaction/advisory-lock cycle). That exact pair reproduced both timeouts and cleanup deadlock together in `/private/tmp/task265-project-focused.log`. Each passed alone unchanged in about 145–148ms (`/private/tmp/task265-admission-isolated.log`, `/private/tmp/task265-naming-isolated.log`). This demonstrates fixture interaction, without proving the complete lock sequence. Both install trigger DDL on the shared `projects` relation while holding advisory barriers; [PostgreSQL 18's documented table-lock rules](https://www.postgresql.org/docs/18/explicit-locking.html#LOCKING-TABLES) support table-DDL interference as an inference. Backend fixtures and deadlines remain unchanged. Repair is outside the locked frontend boundary and awaits explicit expanded scope; the task and queue remain open.

**Docs impact:** Updated `docs/control-panel-frontend.md` for top-shell/menu ownership and `docs/testing.md` for account-menu appearance proof.

**Deviations:** None to product scope. Local fixture assertions now reflect the new shell and establish actual keyboard modality before checking visible focus.

**Follow-ups intentionally not done:** Task 266 Guide; Task 267 Account/Appearance; Task 268 Security. No deployment.

## Gate remediation — 2026-10-06

Continued the queued task to repair its remaining validation boundary. The
earlier stop pending fixture repair above is historical; no Project service,
provider behavior, race assertion, timeout, retry or worker budget was changed.

**PostgreSQL fixtures:** The unchanged same-intent admission/create-winning naming
pair reproduced both 5,000ms failures (`/private/tmp/task265-pair-before.log`).
Both suites now own separate databases inside the existing PostgreSQL 18
Testcontainer, apply the committed migrations and direct every service/REST
connection to their own database. This isolates relation-level trigger DDL while
preserving competing connections and real constraints within each race. Teardown
closes connections and drops only its generated database, without force termination.
The complete pair passed 17/17 tests together (`/private/tmp/task265-pair-after.log`);
the first full run passed all 420 Platform integration tests. The exact earlier
lock sequence and earlier Workflow failure cause remain unproven.

**Browser harness:** The first fresh smoke failed an unchanged five-second colour
assertion (dark expected, light observed); the unchanged rerun passed after owned
cleanup. Evidence remains in `/private/tmp/task265-browser-final.log` and
`/private/tmp/task265-browser-reproduce.log`; there is no universal cause claim.
Status/layout fixtures now choose Light/Dark through the actual Account menu and
await the checked preference and applied theme instead of changing the HTML class
behind next-themes. The first harness revision opened Account during post-route
layout inspection and consequently moved focus; that interaction was removed,
preserving the original route-focus assertions. The final actual Chromium smoke
passed (`/private/tmp/task265-browser-final-owned-theme.log`), including desktop,
375px/mobile, zoom-equivalent reflow, navigation, theme persistence, contrast,
Working embedding, Live/deployment reads and unknown-auth-result inspection.
Desktop light/dark and mobile screenshots were visually reviewed. Browser fixtures
cleaned up and the owned local launcher was stopped; its ports were verified free.

**Repository gate evidence:** The first full run passed all 1,618 tests but its
final starter D1 proof reached the concurrently started dashboard on shared port
5173 and returned 404. This was agent-owned validation interference, not a starter
or D1 failure (`/private/tmp/task265-check-isolated.log`). Static verification then
found one pre-existing format error in the shell's updated overview test; only
that formatting was corrected. Static checks passed. The final full gate runs
after owned local-service cleanup, preserving the normal scheduler.

That rerun failed the unchanged Workflow-control concurrent-start assertion with
two `created` dispositions (`/private/tmp/task265-check-final-complete.log`).
The exact runtime file then passed unchanged, 8/8
(`/private/tmp/task265-workflow-runtime-focused.log`). Pinned Miniflare
5.20261001.0-alpha still checks existence before separately scheduling instance
initialization, matching the simulator gap already recorded in `docs/testing.md`.
The assertion/provider behavior was preserved; this is not a new product fix or
hosted-provider cause claim. Final closure retains this failure history.

**Research:** Rechecked PostgreSQL 18's [table-lock contract](https://www.postgresql.org/docs/18/explicit-locking.html)
and [database creation](https://www.postgresql.org/docs/18/sql-createdatabase.html)/[deletion](https://www.postgresql.org/docs/18/sql-dropdatabase.html)
constraints. Confirmed next-themes 0.4.6 theme ownership against its
[official tagged documentation](https://github.com/pacocoursey/next-themes/tree/v0.4.6#usetheme)
and installed source; this is harness alignment, not a product dependency change.

**Docs impact:** Updated `docs/testing.md` for trigger-DDL fixture isolation and
appearance-owner proof, and corrected obsolete sidebar/sequencing instructions in
`apps/control-panel/AGENTS.md`. No architecture, provider/configuration or agent
contract change. No deployment. Tasks 266–268 remain separate.

**Final verification:** `corepack pnpm check` passed all 26 tasks and 1,618 tests
(`/private/tmp/task265-check-closure.log`), including the control-panel typecheck,
136-test suite and production build, 420 Platform PostgreSQL integration tests,
Worker/Workflow suites, root checks and the actual starter D1 proof. Final
Chromium acceptance passed as recorded above. `git diff --check` passed. No
deployment or shared database reset; earlier failures remain evidence, not a
claim of universal reliability. Task 265 is complete; execute Task 266 next.
