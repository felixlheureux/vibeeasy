# Task 358 — Coherent Readable Guide and Account Settings

**Status:** Queued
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

**A/B:** reuse actual Page/Section/Field primitives and matching layouts from357. Keep domain-specific Guide and Security structures explicit; two screens sharing a margin do not justify a new universal Settings renderer. Components in packages/ui remain feature-free.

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

- [ ] Guide/Account settings share coherent actual layout/field/state patterns without a new renderer;
- [ ] current Guide content/handoff/eligibility/copy behavior and Account features remain unchanged;
- [ ] real Security validation/pending/unknown/privacy and theme-state ownership remain;
- [ ] light/dark/mobile/zoom/long-content and keyboard focus remain usable with meaningful labels;
- [ ] no new account feature, secret storage, API, polling or customer theme dependency;
- [ ] focused/real-local/build/fresh evidence, documentation and residue cleanup are complete.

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
