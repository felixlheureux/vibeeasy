# Task 249 — Shared Semantic Status System

**Status:** Complete — 2026-10-05
**Priority:** P0
**Parent:** [247 — Preview Availability and Semantic Status UX](247-preview-availability-status-ux.md)
**Depends on:** [248 — Warm-Only Dashboard Preview Capability](248-warm-only-dashboard-preview.md)
**Successor:** [233 — Automatic Development Checkpointing and Idle Sandbox Retirement](233-automatic-development-checkpointing.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: one shared semantic status presentation system used by current dashboard status surfaces
[x] presentation-only; no lifecycle/business-state changes
[x] one shared primitive/theme owner plus feature-local mappings
[x] no generic design-system rewrite
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current status presentation is feature-local and visually neutral:

~~~text
Project Active / Archived
→ generic Badge outline/secondary

Development Ready / Asleep / Stopped / Unavailable
→ generic Badge outline

status copy
→ feature-local text

theme
→ no semantic status color tokens
~~~

Target presentation boundary:

~~~text
domain state
→ feature-local typed mapping { label, tone, optional icon/copy }
→ shared StatusBadge
→ shared semantic status tokens
~~~

The shared component owns how a semantic tone looks.

The feature owns what its domain state means.

## B. Known-good repository pattern

Follow `docs/control-panel-frontend.md` ownership rules:

~~~text
recurring primitive treatment
→ canonical shared component/variant

app-wide visual choice
→ semantic theme tokens

domain-specific state mapping
→ feature-local typed readonly data
~~~

Reuse the existing shadcn/Vega design language and Badge composition. Do not introduce another component library or a generic schema-driven status engine.

## C. State, race, and retry model

This task introduces no distributed state or mutation.

UI rules:

~~~text
status text comes from authoritative product/query state
loading remains Skeleton/role=status, not a fake semantic status
query error may map to a danger presentation only where the UI is explicitly showing status availability
unknown data never becomes success
~~~

## D. Trust and data-boundary model

Status labels/tone mappings are trusted application presentation data.

Do not derive class names or CSS token names from server/customer strings.

Do not use raw provider status text as an arbitrary semantic style key.

## E. External guarantees vs observations

Design/accessibility guidance reviewed before authoring:

~~~text
Atlassian Lozenge
→ compact semantic appearances such as neutral, success, warning, danger, information

WCAG 2.2 SC 1.4.1
→ color cannot be the sole means of conveying information
~~~

Re-check current sources before implementation if materially changing the semantic set.

References:

~~~text
https://atlassian.design/components/lozenge
https://www.w3.org/WAI/WCAG22/Understanding/use-of-color
docs/control-panel-frontend.md
~~~

## F. Configuration and constant ownership

Semantic colors are theme/design tokens, not RuntimeConfig, environment variables, or product quotas.

Add light/dark tokens in the canonical UI stylesheet only.

Do not scatter literal Tailwind green/yellow/red class recipes through feature components.

## G. Applicable contract/frontend/developer rules

~~~text
shared visual primitive
→ canonical @vibeeasy/ui StatusBadge (or canonical Badge semantic variant if cleaner)

theme ownership
→ packages/ui/style.css semantic tokens

dashboard import compatibility
→ apps/control-panel/src/components/ui may re-export shared primitive

feature semantics
→ typed readonly mapping in owning Projects feature

accessibility
→ visible text label + sufficient contrast; color never sole cue

testing
→ focused rendered states + representative light/dark token/variant checks, no giant snapshots
~~~

## Goal

Create one reusable semantic status presentation system and migrate the dashboard's current Project lifecycle and Development workspace statuses to it.

## Why now / dependency

Task 248 makes preview availability depend visibly on `ready` versus inactive/error states. Without a shared status language, that UI would add another one-off visual treatment.

This task closes parent 247 before automatic checkpointing UX is considered final.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/code-architecture.md
docs/testing.md
tasks/247-preview-availability-status-ux.md
tasks/248-warm-only-dashboard-preview.md
packages/ui/style.css
packages/ui/package.json
packages/ui/src/*
apps/control-panel/src/components/ui/badge.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/components/projects-table.tsx
apps/control-panel/src/features/projects/overview.test.tsx
apps/control-panel/src/features/projects/projects.test.tsx
~~~

## Current implementation / starting map

`packages/ui` owns the shared theme and several cross-surface primitives, but not Badge/status presentation today.

The control panel currently owns its generated Badge source locally.

Project and Development status mappings are duplicated as direct Badge usage rather than one semantic status presentation.

## Locked decisions / invariants

~~~text
- semantic tone vocabulary = success | warning | danger | information | neutral
- visible label always carries the meaning
- feature maps domain state to tone
- shared primitive/tokens own visual treatment
- no status meaning inferred from arbitrary string names
- no ad-hoc feature green/yellow/red classes
- preserve Vega/shadcn design language
- Project Active may use success, Archived neutral
- Workspace Ready success
- Workspace Asleep/Stopped neutral
- Development status unavailable/error danger
- do not invent product states solely to exercise every tone
~~~

## Implementation decisions still open

~~~text
- whether to promote Badge itself to @vibeeasy/ui or add a narrow StatusBadge composed from the existing Badge
- exact OKLCH semantic token values in light/dark themes
- whether the shared primitive includes an optional dot/icon by default or leaves icon composition explicit
~~~

Choose the smallest owner that avoids duplication. Do not create a hook merely to return class names; this is primarily a presentation primitive + typed mapping problem.

## Scope

### Expected to change

~~~text
packages/ui/style.css
packages/ui/src/status-badge.tsx or equivalent shared primitive
packages/ui/package.json exports
apps/control-panel/src/components/ui status re-export/composition if needed
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/components/projects-table.tsx
focused UI tests
~~~

### May change if required

~~~text
apps/control-panel/src/components/ui/badge.tsx if semantic variants belong there
docs/control-panel-frontend.md
shared UI typecheck/build checks
~~~

### Do not change in this task

~~~text
workspace status wire values
Project lifecycle business rules
preview availability rules from Task 248
Query polling/refetch policy
dashboard shell/layout
brand gradient/colors unrelated to status
~~~

## External research questions

Before coding:

1. Re-check current semantic status terminology in the chosen reference design system.
2. Verify proposed light/dark token contrast for text/border/background combinations.
3. Audit current dashboard uses of Badge/status-like labels so the task migrates the actual repeated semantic statuses without turning ordinary tags into status components.

# Engineering proof obligations

~~~text
Ready
→ success visual + visible 'Ready'

Asleep / Stopped
→ neutral visual + visible labels

Unavailable/error
→ danger visual + visible label/copy

Active Project
→ success visual + visible 'Active'

Archived Project
→ neutral visual + visible 'Archived'

same semantic tone
→ same visual recipe across features

color unavailable
→ text still communicates exact status
~~~

# Implementation playbook

## Milestone 1 — semantic tokens + shared primitive

Add the five semantic tones to the canonical shared UI theme and implement the smallest reusable status primitive/variant using existing shadcn/Vega foundations.

**Gate:** no feature-local semantic color recipes.

## Milestone 2 — typed product mappings

Map Development and Project lifecycle states to semantic tones in their owning feature data structures and migrate rendered badges.

Do not centralize domain meaning inside the shared UI package.

## Milestone 3 — representative UX/accessibility proof

Verify current Project table/detail and Development card across ready/cold/stopped/error/active/archived states, including light/dark and narrow layout behavior.

# Cross-cutting implementation rules

~~~text
- no color-only status meaning
- no arbitrary server string → CSS mapping
- no giant status registry for unrelated future domains
- no new design-system package
- no duplicated semantic color classes
- no broad restyling outside status surfaces
~~~

# Failure / recovery cases to implement

~~~text
workspace query error
unknown/unrecognized local mapping at compile time
dark theme contrast
long localized/future label wrapping
status component rendered inside table and card contexts
~~~

Typed exhaustive mappings should make known domain-state omissions a compile-time/test failure where practical.

# Tests

Use focused Testing Library/component tests and existing Project page/table tests.

Do not add screenshot/golden tests for every color. Assert semantic variant/tone ownership and visible labels; use a narrow theme/token structural check where useful.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/ui typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update the frontend design-system section to document the semantic status vocabulary and ownership rule:

~~~text
feature owns domain-state → semantic-tone mapping
shared UI owns tone → visual tokens
color never stands alone
~~~

# Acceptance criteria

- [x] one shared semantic status primitive/variant exists;
- [x] five semantic tones have one canonical light/dark token owner;
- [x] Development Ready/Asleep/Stopped/error use typed semantic mappings;
- [x] Project Active/Archived use the same shared status presentation;
- [x] no feature-local semantic green/yellow/red class recipe remains for migrated surfaces;
- [x] visible text conveys every status without color;
- [x] representative light/dark/mobile states remain accessible and coherent;
- [x] shared UI/control-panel/full checks pass.

# Stop condition

Stop when current dashboard status surfaces share one semantic visual language.

Do not generalize into future deployment/build/incident states until those features exist.

# Non-goals

~~~text
- No product status state-machine redesign
- No agent presence
- No preview behavior changes beyond Task 248
- No broad dashboard redesign
- No generic status hook/framework
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Semantic vocabulary:
Token/component ownership:
Domain mappings migrated:
Accessibility proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Implementation and verification — 2026-10-05

Implemented:
- Promoted the existing Vega Badge to `@vibeeasy/ui/badge`, preserving the dashboard re-export. `@vibeeasy/ui/status-badge` composes it with a required visible label and typed tone; no default icon or live-region announcement is added.
- Added one light/dark background/foreground/border token set in `packages/ui/style.css` for success, warning, danger, information and neutral. Rebuilt Auth's generated assets because Auth consumes the same theme.
- Projects owns exhaustive readonly Development mappings using canonical `WorkspaceStatus` plus the local unavailable presentation, and one Project lifecycle mapping reused by the table and overview.

Engineering evidence:
- Authoritative path reused: validated Query/product data → feature-owned label/tone mapping → shared StatusBadge → canonical theme tokens.
- Invariants/atomicity/concurrency model: presentation only; existing workspace/preview/lifecycle/Query behavior and loading skeletons remain authoritative. No new mutation, distributed state, retry or polling.
- Config/constant ownership: semantic colors are UI design tokens, not runtime configuration or environment variables. Feature mappings contain no literal color recipes or arbitrary server-string style keys.
- Contract/frontend proof: required visible label, exhaustive workspace-state typing, canonical shared exports, and repeated lifecycle mappings have one owner. The inherited Vega shape is retained; long labels wrap without clipping.
- Shortcuts avoided: no generic status registry/framework, new component library, fabricated product states, copied primitives, color-only meaning or snapshots.

Research:
- Rechecked current [Atlassian Lozenge appearances](https://atlassian.design/components/lozenge): neutral, success, warning, danger and information remain supported semantic terminology. This is a design reference, not an added dependency.
- Rechecked [WCAG use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color) and [minimum contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Labels retain exact meaning without color; the browser verifies every light/dark token text pairing meets 4.5:1. Decorative badge borders additionally meet the test's 3:1 border/fill target.

Accessibility and failure/recovery evidence:
- 85 dashboard tests passed, including all five shared tones, Ready/Asleep/Stopped/Unavailable, malformed future-state responses, HTTP query errors, Active/Archived in the overview and table, and pending reads without semantic status.
- The final local Chromium journey passed at 1280×720, 375×812 and 640×360 zoom-equivalent reflow in light/dark themes. It verifies actual compiled token colors on rendered badges, all five token contrast pairs, long-label wrapping, table/card contexts and existing keyboard/disabled-action behavior.
- Real dashboard BFF/Platform/Auth/PostgreSQL paths and owned Project read fixtures remain in that journey. Ready/stopped/error observations are controlled browser response fixtures for presentation only; cold and archived Project reads use actual services. Temporary visual probes and browser routes are removed; owned user/Project fixtures are cleaned up by the existing harness. Viewport emulation is not native-mobile compatibility proof.
- Initial browser measurement failed because tsx's nested named-function transform referenced `__name` in the browser. The helper now uses serializable inline callbacks. The strengthened exact-color assertion initially observed inherited Badge transition interpolation; condition-based polling now observes settled colors without sleeps or changed deadlines.
- The first full gate found stale generated Auth assets; rebuilt them. The next gate passed all 1,137 deterministic tests but live-D1 seeding returned 404 because the concurrently running local dashboard occupied its fixed 5173 port. Stopped the owned local services and verified the listener was absent before final verification. No product/test timeout or scheduling policy changed.

Tests:
- `corepack pnpm --filter @vibeeasy/ui typecheck`: passed.
- `corepack pnpm --filter @vibeeasy/control-panel test`: 85 passed.
- `corepack pnpm --filter @vibeeasy/control-panel typecheck`: passed.
- `DATABASE_URL=<local vibeeasy-postgres> corepack pnpm test:dashboard:local`: passed; final strengthened browser proof described above.
- Final `corepack pnpm check`: passed; 1,137 deterministic tests, all 26 Turbo tasks, production builds/typechecks, real PostgreSQL/workerd lanes, live-D1 coherence and static architecture/lint/docs/config/Sandbox checks.
- `git diff --check`: passed.

Provider/cloud/AX evidence: no provider provisioning, cloud deployment, database reset or AX run; this task changes presentation only and no agent-facing contracts. Local real services/Chromium and the deterministic repository gate own the required proof. Existing manual-only CI trigger policy remains unchanged.

Docs impact: updated `docs/control-panel-frontend.md` for semantic vocabulary/theme/component/feature ownership and `docs/testing.md` for the existing browser journey's status-presentation proof and fixture classification.

Deviations: none; promoting Badge itself preserves one Vega foundation, and StatusBadge remains a narrow composition. Auth generated assets are the required consequence of changing its shared theme.

Follow-ups intentionally not done: runtime plumbing, automatic checkpoints/idle retirement, future deployment/build statuses and broad dashboard redesign. Parent 247 is complete; Task 234 is the next executable task.
