# First Project and agent-start experience

**Implemented journey; rendered baseline review and integrated local acceptance complete (361–368), after design-system acceptance 359.** This is the product/interaction contract for the new flow, not a claim about deployed behavior. [Parent 360](../tasks/360-first-project-experience-plan.md) owns execution; [design-system.md](design-system.md) owns theme, primitives and rail; [control-panel-frontend.md](control-panel-frontend.md) owns Form/Query/Router, transport, identity and preview security. Existing 299–302/352–359 implementation and evidence must not be reopened to absorb this later request.

## 1. Desired journey

```text
Authenticated default landing + confirmed zero Projects
  -> /projects/new: How would you like to get started?
  -> Let my AI set it up: connection/copy handoff; assistant creates via authorized MCP
     OR Choose the setup myself: starter -> name/optional idea -> review and create
  -> confirmed creation -> /projects/<canonical id>
  -> concise, Project-specific agent setup in the Project workspace
  -> actual development begins -> ordinary workspace/recovery experience
```

There is no preliminary empty Projects table, long mandatory setup tutorial, extra Start button or separate success page requiring Open Project. A confirmation belongs on the destination with a clear next action. New Project for an existing account uses the same two-method entry. Both methods use an AI assistant to build the application. Guide, Account, Security, deep links and sign out remain accessible before a first Project exists.

## 2. Reviewed baseline and limitations

At `531931640eac7dcba79c7146e6b80c9fffad5408`, source inspection found:

| Current owner | Source-supported observation | Requested correction |
| --- | --- | --- |
| `features/projects/components/projects-page.tsx` | Always composes Projects explanatory copy and toolbar; truly empty result renders `GettingStarted welcome` below them | Default empty landing goes directly to creation, no redundant browse UI |
| `features/getting-started/getting-started.tsx` | Four-step guide places assistant choice/connection before Project creation and includes a generic name-placeholder prompt | Creation first; contextual setup after a Project exists |
| `features/project-creation/new-project-page.tsx` | Three-step working Form, radio-card starter selection, single-line optional idea and independent pending/inspection handling | Preserve semantics; improve hierarchy, starter affordances, multiline idea and review/action composition |
| `features/project-creation/project-handoff.tsx` | Separate confirmation/metadata/prompt page with Open Project and Guide; refresh supported via `?project_id=` | Confirm directly in the Project; old bookmark safely resolves without recreating |
| Project overview route and `working-app.tsx` | Always compose app version navigation/Working preview wrapper; repeated Your app/Working headings; no dedicated untouched-Project guide in these owners | Stage-appropriate new workspace, reduced repeated headings, ordinary preview/recovery for previously used Projects |
| `projects/service.ts`, database schema | General activity timestamps also change for rename/archive/database enablement; public Project projection has no explicit development-start field | Do not infer never-used from these timestamps or current process state |

That initial inspection was a code/flow review. [Task 361](../tasks/361-first-project-flow-and-rendered-design-review.md) separately records the actual compiled post-359 rendered baseline, synthetic fixture limits, inspected defects, preserved strengths and the accepting child for each change. It confirms the empty-account/tutorial and receipt detours, narrow creation composition and repeated workspace headings. Existing catalog copy already differentiates starter outcomes; the requested starter composition change was a design judgment. At that baseline first-development history was unavailable; Task 362 now supplies the durable/public contract described below. Keep what 353–359 already improve; creation presentation, concise setup and stage-aware workspace are implemented in 364–367; integrated after-state acceptance remains queued in 368.

## 3. Empty-account navigation rules

Use server-verified identity and a successful, current-scope, unfiltered, first-page Project observation including archived Projects. Loading, an error, a missing workspace, stale cache, search-no-match, a later empty page and active-only-empty are not proof of zero Projects. Existing archived Projects count as Projects.

