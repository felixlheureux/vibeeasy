# Task 361 — Review the Actual First-Project Journey and Rendered Design

**Type:** Bounded review/specification task; no product implementation.
**Status:** Complete 2026-10-09 — local rendered review; product implementation remains in 362–368.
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

- [x] actual post-359 desktop/mobile/light/dark journey was opened and inspected, not inferred solely from JSX;
- [x] exact source/state/interaction evidence distinguishes observed issue, design judgment and unverified risk;
- [x] intended screen hierarchy, next actions and reused owners are concrete for each later UI child;
- [x] no-project versus used-cold/history/unknown distinctions and missing evidence are recorded;
- [x] unrelated findings remain separate and no implementation/test/privacy boundary changed;
- [x] evidence, docs/links and owned-residue cleanup are accurately reported.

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

## Completed review and implementation handoff — 2026-10-09

### Effective source, entry and evidence limits

Reviewed clean post-359 revision `932ea16554d31ebaeb7991d400fa5274b101dced`.
The normal dashboard was freshly compiled with
`corepack pnpm --filter @vibeeasy/control-panel build` (passed). Question:
does the actual current component/CSS graph support the approved journey, and
which composition owners must change? A source inspection cannot answer rendered
hierarchy, wrapping or focus questions; a cloud journey would add no relevant
evidence. Target: loopback compiled assets, synthetic identities and public DTOs;
cleanup: close owned browser/server and remove scratch code/captures. No deploy,
database mutation, provider credential, customer Project or remote binding.

Used the existing Task-355 browser pattern from
`apps/control-panel/scripts/design-reference-browser.ts`: Vite `preview` with
`configFile: false`, `dist/client`, `127.0.0.1`, ephemeral port and the actual
`dashboardAssetContentSecurityPolicy(getEnvironmentConfig("local").previewDomain)`.
Temporary runner command was
`node --import tsx apps/control-panel/scripts/task361-review.tmp.ts`;
the runner is removed, not a new supported command. The supported primitive
reference remains `corepack pnpm --filter @vibeeasy/control-panel dev:design-system`
at `http://127.0.0.1:5174`; it is not a product/backend simulator.
Installed Playwright is 1.63.0, Vite 6.4.3, Node 24.19.0.
Actual compiled CSS was `index-HBT81KyL.css`, SHA-256
`444d35f7aea3c7f520758de4cff46c3381bfcc71a66e3d2e4d9fed321add900e`.

The browser opened actual Router/Query/Form/components with bounded HTTP fixtures,
following `dashboard-shell-browser.ts` and `project-surfaces-browser.ts`.
Identity was a synthetic account scope; Project was `Synthetic first Project`,
with generated canonical public ID, no credentials. Ready preview was a separately
routed synthetic application iframe at the canonical preview origin, not an
actual generated application. No backend behavior is certified by this review;
Task-302/359 historical local/hosted proofs remain distinct.

The first fixture used `creationCatalogFixture`, whose placeholder descriptions
are inappropriate evidence of product copy quality. A second selected review
merged the existing `PROJECT_CREATION_PRESENTATION` copy from
`apps/platform/src/projects/creation-catalog.ts` into synthetic catalog policy.
This import existed only in the Node scratch runner, never the browser graph.
The corrected cards already describe different outcomes; their missing visual
distinction/context is a design judgment, not a claim that actual catalog copy
is identical. PostgreSQL eligibility was not read or modified.

### Screen and interaction inventory

All principal states were opened at 1440, 375 and 320 CSS pixels in light/dark.
Full-page captures were synthetic-safe, outside the repository. The successful
main matrix made 152 captures; the catalog/long-name follow-up made 32 (including
two rejected CDP captures); a focused 720px reflow follow-up made 10.
Representative full-size captures were visually opened for every screen category
below; automated capture of a duplicate viewport is not claimed as an independent
manual visual review. Findings below combine those inspected images with actual
interactions and source, not screenshot assertions alone.

