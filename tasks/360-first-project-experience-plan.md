# Task 360 — First Project to First Agent Session

**Type:** Parent plan; do not assign as one implementation task.
**Status:** Complete 2026-10-09 — 361–368 implemented and locally accepted; hosted rollout is not claimed.
**Priority:** P0 within the post-359 UX workstream.
**Baseline:** `531931640eac7dcba79c7146e6b80c9fffad5408`; 353 complete, remaining design-system work separate.
**Initial review child:** [361](361-first-project-flow-and-rendered-design-review.md).
**Final acceptance:** [368](368-first-project-experience-acceptance.md).

## Approved outcome

An account with no Projects lands directly in a polished first-Project creation experience. Confirmed creation opens the actual Project. A Project that has not entered development shows concise, contextual agent setup; a returning/sleeping Project gets the ordinary workspace, not the beginner tutorial. The user also requested actual flow and visual review because existing views feel too basic. [docs/first-project-experience.md](../docs/first-project-experience.md) locks the interaction/copy/composition contract and distinguishes source findings from pending rendered review.

This is more than adjusting card borders, but is not a second design system, new onboarding platform, authentication product or provider connector. Reuse completed 352–359, current Form/Query/Router ownership, existing creation transport and setup content. Do not implement these changed product transitions in another agent's 354–359 task.

## Required sequence

```text
359 -> 361 -> 362 -> 363 -> 364 -> 365 -> 366 -> 367 -> 368
-> late API audit 37 and its release-blocking findings
-> Sentry 111–113 -> existing test-performance 323–345
```

| Child | Single outcome | Boundary |
| --- | --- | --- |
| [361](361-first-project-flow-and-rendered-design-review.md) | Actual post-359 screen/flow baseline and implementation composition contract | Local rendered review, no production implementation |
| [362](362-project-first-development-state.md) | Truthful durable first-development classification | Existing Project/IDE/contract path, no onboarding service |
| [363](363-empty-account-direct-project-entry.md) | True empty landing routes directly into creation | Scoped Query result and Router entry |
| [364](364-polished-project-creation-steps.md) | Cohesive starter/name/review wizard presentation | Existing creation Form and presentational steps |
| [365](365-project-destination-creation-handoff.md) | Success enters the Project with safe transient handoff | Creation outcome, Router, scoped memory |
| [366](366-concise-project-agent-setup.md) | Compact reusable Project-specific connection/prompt UI | Current guide/copy/prompt owners |
| [367](367-project-stage-aware-workspace-experience.md) | Appropriate first-use versus returning workspace | Overview composition and existing preview lifetime |
| [368](368-first-project-experience-acceptance.md) | Combined functional, privacy, accessibility and visual proof | Existing local/backend/browser owners |

One child at a time. Dependencies do not imply a request to run all expensive gates after every edit. If an implementation exceeds the template's 1–3 coupled boundaries/three milestones or ~8–10 substantive files, split before coding and preserve order here and in README. Discovery of an unrelated defect is not authorization for a broad redesign.

## Source-backed issues, not unobserved visual claims

At baseline: ProjectsPage retains toolbar/browse content above empty-account GettingStarted; GettingStarted presents assistant setup before creation; NewProjectPage has a real three-step form but a single-line optional idea and success at `/projects/new?project_id=...`; ProjectHandoff asks for another Open Project click; WorkingApp/overview always compose the preview path without explicit first-development history. General activity timestamps are changed by rename/archive/DB enable, so they cannot safely supply that history. Task 361 must verify what survives 359 and inspect actual rendered results.

## Locked product/safety scope