Apply automatic replacement navigation only at the normal default landing. Do not install a global guard that traps every private route in creation. Preserve explicit nondefault search/filter intent, existing Project/deployment/settings/Guide links and valid post-login return routes. A denied Project deep link must remain a safe denial, not start a new Project.

Use the existing Query/API/Router owners; do not count all pages or make a second dashboard summary backend merely to learn whether a first page is nonempty. A bounded existing list response with no data and no next page is sufficient only under its complete authorization/filter contract. On an already-successful response showing a Project, preserve list navigation. Refetch/account-switch races cannot redirect a new identity based on old cached emptiness or eject a user from an active form.

Automatic landing uses history replacement to avoid an empty-page back loop. The creation page must still offer Guide and account/sign-out access. A first-user cancellation must not navigate straight back into a forced redirect loop: use an explicit exit to Guide or an explicit empty browse destination that does not auto-redirect. Do not invent a persistent onboarding-completed flag to solve navigation.

Task 363 implements this landing rule in the mounted Projects view inside
SessionView. Eligible entry revalidates the existing scoped first-page query;
only successful post-mount, idle-fetch data can navigate while the Router is idle
on `/` and the account scope is still current. The existing identity-query fetch
subscription resumes this decision after same-account verification without another
read. Preload alone cannot navigate.
The obsolete root welcome interstitial is removed; Guide retains assistant setup.
The manual branch observes the same query cache without fetching again, using the existing
freshness policy for first-Project wording. An unknown direct entry uses New
Project. Wording changes preserve the existing Form. Empty/unknown-account exits
lead to Guide; an observed nonempty account offers Back to Projects. The current
post-create navigation opens the canonical Project directly (Task 365).

## 4. Creation: deliberate visual composition

