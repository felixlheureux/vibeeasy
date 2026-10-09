# Task 362 — Truthful Project First-Development State

**Status:** Complete — 2026-10-09; local implementation and fresh deterministic acceptance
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

- [x] no unsupported historical inference; one durable state or proven equivalent with honest legacy unknown;
- [x] canonical authorized Project resource exposes safe state with explicit missing/skew behavior;
- [x] atomic first admitted use transitions once, after authorization; passive/metadata/setup paths do not;
- [x] concurrency, failure and later sleep/recovery never reset or falsely certify success;
- [x] real DB/admission/contract proof and bounded query/write cost are recorded;
- [x] fresh checks, docs and residue cleanup complete with no new service or side-effect loop.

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

## Implementation and evidence — 2026-10-09

- **Signal decision/authority:** no existing complete signal. Creation initializes
  activity; rename/archive/Database enablement also change it. Checkpoints and
  deployments omit sessions that only inspected source. Current runtime state
  loses history on sleep/replacement. Maintenance epochs track dirtiness/retirement
  and have a second `project-sandbox.ts` caller. PostgreSQL `projects.development_state`
  is therefore the sole durable discriminator.
- **Migration/compatibility:** generated Drizzle 0026 metadata and checked nullable
  text field. Migration adds the field without a default, then sets the default
  for future inserts, preserving all old rows as null. `publicProject` emits null
  as `unknown`; canonical `ProjectResourceSchema` defaults an omitted field to
  `unknown` and rejects invalid supplied values. No old history/backfill/resource
  mutation or timestamp fabrication. No hosted migration/deployment executed.
- **Admission/concurrency:** fresh active/membership authorization under the existing
  Project lease precedes `ProjectsService.markDevelopmentStarted`. The conditional
  UPDATE repeats active/membership predicates and converges null/not_started to
  started. Already-started authorized contexts issue no history query/write.
  Stale/concurrent contexts admit one row write; a skipped conditional update
  reauthorizes before runtime entry. No DB transaction spans provider work.
- **Exclusions:** state/logs/processes/preview use `observed`; Project get/list,
  rename/archive/reopen/Database enablement do not change history. Automatic
  checkpoint/retirement use their existing services through `sandbox/maintenance.ts`,
  bypassing developer admission. `markProjectMutableActivity` retains its existing
  dirty-state semantics, including its ProjectSandbox caller. Setup has no state
  mutation API. No provider polling, environment variable, timer or UI introduced.
- **Cost/failure:** collection mapping includes the selected scalar with no N+1
  query or sort/cursor change. The first normal transition costs one conditional
  UPDATE; later admitted uses cost no extra history work. Failure persisting history
  prevents maintenance/runtime entry; failure after admission retains started and
  the actual error. Source reads on later fresh runtime seams and archive/reopen
  preserve started. This is admission history, not success/assistant detection.
- **Research:** pinned Drizzle ORM 0.45.3 / Kit 0.31.4 and generated SQL inspected;
  official [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html)
  and [Drizzle constraints](https://orm.drizzle.team/docs/indexes-constraints)
  checked. Future-only SET DEFAULT versus populated ADD COLUMN default is proven
  by the actual ordinary migrator against pre-0026 rows. No provider API changed.
- **Focused proof:** contracts 9 files/58 tests passed; real PostgreSQL migration,
  original Projects service, historical Database capability and passive preview
  suites passed. Final admission suite 19/19 passed, including queued membership/
  archive rejection, lease rejection, unavailable DB/history persistence, source/
  ensure/edit/listFiles failure retention, passive/metadata exclusions and later
  source admission. Isolated migration suite proves concurrent independent
  connections and one row UPDATE through its fixture-owned audit trigger.
- **Initial failures:** sandboxed Docker access was unavailable; authorized local
  execution used the ordinary fixtures. Fixed a newly authored edit-call shape,
  added coordinator cancellation to the rejected-admission fixture, and narrowed
  historical capability projection to columns present at its old migration.
  No product clocks/retries/trust checks changed. Existing design-reference image
  markup received a formatting-only correction required by the repository gate.
  First fresh full gate stopped at Auth typecheck (21 successful / 29 scheduled,
  zero cached): the current native asset build could not find the dashboard copy
  of its retained shared `vibeeasy-logo.webp`. Focused asset checking then proved
  the canonical favicon was stale relative to the dashboard's already-approved
  current icon. Restored the exact retained logo copy, aligned shared favicon
  with the dashboard, and regenerated native assets. A decoded CSS comparison
  showed only the existing Brand's missing `.w-24` utility was added; the other
  asset change was the favicon. No theme, form, navigation or authentication
  behavior changed. `@vibeeasy/auth ui:check` passed; fresh full acceptance restarted.
  Second gate passed Auth/Platform Worker and Auth/PostgreSQL owners, then failed
  exactly the modern/legacy MCP surface fixtures: their handwritten sample Project
  omitted the newly required emitted field. Both actual SDK clients rejected the
  invalid current-server producer shape. Updated that sample to explicit unknown;
  kept output-schema validation and all protocol assertions intact. No public
  parser/producer or retry change was needed.
  The subsequent full PostgreSQL lane passed 472/475 tests and exposed two more
  historical-schema consumers plus the expected migration count (26 -> 27).
  Accounts backfill now selects only its historical capability column; retirement
  seeds/compares the explicit old schema and separately asserts unknown after
  upgrade. All ownership vetoes and preservation assertions remain. Focused
  migration/Accounts/retirement tests passed 3/3. The full historical-schema
  fixture inventory was reviewed before another broad run. Tooling typecheck
  passed; root loopback tests required unsandboxed local listener permission.
- **Docs impact:** architecture.md, code-architecture.md, agent-interface.md,
  first-project-experience.md and testing.md updated for durable history,
  compatibility/admission ownership and real proof. Platform typecheck,
  architecture and docs checks passed. Final fresh `corepack pnpm check --summarize`
  passed **32/32 tasks, zero cached, 1,861 tests**, in 3m4.739s. Platform integration
  passed 41 files/475 tests; root/AX passed 31 files/318 tests; Platform unit and
  modern/legacy MCP passed 63 files/588 tests. Normal Turbo summary retained at
  `.turbo/runs/3KTQe9Hkgm0lDyXB0jn1MlhRj3i.json`.
- **Debug residues:** no product probes/bypasses/scratch routes. Test clients,
  isolated databases, trigger DDL and temporary migration copies use owned cleanup;
  local Testcontainers stopped on completion. Temporary context/CSS comparison
  files and acceptance logs removed after recording bounded outcomes here. Normal
  ignored build outputs and Turbo acceptance diagnostics remain owned by repository
  tooling; no debugging overrides, unresolved owned resources or cloud effects.
  Final tracked/untracked diff audited; only intentional state/tests/docs and the
  documented baseline asset/format repairs remain. **Next executable: 363.**