- Empty means verified current account, successful unfiltered first-page observation including archived, zero results/no more pages. Never mistake loading/error/filter emptiness for a new account or hijack deep links.
- Creation starts immediately with Create your first Project on the actual `/projects/new` form. Keep the existing three semantic stages and catalog policy, no extra welcome click or mandatory assistant connection before creation.
- Confirmed creation navigates to canonical Project overview. No extra receipt screen, no duplicate mutation after unknown/failed navigation, no idea in URL/history/storage/Query/telemetry.
- Not-started Project -> concise choose/connect/send-prompt help. First-development evidence is durable and monotonic, never a cookie/checkbox/current-cold-state guess. Legacy unknown remains honest. Starting development is not successful build or provider connection verification.
- Reuse canonical assistant guides, public connection URL, copy fallback and prompt builder. Existing-Project identity is explicit; the agent must not create a second Project. External app opening/copy is not an authenticated handshake.
- Preserve actual catalog/DB/Accounts policy, no-compute creation, server authorization, unknown-outcome inspection, private preview capability, same-frame HMR, working/live separation and current deployment continuity.
- Keep post-359 semantic palette, narrow rail and shared components. No Sentry palette, second nav/sidebar, new component library or generated/customer app redesign.
- Active form/guide interaction keeps useful state; account/Project change clears private/transient data. No persisted completion, provider probing or implicit ensure just to render onboarding.

## Visual quality and anti-drift gates

Each UI child names exact state/copy/layout/owner requirements, not merely 'modern' or 'nice'. The actual local post-359 reference must show the before/after journey on desktop/mobile and light/dark. User-visible improvements include differentiated selectable starter cards, stronger hierarchy, one clear action, useful review summary, immediate destination confirmation and a compact setup workspace instead of stacked tutorials/empty preview warnings.

Do not fulfill the request with arbitrary extra colors, oversized whitespace, generic analytics cards, decorative motion or a new checklist service. Readable details/error/unknown states matter as much as the happy screenshot. Do not copy private content from the earlier Sentry screenshot. Use synthetic names and examples, private bounded artifacts and explicit residue cleanup.

## Research / rule-owner-proof

Use the primary sources in the experience doc for questions/progress/confirmation, React state identity and static Tailwind classes. Recheck exact current provider documentation only in 366 for instructions that change; launch installation tasks remain independent. No claim of conversion/usability improvement without measurement. Design judgment and observed failure must be labelled separately.

Form -> existing NewProjectPage/schema -> invalid/no request and click/Enter one create. Routing -> scoped first-page/typed Router -> empty/error/deep-link/account race matrix. Project history -> durable existing service -> real PostgreSQL monotonicity and passive-read no effect. Setup -> current guide/copy/prompt -> exact ID/privacy/clipboard/no-false-connection proof. Visual -> actual rendered review, not source snapshots.

## Documentation and historical scope

This request explicitly changes the presentation/arrival behavior previously accepted in 300/302 and preserved through 359. Keep their completed evidence intact. Amend only successor pointers and forward-looking instructions now; implementation updates current frontend/Guide/testing descriptions when behavior lands. `docs/first-project-experience.md` is a queued target, not deployed truth. Root queue remains authoritative.

## Completion and stop condition

Close when 361–368 provide a coherent reviewed journey, accurate first-development state, no side-effect/navigation/privacy regressions, focused and required fresh validation, and clean owned resources. Do not claim a local fixture proves a provider installation or a screenshot proves authorization. Do not launch cloud deployments or customer migrations under this planning change.

```text
Children/effective revisions:
Actual before/after screen and state inventory:
Empty landing/deep-link/account isolation:
Creation/unknown outcome/destination and transient idea:
Durable first-development semantics and legacy handling:
Guide/prompt/provider claims and privacy:
Returning workspace/iframe/working-live preservation:
Local/backend/browser/full-gate evidence and limitations:
Docs/queue and debug-residue status:
Narrow follow-ups intentionally not absorbed:
```


## Completion record

Children 361–367 and integrated [368](368-first-project-experience-acceptance.md)
are complete. The final product source is `1210989` plus 368's explicit local
acceptance/test/docs changes: verified zero entry, one canonical creation,
private transient exact-Project prompt, real PostgreSQL admission history and
stage-aware returning workspace. Final actual local session/BFF/DB journey,
controlled admitted source inspection, compiled Chromium failure/privacy/Form/
iframe/reflow matrix and representative inspected visuals passed. Fresh final
repository gate passed 32/32 tasks, zero cached, 1,901 tests. Exact owned cleanup
completed; hosted rollout/recovery/provider installation remains unclaimed and
independent suites remain intact. No onboarding service or redesign beyond the
approved shared components was added. Next is late Task 37's bounded API audit.
