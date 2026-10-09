# Task 362 — Truthful Project First-Development State

**Status:** Queued
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** [361](361-first-project-flow-and-rendered-design-review.md).
**Successor:** [363](363-empty-account-direct-project-entry.md).

## Task-size gate / goal

One invariant: the authorized Project resource can distinguish not-started, started and unknown development history without provider reads, browser claims or current-runtime guesses. At most three coupled milestones across existing durable Project state, admitted IDE operation and canonical projection. This is not an onboarding-event service or assistant-connection detector.

## Required context / exact starting map

Read experience state semantics, AGENTS, code-architecture/contracts, configuration and debugging rules. Inspect:

```text
packages/db/src/schema/projects.ts
  createdAt/updatedAt/lastActivityAt, checkpoint and deployment references
apps/platform/src/projects/service.ts
  publicProject, create, get/queryProjects, rename/archive/enableDatabase
apps/platform/src/ide/service.ts
  HeadlessIdeService.admitted, observed and markMutableActivity invocation
apps/platform/src/ide/admitted-operations.ts and actual composition of markMutableActivity
packages/contracts/                 # find ProjectResourceSchema and public exports via current imports
apps/platform/tests/integration/projects*.integration.test.ts
apps/platform/src/ide/              # existing admission/authorization tests and narrow runtime fixture
```

At baseline `lastActivityAt` initializes on creation and changes for rename/archive/enablement. `HeadlessIdeService.admitted` reauthorizes after lease admission, persists mutable activity, then enters operations; `state/logs/processes/previewUrl` use `observed`. These are not interchangeable. Trace all callers before changing the mutable callback, including maintenance and automatic checkpoint paths.

361 confirmed no complete existing history signal at revision `932ea16554d31ebaeb7991d400fa5274b101dced`. Inspect `packages/contracts/src/projects.ts` for the public schema and `apps/platform/src/sandbox/ide-service.ts` for admission composition. The maintenance callback also has a `project-sandbox.ts` caller and represents dirty/retirement epochs, so keep its semantics separate from the new PostgreSQL transition. Current admitted methods include source inspection and `listFiles`; there is no `stop`/`recover` method on `HeadlessIdeService`. Re-read current source before wiring all exclusions.

## Locked semantics and smallest implementation

Reuse an existing durable complete monotonic signal only if the 361/current source evidence proves exactly these semantics. Otherwise add **one nullable checked discriminator** to Project persistence, for example `development_state` with `not_started | started`, null meaning legacy unknown. In an additive migration, add it without a populated default for old rows, then set the default for future Project creation. Do not relabel all old rows not_started or invent timestamps. A check constraint limits values. Existing equivalent state may remove the need for a migration; the public semantics below remain fixed.

Expose one canonical public enum `development_state: not_started | started | unknown` through the existing Project resource projection/schema. Missing field during supported version skew must be interpreted as unknown, never not_started; specify parser compatibility at the actual contract owner. Do not add a second dashboard endpoint, browser-derived DTO, per-project schema query, or provider polling. Preserve list bounds/order and authorization.

Set started monotonically when a **freshly authorized, lease-admitted developer operation is about to enter runtime work**. First source inspection or explicit ensure counts because these are deliberate development use; this is not proof of an edit/build or connected provider. Passive reads, preview status, Project create/rename/archive/DB capability, copy/open/setup clicks, and automatic bootstrap/retirement maintenance do not count. Integrate at `HeadlessIdeService.admitted` after reauthorization using the current DB lifetime and existing mutation path; do not attach blindly to a callback also used outside that path. Keep the mutation bounded/idempotent and avoid extra writes once already started.

Failure after admission leaves started with its actual separate failure; it must not reset the history or fabricate success. Unknown remote results are not retried to stamp a UI flag. Runtime sleep/replacement/checkpoint restore and archive/reopen never clear started. No timestamp equality heuristics, seeded checkpoint counts, client completion API, stored provider name, event log or backfill touching customer resources.

## Engineering-quality gate

A/B: Project persistence/ProjectsService/public schema and admitted IDE remain authority, not transport business logic. C: atomic conditional transition under current authorization/lease; concurrent admissions converge, no check-then-act or external call in DB transaction. D: no user can mark another Project or obtain its history; history is public-safe but not authorization/connection/readiness. E: verify installed Drizzle/Postgres nullable/default migration semantics and actual admission composition; no provider research/upgrade needed. F: no new runtime env/clock/polling/quota. G: real PostgreSQL schema/service proof, actual admission-path no-effect/transition tests, schema-derived clients and independent server validation. No UI implementation here.

## Milestone 1 — Evidence and durable/public contract

Trace all possible existing candidate signals and record whether one is sufficient; never accept current workspace resting as history. Implement the smallest state/default/check and canonical public projection, including unknown legacy/skew semantics. Update consumers/fixtures strictly enough to compile without pretending legacy is new. Preserve existing migrations and template data.

**Validate:** fresh create -> not_started, old row -> unknown, started row remains started; bad enum rejected; authorized read/list emit one valid shape and forbidden caller is denied; zero provider interaction.

## Milestone 2 — One admitted transition owner

Wire a conditional transition into the established admitted path, after the fresh authorization and before invoking developer runtime work. Use existing DB scope/lease and dirty-state ownership correctly; keep general activity/checkpoint logic intact. Do not call the service twice or create another queue/lease.

**Validate:** first admitted source/read/ensure/edit path marks started; duplicate/concurrent callers converge; unauthorized/archived/admission-rejected calls do not mark; state/logs/preview/list/rename/setup observations don't mark. A controlled post-admission failure retains started and the original error. No hidden replay or customer mutation occurs to establish the state.

## Milestone 3 — Persistence/skew regression and docs

Prove subsequent passive reads, sleep/recovery observations and archive/reopen preserve state using existing local real DB and owned runtime seams; a physical hosted reset is unnecessary for a PostgreSQL-owned scalar. Update current contract/experience semantics and real type/serialization users. Inspect query count/shape to avoid N+1 history reads. Remove probes and capture focused evidence before final gate.

## Failure cases / verification

Unknown/missing history -> unknown; never force initial guide. State update fails before developer action -> preserve existing safe service failure semantics, no silent effect/retry. Authorization changes during queue wait -> no mark/runtime. Legacy backfill uncertainty -> remain unknown. Existing mutable callback used by maintenance -> keep separate narrow admitted ownership, don't change maintenance meaning.

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/projects.integration.test.ts
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

Also run actual new selected migration/contract/admission tests via their current discovery. Final scopes are completion obligations, not per-edit commands. No deployment, production migration, cloud account or browser analytics.

## Acceptance criteria

- [ ] no unsupported historical inference; one durable state or proven equivalent with honest legacy unknown;
- [ ] canonical authorized Project resource exposes safe state with explicit missing/skew behavior;
- [ ] atomic first admitted use transitions once, after authorization; passive/metadata/setup paths do not;
- [ ] concurrency, failure and later sleep/recovery never reset or falsely certify success;
- [ ] real DB/admission/contract proof and bounded query/write cost are recorded;
- [ ] fresh checks, docs and residue cleanup complete with no new service or side-effect loop.

## Stop / report

Stop at the state contract. UI selection and agent instructions are later tasks.

```text
Existing-signal decision and exact state owner:
Migration/default/legacy and wire compatibility:
Admission transition, exclusions and concurrency:
Real tests / no-provider-effects / query cost:
Failures and recovery semantics:
Docs and fresh gate:
Debug residues removed / retained with owner / unresolved:
```
