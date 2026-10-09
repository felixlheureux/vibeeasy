# Task 358 — Coherent Readable Guide and Account Settings

**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Depends on:** 353–357.
**Successor:** [359](359-design-system-accessibility-and-integration-acceptance.md).

## Task-size gate / goal

One presentation outcome: Guide and human Account settings use the established reading/form layout and shared visual states instead of separate ad hoc recipes. Two milestones across their existing presentation owners, no new product or security workflow. If a desired change requires rewriting guide content, security mutations or theme persistence, leave that independent feature out and split only if needed.

## Required context and current starting map

Read design-system, frontend Guide/Account/appearance/security contracts and debugging policy. Inspect:

```text
apps/control-panel/src/routes/_dashboard.guide.tsx (current equivalent if renamed)
apps/control-panel/src/routes/_dashboard.account*.tsx
apps/control-panel/src/features/getting-started/
apps/control-panel/src/features/account/
apps/control-panel/src/features/auth/components/sign-out-button.tsx
apps/control-panel/src/components/shell/ and shared presentation owners introduced in357
packages/ui/src/field.tsx; input.tsx; button.tsx; status-badge.tsx
```

Guide is modified by300; use its completed dashboard-first creation/handoff content rather than resurrecting older instructions. Verify the exact current state/route files before changing. Actual current Account/Security contracts are read-only implementation inputs.

## Engineering-quality gate

**A/B:** reuse actual Page/Section/Field primitives and matching layouts from 357. Keep domain-specific Guide and Security structures explicit; two screens sharing a margin do not justify a new universal Settings renderer. Components in packages/ui remain feature-free.

**C:** Form owns passwords/submission; Query owns read-only account; next-themes owns Light/Dark/System preference; Router owns selected settings/Guide sections. No extra state copies, new stores or reset-on-refetch effects. Pending/unknown security operations and route/account teardown remain exact.

**D:** no screenshot/trace/cache/storage password or email leakage. Do not add account/profile/avatar/email editors, sessions inventory, MFA, forgot-password or removed App-user management. Native platform Auth and customer App login remain separate. Guide assistant selection is not connection truth.

**E:** verify only installed component/next-themes/Form interaction necessary for the visual change. Do not replace its SPA CSP-compatible mechanism or add an SSR bootstrap script. Existing keyboard/form transport remains authoritative, not a shorter tutorial example.

**F:** reuse theme/spacing/type/panel values. No new appearance settings, stored arbitrary palette, query timings or recovery timeout. Text changes are local explanatory clarity only, not product eligibility/contract changes.

**G:** reading/form rhythm -> real screens; security actions -> existing invalid/no request, click/Enter single send and unknown-state checks; appearance -> actual theme behavior/portals; guide -> same links/prompts/copy/eligibility. No backend feature implementation applies.

## Locked presentation and behavior

Guide uses a bounded readable column, consistent heading levels and progressive disclosure already present. Retain300's actual Start/Build/Live/Help/handoff instructions and official source attribution. Copy buttons report local success/failure accessibly; no new connection telemetry or completion badge. Don't add tabs merely for decoration or hide essential eligibility in a tooltip.

Account remains a concise read-only identity surface. Appearance keeps its three supported choices and clear selection cues beyond color. Security keeps current password-change and other-session sign-out only, with associated fields/errors, one safe submit path and inline unknown outcomes. Destructive emphasis must match the actual action rather than turning every secondary control red.

Use the same section widths, heading rhythm, field spacing and action alignment as other platform forms where semantics genuinely match. A light divider is preferable to nested Cards. Small utility icons still have adequate targets and accessible names; disabled actions retain their explanation. Long email or help URLs cannot force page-wide overflow or vanish in clipped cells.

Do not replace Form subscription/validation with CSS or disable native behavior to make a visual snapshot easier. Preserve passwords being cleared at current safe boundaries and absent from Query mutation cache. Theme selection must update actual portal content without resetting any unrelated private form.

## Implementation decisions open / scope

Exact local section composition and semantic headings are open within the approved scale. Expected edits stay within current Account/Guide presentation plus already shared layout consumers. A new common component requires two real semantic consumers and a narrow API; no generically configurable panel/action registry.

Do not change API paths/schemas, sign-out unknown semantics, guide provider eligibility, customer app docs, current theme persistence or server authorization. This task does not authorize a launch-onboarding redesign or replacing assistant integrations.

## Milestone 1 — Reuse reading/settings patterns

Record the current Account/Guide state and action matrix. Adopt actual shared heading/panel/Field recipes from353–357, preserving all content and metadata owners. Remove repeated substantial style recipes only where replaced with an existing meaningful owner. Keep explicit JSX for differing security versus help content.