| State / capture suffix | Actual entry and observation | Classification / coverage |
| --- | --- | --- |
| `zero` | `/`, successful unfiltered first-page list including archived, empty/no next page; browsing toolbar above welcome/tutorial | Rendered true-zero fixture; no auth/list backend proof |
| `nonempty`, `archived` | `/`, one active or archived row; Project link/table/count remain visible | Rendered existing-account states; archived-only is not zero |
| `search-empty`, `active-empty`, `error` | `/?q=missing`, `/?archived=false`, and failed list; filter recovery or inline error, no welcome | Rendered distinct safe branches; retain them in 363 |
| `starter`, `catalog-copy-starter` | `/projects/new`, 2x2 desktop/one-column mobile cards; native radio focused and selected with Space | Inspected both fixture variants; only current-copy variant informs product wording |
| `name`, `validation`, `catalog-copy-name` | Step 2; empty Continue focuses invalid name, visible error/ring; optional idea is single-line | Rendered and keyboard interaction; no request on stage validation |
| `review`, `catalog-copy-app-review` | Step 3; Basic DB optional/Off; App DB required/On, Accounts included/open-signup explanation | Rendered real copy with synthetic policy; no DB/backend claim |
| `pending`, `conflict`, `unknown` | Delayed POST, 409, or aborted response; Creating disabled; inline conflict; unknown offers Check Projects and blocks create/back | Rendered failure controls; conflict/unknown at 1440 and 320, both themes |
| `handoff` | Successful fixture POST replaces URL with `/projects/new?project_id=...`; focus on Project created; prompt plus Open Project/Guide | Actual existing transition with transient synthetic idea |
| `fresh-cold`, `used-cold-unclassifiable` | Open Project, then reload with same authorized DTO/cold runtime; both show resting canvas | History cannot be represented by current DTO; second capture is not proof of actual prior development |
| `ready` | Ready/running/available response plus separate iframe; visible Ready after load inspection | Synthetic presentation; in-frame input retained across desktop/mobile resize |
| `guide` | `/guide`, connection disclosure opened with Enter, ChatGPT selected | Real disclosure/provider composition; no external app opened or installation certified |
| `account`, `deployments` | `/account` synthetic email; selected Project deployment page without releases | Continuity review only; no unrelated redesign authorized |
| `long-name`, `short-height-review`, `short-height-unknown` | 83-character Unicode name; 360px-height actions focused/scrolled into view | Both themes, normal document scroll, no document horizontal overflow |

No horizontal document overflow, page errors or ensure calls were observed in
the successful matrices. This is selected reflow/interaction evidence, not whole
page WCAG certification. 720x450 layout is the reflow equivalent of a 1440x900
display at 200%; native browser-menu zoom was not exercised. Long-name output
wraps instead of truncating; at 320px it pushes the preview below the initial
viewport, reinforcing the need to reduce repeated headings rather than clip text.

### Before → desired → owner → proof contract

Paths below are relative to `apps/control-panel/src/` unless qualified.
The observed behavior is fact; the desired composition is the approved design
judgment in the experience document, not a measured conversion result.

| Before / concrete finding | Desired composition / accepting child | Existing owner to reuse | Proof required after implementation |
| --- | --- | --- | --- |
| Zero-account mobile page is about 2052px tall before selecting a provider; Search, archive and refresh precede welcome | Immediately expose first creation question at verified default zero landing (363) | `routes/_dashboard.index.tsx`, `projects-page.tsx`, `projectsQuery`, account scope | True-zero vs loading/error/filtered/archived/deep-link/account-race; replacement Back behavior |
| Creation's 624px inner desktop column floats within a 1360px canvas; small New Project shell title then separate question, no outcome/context panel | One dominant first/ordinary creation heading, short outcome, bounded 68–72rem decision/quiet-summary composition (364) | `app/dashboard-layout.tsx`, `contentVariants`, `SectionHeader`, current Form owner | Desktop/mobile light/dark actual composition; singular h1; values preserved across resize/theme |
| Current-copy cards differentiate by text but have identical text-only structure and no visible capability summary | Existing catalog-derived 2x2/one-column radio cards, recognizable owned icon, visible selected check, secondary technical disclosure (364) | `NewProjectPage`, catalog API/schema, native radio, existing Lucide | Keyboard/whole-card/disclosure targets; no auto-advance or alternative catalog/policy |
| Name stage gives no selected-starter context and restricts idea to a one-line Input | Presentation-only name stage with starter context, multiline idea and current privacy hint (364) | `form.Field`, Field/Input and existing textarea acquisition conventions | Textarea Enter inserts newline; invalid/no request; Back/Edit keeps values; idea excluded from API/cache |
| Review separates capability paragraphs and metadata; no direct Edit actions or sentence explaining what creation does | One compact true summary; included vs optional capability treatment; Edit and Back; Create prepares Project for agent (364) | Same Form/catalog data and explicit create payload | Correct App/other policy; one click/Enter submit; pending/conflict/unknown recovery preserved |
| Confirmation repeats metadata in another route and requires Open Project | Canonical Project destination with brief real receipt and next action (365) | Create result/cache/invalidation, typed Router, current scoped React lifetime | Known-success navigation failure cannot enable recreate; old URL authorized redirect; no idea in history/storage |
| Four-step welcome/expanded provider guide precedes creation; generic `<name>` prompt; handoff prompt lacks public ID | At most choose/connect/send groups in actual Project, exact public ID/name; Already connected hides explanation only (366) | `assistantGuides`, `AssistantConnection`, `SetupDetails`, `CopyBlock`, `buildProjectPrompt`, `assistantConnectionUrl` | Provider-source review; selected-only detail; clipboard fallback; no false connection/start/network effect |
| Fresh and hypothetical used-cold Project both show Your app → Working/Private tab → Working/Private heading → resting canvas | Not-started setup primary; started sleeping ordinary recovery; unknown neutral help; fewer repeated headings (367) | Authorized Project query/362 history, overview route, `WorkingApp`, unchanged `PreviewOpen` | History/runtime matrix; active setup focus retained on transition; no ensure/capability for guide |
| Ready app occupies separate independent frame; original inputs survive responsive resize | Keep frame primary across help/theme/resize; compact optional reconnect guidance (367) | Existing iframe/ref/key/readiness/capability ownership | Same DOM node/input, no extra preview request; retain CSP and exact host validation |

