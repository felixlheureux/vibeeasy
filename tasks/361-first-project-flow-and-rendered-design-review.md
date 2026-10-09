# Task 361 — Review the Actual First-Project Journey and Rendered Design

**Type:** Bounded review/specification task; no product implementation.
**Status:** Queued, only after 359.
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Successor:** [362](362-project-first-development-state.md).

## Task-size gate / goal

One reviewable outcome: a source-grounded, rendered before-state and concrete composition/state inventory for the approved first-project redesign. Two milestones; do not create a design framework, broad UX backlog or rewrite components here. The product choices are locked in [first-project-experience.md](../docs/first-project-experience.md), not reopened by this audit.

## Required context and starting map

Read root/local AGENTS, task template, design-system/first-project-experience and debugging docs. Inspect the actual completed post-359 paths:

```text
apps/control-panel/src/routes/_dashboard.index.tsx
apps/control-panel/src/routes/_dashboard.projects.new.tsx (verify current route filename)
apps/control-panel/src/features/projects/components/projects-page.tsx
apps/control-panel/src/features/project-creation/new-project-page.tsx
apps/control-panel/src/features/project-creation/project-handoff.tsx
apps/control-panel/src/features/getting-started/getting-started.tsx; guide.tsx; guides.ts
apps/control-panel/src/routes/_dashboard.projects.$projectId.index.tsx
apps/control-panel/src/features/projects/components/working-app.tsx; preview-open.tsx
apps/control-panel/src/features/deployments/components/live-app.tsx
```

Trace current shell and local reference from 355, all associated tests and completed 300/302/359. Paths are observed starting points, not permission to restore old source. Source review at parent baseline is not evidence that a later screen still has the same flaw.

## Engineering-quality gate

A/B: render actual components through established local fixture/entry and existing synthetic data. No screenshot mock presented as a product screen. C: identify Query/Router/Form/private lifetime and branch conditions; do not infer no-work from cold state. D: captures use synthetic identities/no credentials or signed URLs; preserve independent app iframe. E: verify installed browser tooling and relevant design guidance, not a broad library comparison. F: no runtime/test policy or theme values changed. G: source owner -> observed interaction -> concrete visual issue -> child accepting its fix. Backend/provider/transaction implementation is excluded; missing signal is recorded for 362.

## Milestone 1 — Capture actual screens and interactions

Using existing local development/reference and test fixtures, inspect at least: true-zero landing; nonempty/search-empty/archived-only/error; all three creation steps; pending/conflict/unknown result; confirmed handoff; fresh Project overview; previously used sleeping and ready Project; Guide connection section; representative Account and Deployments for continuity only.

Capture desktop ~1440px and mobile ~375px, light/dark, plus 320px/reflow and keyboard where failure is plausible. Keep raw captures private or synthetic-safe with exact state, commit and entry command. No cloud Project creation for screenshots. Where a screen requires backend behavior, use the real local path; fixture renders are clearly labelled. No browser available -> record blocked rendered review, not complete audit.

Record concrete findings: redundant headings/actions, extra transitions, poor starter distinction, cramped or excessive spacing, reading width, form focus/error visibility, competing summaries, unexplained disabled actions, clipping and help discoverability. Mark good existing components to preserve. Do not invent defects to fill a quota.

**Validate:** every finding has a code owner and visible/interaction observation or is explicitly a source-only risk. Existing UI functionality is untouched.

## Milestone 2 — Freeze the scoped screen contract

Append a compact before -> desired -> owner -> proof table to this task, covering the experience doc's locked hierarchy. Specify which existing post-359 primitives/patterns will be reused by 364/366/367 and where existing APIs are sufficient. Confirm direct canonical destination and a concise three-action setup panel; not another intermediate tutorial.

Record component decomposition without introducing a generic wizard: state-owning creation feature, presentation-only starter/name/review steps, exact-Project setup panel and overview composition. Identify the minimum history evidence needed by 362. Flag unrelated Account/Deployments findings separately; don't silently expand this sequence to rebuild all pages.

Update only demonstrably stale starting paths and bounded execution notes in the queued children, preserving decisions, scope and dependencies. Resolve any new work larger than the template before assignment. Do not change another agent's in-flight task or claim the redesigned UI exists.

## Proof / failures / verification

No new production tests or broad gate required for this review. Verify exact links/commands, diff cleanliness and actual capture evidence. A fixture misrepresents zero/error/history -> correct the fixture classification before diagnosing product behavior. A missing provider credential is not grounds to start a cloud environment for a local design audit. Retain first failures privately and cleanup only owned browser/listener/scratch artifacts.

```bash
corepack pnpm docs:check
# Use the actually implemented 355 local-reference command; do not invent its script.
# Run any changed documentation/static owner, not full cloud acceptance.
```

## Acceptance criteria

- [ ] actual post-359 desktop/mobile/light/dark journey was opened and inspected, not inferred solely from JSX;
- [ ] exact source/state/interaction evidence distinguishes observed issue, design judgment and unverified risk;
- [ ] intended screen hierarchy, next actions and reused owners are concrete for each later UI child;
- [ ] no-project versus used-cold/history/unknown distinctions and missing evidence are recorded;
- [ ] unrelated findings remain separate and no implementation/test/privacy boundary changed;
- [ ] evidence, docs/links and owned-residue cleanup are accurately reported.

## Stop and completion report

Stop at the bounded rendered review and executable handoff. No production repaint, state tracking, cloud run, new component package or speculative metrics.

```text
Actual revision, local command and fixtures:
Screen/viewport/state captures inspected:
Source findings versus rendered observations:
Before -> desired -> owner -> proof:
Reusable components and unrelated findings:
Missing evidence/blockers:
Docs/static checks:
Debug residues removed / retained with owner / unresolved:
```