**Validate:** read-only/empty/loading/error account screens and Guide copy controls still behave independently. Appearance uses the existing preference mechanism; current selection is visible beyond color and keyboard reachable.

## Milestone 2 — Prove retained security/form and responsive behavior

Run existing Security validation and unknown-outcome tests while reviewing actual built light/dark screens. Invalid submission sends nothing; valid click/Enter sends once, pending blocks overlaps, lost response remains unknown and navigation/account replacement clears/fences sensitive state. Use the real local service/browser path already maintained for final integration, not a new fake account service.

Inspect desktop/mobile, long email/URL, keyboard focus and zoom. Keep form width readable after the rail shell; no giant canvas for a few settings fields. Extend the reference with actual shared compositions only, update implementation docs, remove obsolete classes/dead modules and private screenshot/debug residue, then rerun focused and final checks.

## Failure / recovery cases

Shared wrapper loses field ID/error association -> fix component props/semantic structure. Theme change drops form input -> remove state/key mirroring. Unknown password result replaced by success toast -> restore feature contract. Guide looks connected without server evidence -> remove fabricated status. Reading width or mobile utilities clip content -> correct layout without truncating essential text. Old links reintroduce removed admin features -> use actual post302/current routes.

## Verification ladder

Run actual affected Account/Guide tests first. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Include the existing local backend-backed Account/Security/Guide browser journey where applicable. Use focused diagnosis and one final fresh gate, not repeated provider/cloud resets. External eligibility documentation is unchanged unless independently researched for a necessary copy correction; record the source instead of guessing.

## Documentation impact

Update design-system pattern inventory and frontend's implemented Guide/Account presentation description, keeping behavior ownership links rather than copied rules. Retain historical269/300/302 evidence. Don't label the reference gallery an auth integration test.

## Acceptance criteria

- [x] Guide/Account settings share coherent actual layout/field/state patterns without a new renderer;
- [x] current Guide content/handoff/eligibility/copy behavior and Account features remain unchanged;
- [x] real Security validation/pending/unknown/privacy and theme-state ownership remain;
- [x] light/dark/mobile/zoom/long-content and keyboard focus remain usable with meaningful labels;
- [x] no new account feature, secret storage, API, polling or customer theme dependency;
- [x] focused/real-local/build/fresh evidence, documentation and residue cleanup are complete.

## Stop condition / non-goals

Stop at coherent reading/settings presentation. No security product extension, arbitrary palette editor, external assistant changes, new state/forms framework or cloud deployment.

## Completion report

```text
Implemented and actual shared consumers:
Engineering evidence (Form/Query/Router/theme ownership, privacy, variants):
Research/pins:
Tests / real local integration / visual review:
Failure/recovery and cleanup:
Docs impact:
Deviations / deliberately unchanged behavior:
Debug residues removed / retained with owner / unresolved:
```

## Execution notes — 2026-10-09

Authoritative path: existing Router routes and Account/Guide presenters reuse
Task-357 content/panel variants and SectionHeader. Query owns read-only email;
Form owns passwords/submission; next-themes owns browser preference; Router owns
settings/Guide destinations. API, authorization, mutation admission, retry and
unknown-outcome paths are unchanged. No new atomic operation or provider effect.
Untrusted email/help text remains React-rendered and wraps; passwords remain
transient and absent from Query/storage. Existing fixture teardown owns cleanup.
Docs impact: design-system.md + control-panel-frontend.md + testing.md.

Before adoption: Account distinguishes loading/error/expired/loaded; Security
retains invalid/no-send, pending/single-send, rejected/unknown/confirmed and
route/account teardown; Appearance retains Light/Dark/System native radios;
Guide retains Start/Build/Live/Help, local assistant selection, progressive
setup and local copy feedback. Expected files: shared content width, Account
layout/three presenters, Guide route/presenter and existing disclosure/copy
presentation. No new renderer or private state owner.