### State ownership and minimal backend handoff

Creation values belong to the single TanStack Form; React owns step and temporary
idea/created result; Query owns scoped catalog and Project data; Router owns URL.
`SessionView`/account scope fence private lifetime. Current success cache write
and explicit payload are sufficient; no new creation API is needed. The idea's
current owner unmounts on leaving the creation route: 365 needs a narrow
memory-only owner under verified identity spanning creation and Project siblings,
bound to account scope plus returned public Project ID. It must not store a
duplicate Project DTO, Form or Query state. Receipt presence must be distinct
from authorized identity read; refreshed current handoff presently still says
Project created, which is a source-backed false-receipt risk covered by 365.

`ProjectSelection` already owns the authorized Project query and blocks children
on unavailable/denied identity. 367 should expose/reuse that observation rather
than add a parallel backend or provider read. Pure overview composition chooses
history/help; `PreviewOpen` continues to own all readiness/capability/frame work.
Presentation-only starter/name/review components may be extracted under
`features/project-creation`, while `NewProjectPage` keeps Form/submit/inspection.
One feature-local Project setup panel reuses existing connection/copy/prompt
owners. No generic wizard, provider registry, completion store or new shell.

362 cannot reuse a complete existing signal. `projects` has timestamps, checkpoint
sequence/current checkpoint and deployment references, but no first-development
discriminator; a first admitted read/ensure may precede any checkpoint/deployment.
`ProjectsService.publicProject` and `ProjectResourceSchema` expose no history.
Rename/archive/database enablement also touch general activity. Maintenance DO
epochs represent dirty/checkpoint/retirement state, are not PostgreSQL product
history and have other callers: `project-sandbox.ts` invokes
`markProjectMutableActivity` as well as the IDE composition.

Use 362's smallest checked nullable persisted discriminator, new rows not_started,
legacy/missing response unknown, monotonic started. The exact insertion point is
`HeadlessIdeService.admitted`, after fresh `getAuthorizedActiveProject` under its
lease and before runtime entry; keep the current maintenance callback semantics
separate. Current admitted methods are outline/diagnostics/definition/references,
ensure/checkpoint/exec/readFile/readText/writeFile/editFile/listFiles. Observed methods are
state/logs/processes/previewUrl. Inspect maintenance/bootstrap callers in 362;
source reviewed here is not a DB migration/concurrency test.

### Preserved strengths, independent findings and verification

Keep the semantic light/dark palette, 5rem rail/mobile shell, readable selected
Project name, real radio selection, associated error/focus states, truthful
pending/inspect-first recovery, Guide disclosures/manual copy fallback, archived
table affordance and isolated preview. No observed clipping defect at normal
320px reflow. Account's restrained email/settings surface needs no change here.
Deployment empty view repeats release guidance in Production and empty history;
that is an unrelated low-priority composition judgment, deliberately outside
362–368. No additional task is needed to unblock this sequence.

Research checked current official
[GOV.UK question-page guidance](https://design-system.service.gov.uk/patterns/question-pages/),
[USWDS step indicator](https://designsystem.digital.gov/components/step-indicator/)
and [Playwright screenshot API](https://playwright.dev/docs/screenshots) against
the installed harness. They support explicit questions/actions, informative
progress and bounded actual-page captures; the VibeEasy destination/layout is
our approved product decision. Provider-specific setup instructions were only
rendered, not revalidated or certified; their research belongs to 366.

First failures: sandbox loopback bind denied (rerun with approved local execution);
mobile Guide locator hit the hidden rail span instead of visible h1 (corrected
the scratch locator, no product patch); initial placeholder catalog classification
corrected before findings; CDP-only zoom capture clipped stale layout (discarded,
replaced by ordinary 720px viewport proof). No clocks, retries, auth/CSP, theme,
product source or meaningful tests were altered. Optional montage tooling was
unavailable; individual original captures were opened directly. Build exited 0
with existing bundler warnings and a sandbox-denied Wrangler log write outside
the workspace; emitted assets were usable. No broad/full/cloud gate is required
or claimed for this review.

Docs impact: bounded review evidence here, first-project experience review status,
queue successor and verified execution notes in children. Docs/link validation
and `git diff --check` pass on the final documentation-only candidate.
Debug residues: removed the owned scratch runner and raw captures/manifest after
preserving these redacted observations; all owned browser runs and loopback servers
closed in teardown. Normal ignored build outputs/caches remain repository-owned;
no custom instrumentation/configuration or unresolved owned resource remains.
Next executable: **362**. Product changes and redesigned visual acceptance remain
queued; this review does not claim the target is implemented or deployed.