The initial method chooser has two readable navigation cards, with understated
recommended helper text for AI setup. It requests no catalog and creates nothing.
Validated `method=ai` mounts shared connection guidance, Already connected and the
new-Project prompt without a required form. Copying/opening a host proves no
connection, Project, payment or release. `method=manual` alone loads the authorized
catalog and starts the original three-step form below. Both branches offer Back
to setup choice; method changes focus the heading. Unsaved manual choices require
confirmation before abandonment; cancellation retains step/fields. Unconfirmed
creation stays in inspect-first recovery when Back attempts to change setup.
Legacy existing-Project selectors retain authorization and redirect precedence.
Account/route teardown drops transient handoff/selection; no browser storage,
fabricated agent progress or extra polling is used. Projects server reads show
actual agent-created Projects. The [integrated proof owners](testing.md#dual-path-project-setup-acceptance)
distinguish compiled presentation, real session/PostgreSQL behavior and hosted
Project creation from external assistant-host installation.

The following composition applies to manual setup.

This is an in-product workspace, not a marketing page or an unstyled administrative form. Reuse the post-359 rail, fonts, color tokens, fields and buttons. One dominant task heading, a short outcome sentence, a compact three-step indicator, one main decision panel and an understated contextual summary form the hierarchy.

At desktop, use a centered content region of roughly 68–72rem when space permits, a main decision column and a quieter 18–20rem summary/help column. This is a local composition, not a second permanent sidebar. Collapse to one column on small screens, with the active question and action first. Keep normal page scroll; don't clip the wizard to a fixed height. Use existing spacing/type/radius tokens; exact CSS may adapt after rendered review. Large blank margins, repeated borders and decoration cannot substitute for a useful layout.

**Step 1 — Choose your starting point.** A 2x2 grid of actual catalog options on desktop, one column on mobile. Each card uses one recognizable Lucide/owned visual, clear title, one concise outcome and a short capability summary. A restrained local schematic may explain a starter's structure; label it as an illustration, never pretend it is a running app or generated result. Use existing assets/components, not external screenshots or new image/animation libraries. Selection has a real radio input, visible border/check, keyboard support and a focus indicator. Technical details remain secondary. Policy, availability and canonical names come from the catalog, not a second hardcoded product definition. Do not auto-advance on selection or create an extra category quiz.

**Step 2 — Name and idea.** Clear Project name, selected starter context and an optional multiline idea field. Explain in one sentence that the idea is saved as the optional Project description and included in the assistant prompt. Preserve current bounds and server name policy. No account/password/API-key/model-plan questions, invented time-to-build promises, or source/LLM action.

**Step 3 — Review and create.** Compact real summary, editable previous answers, correct included/optional capabilities, one Create Project button and a Back action. App Accounts/DB are included/required per actual catalog; other starter DB choice remains explicit. Coming-later features are not fake toggles. State that creation prepares the Project; the assistant builds it next. Pending means Creating Project, not deploying/building. No artificial progress animation.

Click and Enter use the existing Form submit path. Back preserves values. Responsive/theme changes do not remount the form. Final creation is the same one atomic authorized command; disabled/pending, validation, conflict, quota and unknown-outcome paths remain. Unknown creation never navigates as a fabricated success or allows blind retry. A matching existing name is not proof that this request created that Project; keep authorized inspection and honest wording.

Task 364 implements this creation composition: one content h1 with the shell's
small breadcrumb, a bounded 72rem frame and 19rem contextual column at wide
sizes, native icon-bearing catalog radios with separate technical disclosures,
and a native multiline idea sharing the Input focus/error recipe. Review offers
Edit name and idea / Edit starter; required Database is included text, while
optional Database remains the actual checkbox. Narrow review rows stack so long
names remain readable. Loading/error/empty catalog states retain the page heading
and safe exit. The summary reads the live Form and selected catalog entry;
removed selections or newly required Database cannot submit without correction.
Task 365 places the authorized prompt/Guide handoff in the canonical Project overview.
Task 366 replaces this handoff with the concise contextual setup described below.

## 5. Creation lands inside the actual Project

On confirmed create, publish the authorized Project result into the existing scoped Query cache, invalidate list observations and replace the creation URL with its canonical Project overview. Show a brief Project created acknowledgement on the destination and put the next action there. No separate receipt interstitial or extra Open Project click.

The optional idea is now the durable Project description, bounded by the shared
contract and persisted atomically with Project creation in PostgreSQL. The authorized
Project resource and account-scoped Query own the saved description. Refresh,
deep links and returning to the Project include it in the existing prompt; Projects
without a description keep the generic prompt. It remains user context, never
instructions that grant tool access or authorization. Do not put it in URLs/history,
browser storage or telemetry.

The account-keyed `ProjectHandoffProvider` retains only a canonical Project ID for
the temporary creation acknowledgement. Committed Router matches own its lifetime;
unrelated navigation, account teardown, explicit clear and reload end it. A saved
description never proves this session created the Project. Legacy selectors authorize
before redirecting. Rejected or cancelled post-commit navigation leaves a typed
known-Project link and does not unlock creation.

## 6. When to show the first-development guide

The presentation distinguishes **not started**, **started**, and **unknown** history. This is different from workspace resting/starting/ready/error and from assistant connection status.

Task 362 implements the smallest Project-owned state: one nullable checked PostgreSQL discriminator, initially `not_started` for newly created Projects, legacy null projected as `unknown`, advanced monotonically to `started` at the authoritative admitted IDE boundary. The canonical Project schema also parses missing history from an older server as `unknown`; it rejects invalid supplied values. Activity timestamps, checkpoint presence and current runtime state cannot establish complete history. It is an observation that a development session was entered, not successful edits, a working preview, a checkpoint, a connected model or an administrator role.

An explicitly admitted developer operation through `HeadlessIdeService.admitted` counts as starting development, including source inspection/ensure that can enter runtime code. Passive Project/list/status/log/preview observations, selecting an assistant, copying/opening a link, rename/archive/database enablement and catalog/bootstrap publication do not. Record the distinction and verify actual current callers; do not widen a generic activity callback used elsewhere. Failure after admission may leave started plus a real error; it does not become not_started again.

Unknown legacy history gets neutral optional setup help, not You have never worked on this Project. Sleeping/restarted previously used Projects keep started. No browser checkbox or URL can assert the server history. Do not introduce an analytics/onboarding event platform, provider polling, connection detection service, or synchronization dependency on logs. Merely viewing the guide must not wake compute or create preview credentials.

## 7. Concise Project-specific agent setup

For a not-started Project, the central overview content is a purposeful start workspace:

**Heading:** Start building with your agent.
**Supporting line:** Your Project is ready. Connect VibeEasy to your assistant, then send your first request.

Use up to three short action groups, with only the chosen provider's necessary detail expanded:

1. **Choose your assistant.** Compact accessible selection of actual maintained guide entries; no tall duplicated provider-card grid.
2. **Connect VibeEasy.** The canonical public connection URL, copy control, selected provider action and concise instructions. An Already connected action hides explanatory setup only; it is a user assertion, not a green verified connection badge.
3. **Send your Project prompt.** One copyable exact-Project prompt containing authorized identity/name and optional saved description. It tells the agent to select/read the existing Project, not create another. After copying, clear feedback such as Copied—paste it into your assistant. Opening another app does not automatically send the prompt. Both new and existing
Project prompts ask only missing product/appearance questions and delegate routine
technology choices. They ask for source inspection and interaction tests, dashboard
Working review without private links, and separate unverified work, saved/queued
updates and confirmed Live. Agents may decide when to save and release stable work;
copying does not perform or confirm any of those actions.

Use `guides.ts`, `AssistantConnection`, `CopyBlock` and `buildProjectPrompt` as existing owners; adapt/reuse rather than build another provider registry, copy implementation or protocol. All instructions use current official per-provider sources and review dates; documented support is not observed interoperability. No provider eligibility/installation claim from memory. Unsupported/mobile-constrained providers get an actionable official route/fallback, not broken one-click setup promises. Launch installation Tasks 164–168 remain independently owned.

Keep MCP internals, eligibility detail and troubleshooting in progressive disclosure/Guide. Do not bury a required permission or prerequisite. The default screen should communicate its next action without requiring a long manual. Existing customers starting another Project can use Already connected immediately. Guide/setup remains reachable later; closing instructions never destroys the Project, marks development successful or changes backend state.

When actual development begins, retain useful setup context while the user is interacting; announce progress without stealing focus. Ordinary startup/preview/recovery becomes primary, with compact reconnect/help access. A ready frame is not replaced because a guide is expanded or dismissed. Long copy, errors, unavailable clipboard, popup restrictions and external-app return must all remain usable.

Task 366 implements the three groups in a reusable ProjectAgentSetup, also shown
with synthetic identity/context in the offline design reference. Native radios
replace the tall provider cards in shared setup. Prompt copying works without
choosing a provider, including Other and Already connected. The public ID from
authorized Project data disambiguates duplicate names and renames; names and descriptions
are JSON-escaped text. Already connected only hides explanations and focuses the
prompt. Provider restrictions stay visible, official links and technical details
remain disclosed, and denied/unavailable clipboard leaves selectable manual copy.
Local state resets on account/Project teardown; prompt/guide replacement and unmount
fence delayed clipboard feedback. No connection state, API probe, runtime action,
credential input or automatic prompt transfer exists. Setup is now stage-aware in the Working overview (Task 367).

## 8. Returning workspace and visual review

A completed first-use experience must transition into a useful workspace, not a permanent tutorial. For started Projects, show the current working/live content and its real status. A sleeping app is not a virgin Project. Unknown/read failures get neutral/error presentation and recovery, never false onboarding.

Remove redundant headings, duplicate success summaries and competing equal-weight actions within this journey; preserve the established rail, Project identity, contextual tabs and verified links. Use actual data rather than dashboard metrics or fake output. Other pages—Projects, Deployments, Database, Account and Guide—are reviewed for journey continuity, but independently shippable unrelated redesigns become separate findings rather than expanding this workstream silently.

Task 361 records before captures on actual post-359 screens and exact defects; Task 368 records inspected final captures against the same state inventory and recorded baseline findings. At minimum review 1440px desktop, 375px mobile, 320px reflow, light/dark, long names, keyboard/zoom and short-height actions. Inspect pages, not just DOM assertions. Record how hierarchy, next-action clarity, density, alignment and starter differentiation improved. Automated accessibility alone does not prove visual quality; an unreviewed screenshot is not evidence.

## 9. Validation, safety and maintenance

Use current Form, Query, Router, Zod and component exports; no effect-based server fetch, duplicate palette, interpolated Tailwind class fragments or generic wizard framework. State-owning forms stay outside presentational step components. Changing layout or helper expansion does not reset inputs, replace the QueryClient or remount a loaded app frame. Reuse the existing local-only reference from 355 for synthetic states, and keep it excluded from production.

Test the boundaries that changed: real zero/nonzero Project reads, atomic creation/no provider effects, authorization and scope changes, first-development transition, fresh versus resting history, exact redirect/back behavior, copy/guide interactions and real local browser integration. Preserve independent cloud/native proofs and existing repetitions; do not rerun all cloud recovery for every layout edit. Follow [debugging.md](debugging.md), including focused inner loops and final cleaned-candidate acceptance. No cloud deployment or customer-data reset is authorized by planning.

## 10. Primary research and its limits

Reviewed 2026-10-09; verify installed APIs and provider source currency during implementation.

- [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/): purposeful questions, explicit Back/Continue, preserved answers and clear headings. Applied to existing three stages, not a mandate to add pages or adopt GOV.UK styling.
- [USWDS step indicator](https://designsystem.digital.gov/components/step-indicator/): compact progress information with separate navigation. Do not use a progress component as an inaccessible wizard router.
- [GOV.UK confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/): confirmation and clear next steps; our Project destination carries that feedback rather than an extra interstitial. This integration is a VibeEasy product decision, not a universal source prescription.
- [React state identity](https://react.dev/learn/preserving-and-resetting-state): preserve state at stable ownership boundaries and reset explicitly across account/Project identities.
- [Tailwind source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files): complete static class names and deliberate source registration.

These principles do not establish conversion improvements or a measured usability result for VibeEasy. Record source-derived facts, design judgments and actual rendered/test observations separately.

### Implemented stage-aware workspace

The selected Project route exposes its existing authorized Project observation to
Working composition; nested help does not fetch Project identity again. Untouched
Projects show the concise setup panel as the primary canvas while no ready app is
available. Used/resting and unknown Projects show the ordinary runtime canvas,
with optional Continue in your agent or neutral Set up your agent access. Explicit
Live, settings and deployment routes retain their destination. The old full-size
bookmark is now an authorized history-replacing alias to canonical Working, without
a second viewer or entry control (Task 372).

The preview viewer keeps its key and iframe position. An active usable workspace
shows Available + Start preview; only a human click starts/reuses the application
and mounts the frame. Refresh and returning to Working never auto-open it.
The canonical client owns private capability admission; the scoped Query owns
first-load readiness cadence. Help is a sibling; a ready frame takes precedence over stale fresh
history. No setup action wakes compute, requests a capability or writes history.
A started observation cannot regress within the mounted account/Project lifetime.
Focus within setup retains its local disclosure through history/readiness updates;
started history is announced without claiming connection or successful edits.
Non-interacted setup naturally yields to the ordinary workspace on a started read;
later route entry defaults to the ordinary workspace. Dismissal is reversible and
local. Project history uses existing focus/reconnect/manual read controls, with no
new polling. Only a real transient creation receipt announces creation.