Research: current React state-position/key guidance
(https://react.dev/learn/preserving-and-resetting-state) and Tailwind literal
source detection (https://tailwindcss.com/docs/detecting-classes-in-source-files)
checked. React 19.3.0 and Tailwind 4.3.3 remain pinned; only presentation wrappers
change, with no keys/theme effects or Form/next-themes mechanism changes.

Focused pre-acceptance: Account Security, Guide and app shell 31/31 tests passed;
typecheck/build passed. Sandboxed build printed Wrangler log-directory EPERM
while exiting zero; fresh final acceptance uses local approved execution.
Costly browser question: do changed real screens retain backend security and
responsive/theme/copy behavior? Component fixtures cannot prove actual Better
Auth/PostgreSQL effects or browser focus/reflow. Use existing local launcher and
`test:dashboard:local`, synthetic owned users, no cloud/deployment/reset; inspect
rendered screens and remove exact owned screenshot output after review. Owned
launcher stops before fresh full gate because both use port 5173. Then fresh
`check --force` proves all repository owners on the cleaned candidate.

Real-local first-failure evidence: local PostgreSQL was healthy with 25 migrations,
while the journal requires 26; no Projects existed. Applied existing migration 0025
locally (no reset/history edits), restarted launcher. Initial smoke arrived before
port 5173 listened (ERR_CONNECTION_REFUSED); fixture finally cleaned its user.
After readiness the full smoke reported sign-in failure despite identity 200 and
one POST: its `Projects` heading selector also matched new `Your Projects` from 357.
Falsifiable hypothesis: exact selection resolves ambiguity without auth changes.
Made only that selector exact and added `--account-guide`, reusing existing real
Account/Security/Appearance/Guide functions and final fixture cleanup; the default
full journey/assertions remain. Focused journey passed, confirming hypothesis.
No auth/product timeout changes or provider reset; broad unrelated Project flow
is not claimed fresh. Remaining full smoke audit belongs to integrated 359.

Actual screens inspected: synthetic desktop light Account, mobile dark Appearance,
mobile light Security with empty fields, and desktop dark Guide. Readable bounded
regions, visible native selection/focus, consistent 16px headings and flat password/
session sections. Security screenshot occurs before filling passwords; no secrets
were captured. Real journey proved invalid/no-send, rejected/cleared, valid Enter,
actual password/session rotation and peer rejection, uncertain response without
replay/fabricated success, logout isolation; theme system/persistence/cross-tab and
Guide keyboard clipboard/source links passed at 1280/375/640px in both themes.

Costly final acceptance question: does cleaned final presentation preserve compiled
CSS/CSP and all deterministic repository owners? Focused real backend proof cannot
answer production bundling or broad contracts. Target: compiled existing browser
fixture with long synthetic email and 1440/375/320/640px light/dark; required fresh
`corepack pnpm check --force`. No cloud effects. Owned local launcher stopped and
port 5173 is free; existing PostgreSQL container remains user-owned. Screenshot and
task logs removed after bounded evidence is recorded; normal build outputs retained.


## Final completion report

Implemented and actual shared consumers: contentVariants reading/form widths,
panelVariants and SectionHeader now serve Guide and all three Account settings.
Account navigation wraps, headings follow the shared scale, Security uses one flat
surface with a light divider, and native disclosure/copy controls have larger
usable targets. Field associations and existing controls remain intact. Reference
adds the actual shared setting composition with synthetic text only.

Engineering evidence: Query/Form/Router/next-themes still own their original state;
security mutation code, admission, reset/fencing and unknown outcomes are unchanged.
Guide content, prompts, eligibility, official links, routes and local copy states
are unchanged. No auth/API/runtime change, new account feature or palette owner.
Research/pins: current official React/Tailwind guidance and installed versions
checked above; no mechanism or dependency migration was needed.

Tests / actual local integration / visual review:
- Focused Security/Guide/shell: 31/31 passed; full control-panel: 201/201 passed.
- Control-panel typecheck/build, docs and architecture checks passed.
- Existing real-local `--account-guide` journey passed against actual Auth,
  Platform, BFF and PostgreSQL; both themes and desktop/mobile/640px reflow reviewed.
- Compiled `test:design-system` passed with all retained shell/Project proofs and
  Account/Appearance/Security/Guide at 1440/375/320/640px in both themes, long email,
  keyboard focus, native radios, disclosure and no horizontal overflow under CSP.
- Required fresh `corepack pnpm check --force`: 32/32 tasks successful, zero cached,
  1,850 tests, 3m14.66s. Full test/type/build/static owners passed on the cleaned candidate.
- Four synthetic real-local screenshots inspected; owned outputs removed.

Failure/recovery and cleanup: missing local migration and premature-listener start
were resolved without reset; the broad smoke's ambiguous heading was made exact.
Focused real backend scope reuses existing functions/cleanup, with default full
journey assertions retained. Wrapping the default branch accounts for the large
mechanical indentation diff in that harness. No unrelated full browser journey or
cloud publication is claimed; Task 359 remains integrated acceptance.

Docs impact: updated design-system.md actual pattern inventory,
control-panel-frontend.md implemented presentation, testing.md focused backend and
compiled-browser scopes, and task queue. Behavior ownership remains linked rather
than reimplemented. Next executable is Task 359.

Debug residues: removed exact owned screenshots, task logs and the stopped owned
local launcher log directory. Browser contexts/listeners/fixtures closed through
existing teardown. Zero Projects and no owned listeners remained; the single
remaining local user predates this task (2026-10-05) and was preserved. Existing
PostgreSQL container and normal generated build/cache/local runtime state remain
user-owned. No unresolved owned cleanup or temporary product probes/bypasses.
