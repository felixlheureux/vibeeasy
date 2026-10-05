# Task 251 — Workspace-Scoped Project Name and Unicode Slug Normalization

**Priority:** P0 — quick pre-production product-identity cleanup
**Status:** Complete — 2026-10-05; implementation and deterministic repository gate passed without deployment.
**Depends on:** [236 — Checkpoint-Before-Idle Sandbox Retirement](236-checkpoint-before-idle-sandbox-retirement.md)

## Task-size gate — must pass before implementation

This file is an **executable coding-agent task**, not an epic.

~~~text
[x] one dominant outcome: Project create/rename use readable Unicode transliteration and one workspace-scoped unique naming namespace
[x] approximately 30–90 minutes focused work
[x] 1–3 tightly coupled boundaries: Project normalization helper, ProjectsService create/rename, focused PostgreSQL tests
[x] no routing/preview/API identity migration
[x] no suffix allocator
[x] <=3 milestones
[x] one primary failure model: concurrent/same-slug name conflict
~~~

If implementation starts requiring Project URL migration, slug redirects, preview-host changes, or a new identity system, stop: those are explicitly outside this task.

---

# Engineering-quality gate — mandatory before coding

## A. Starting authoritative path (before implementation)

Current Project naming path:

~~~text
CreateProjectInput / RenameProjectInput
→ ProjectsService.normalizeName()
→ lower-case ASCII regex replacement
→ ProjectsService create/rename transaction
→ projects.name + projects.slug
→ unique(workspace_id, slug)
→ ProjectResource
~~~

Current implementation:

~~~ts
name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
~~~

which turns:

~~~text
Calculateur Finances Québec
→ calculateur-finances-qu-bec
~~~

The existing PostgreSQL unique index `projects_workspace_slug_unique` already provides the correct durable workspace-scoped atomic uniqueness boundary.

## B. Known-good repository pattern

Reuse:

~~~text
ProjectsService as the single naming/business-semantics owner
workspace-row transaction serialization during Project create
projects_workspace_slug_unique as the final concurrent uniqueness guard
existing project.slug_conflict public error
existing natural-intent/idempotency recovery
real PostgreSQL/Testcontainers integration tests
~~~

Do not create frontend-only slug logic or a second slug implementation in contracts/UI.

## C. State, race, and retry model

Canonical behavior:

~~~text
input name
→ trim
→ Unicode NFC normalization
→ validate display-name bounds
→ deterministic Unicode transliteration/slugification
→ one workspace-scoped slug namespace
~~~

No suffix allocation:

~~~text
Calculateur Finances Québec
→ calculateur-finances-quebec

same workspace already owns calculateur-finances-quebec
→ project.slug_conflict / "Project name in use"
→ never calculateur-finances-quebec-2
~~~

The slug namespace intentionally defines the effective name-conflict namespace for beta. Therefore different display strings that collapse to the same canonical slug are considered conflicting in one workspace:

~~~text
Québec
Quebec
QUEBEC
or punctuation/case variants that normalize to the same slug
→ cannot coexist in one workspace
~~~

Different workspaces may use the same name/slug.

Natural create replay remains distinct from a genuine collision:

~~~text
same normalized name + same template + same natural create retry
→ return/recover existing Project

different normalized name that collapses to same slug
→ conflict

same slug in another workspace
→ allowed
~~~

Concurrent create/rename correctness comes from the existing PostgreSQL unique constraint, not a preflight SELECT alone.

## D. Trust and data-boundary model

Project names are user/agent-controlled display data. Slugs are server-derived public-safe metadata only.

~~~text
project_id
→ stable canonical identity for MCP/REST/internal relationships

slug
→ derived display/search metadata
→ not authorization
→ not routing identity
→ not preview-host identity
~~~

Never accept a caller-provided slug.

## E. External guarantees vs observations

Package research reviewed 2026-10-05:

~~~text
@sindresorhus/slugify
→ ESM
→ bundled TypeScript declarations
→ Unicode transliteration enabled by default
→ documented examples include Déjà Vu → deja-vu
→ supports major languages through @sindresorhus/transliterate
~~~

Current npm stable reviewed: `@sindresorhus/slugify` 3.0.1. GitHub main may be ahead of the published npm tag; pin the current **published stable** release at implementation time rather than an unreleased repository version.

Do **not** use `slugifyWithCounter()`. Its counter is process-memory state intended for repeated document anchors, not distributed Project uniqueness.

References:

~~~text
https://www.npmjs.com/package/@sindresorhus/slugify
https://github.com/sindresorhus/slugify
~~~

## F. Configuration and constant ownership

Slug/name semantics are product correctness rules in the Projects domain, not RuntimeConfig/environment settings.

Do not add a locale, separator, suffix counter, or environment variable unless current implementation research proves a real product requirement.

## G. Applicable contract/developer rules

~~~text
public input
→ existing ProjectNameSchema remains caller-facing name validation

business normalization
→ one Projects-domain helper consumed by create + rename

durable uniqueness
→ projects_workspace_slug_unique in @vibeeasy/db

public error
→ existing project.slug_conflict / choose_different_name

dependency
→ @vibeeasy/platform package manifest + pnpm lock

testing
→ focused pure normalization examples + real PostgreSQL create/rename concurrency/conflict tests
~~~

---

## Goal

Make Project names human-readable in their derived slugs and unique within each workspace, with deterministic slug regeneration on rename and no suffix allocation or routing changes.

## Why now / dependency

This is a small pre-production cleanup. Slugs already exist in the public Project resource and database identity constraints, but the current hand-written ASCII regex produces poor French/Unicode results and the natural-create collision path can confuse a different same-slug name with a retry of the existing Project.

Implement after Task 236 and before the pre-production Task-35 development acceptance / Phase I production work.

## Required context

Read:

~~~text
AGENTS.md
docs/code-architecture.md
docs/testing.md
tasks/TEMPLATE.md
apps/platform/src/projects/service.ts
apps/platform/src/projects/http.ts
apps/platform/src/projects/mcp.ts
packages/contracts/src/projects.ts
packages/contracts/src/errors.ts
packages/db/src/schema/projects.ts
apps/platform/package.json
current Project service/integration tests
~~~

External:

~~~text
https://www.npmjs.com/package/@sindresorhus/slugify
https://github.com/sindresorhus/slugify
~~~

## Starting implementation map (historical)

Before this task, `normalizeName()` trims a Project name then replaces every non-ASCII alphanumeric run with `-`. Accented letters are therefore split instead of transliterated.

`projects_workspace_slug_unique` already enforces slug uniqueness per workspace. Create previously treated an existing non-archived same-slug Project with the same template as natural-intent recovery without first proving the normalized display name is the same, which is too broad once transliteration is improved.

Rename already updates both `name` and `slug`, which is the desired lifecycle behavior and must be preserved.

## Locked decisions / invariants

~~~text
- use a maintained Unicode-aware slug library; prefer @sindresorhus/slugify unless current compatibility research proves it unsuitable
- one server-owned Project name→slug helper
- normalize display name with trim + NFC before persistence/slug generation
- slug uses ASCII transliteration and hyphen separation
- no -2/-3/counter suffix allocation
- unique slug within workspace defines the beta naming-conflict namespace
- same slug in different workspaces is allowed
- archived Projects continue reserving their slug/name namespace so reopen cannot collide
- create/rename conflict returns existing project.slug_conflict safe error
- same natural create replay is recognized only when normalized name + template match
- different name collapsing to the same slug is conflict, never accidental recovery
- rename automatically regenerates slug from the new normalized name
- rename collision is atomic through the existing DB unique constraint
- project_id remains canonical stable identity
- dashboard routes remain project_id-based
- preview/production host routing remains project_id-based
- slug is not accepted from caller input
~~~

## Implementation decisions still open

~~~text
- exact helper filename/location under apps/platform/src/projects/
- exact current published stable @sindresorhus/slugify version after execution-time verification
- whether the current 2-character slug minimum remains appropriate for transliterated names; preserve existing behavior unless a concrete valid-name case proves otherwise
~~~

Do not add a separate case-insensitive name column/index: deterministic slug derivation plus the existing workspace slug unique constraint intentionally defines the one beta naming namespace.

## Scope

### Expected to change

~~~text
apps/platform/package.json
pnpm-lock.yaml
apps/platform/src/projects/service.ts
small Projects-domain slug/name helper if it improves testability
focused Project normalization/service integration tests
~~~

### May change if required

~~~text
packages/contracts Project slug output validation only if a real existing contract gap is exposed
docs/project/product naming guidance if one already exists
~~~

### Do not change in this task

~~~text
projects table uniqueness shape unless current schema differs from reviewed main
Project public ID format
dashboard route params
preview hostname construction/parsing
production hostname construction/parsing
Project search/routing semantics
Project archive/reopen behavior
bulk migration/backfill of historical slug values
~~~

Existing development rows keep their stored slug until renamed/reset. Do not turn this quick pre-production behavior fix into a potentially conflicting bulk data migration.

## External research questions

Before coding:

1. Re-check the current published stable `@sindresorhus/slugify` package/version and Worker/esbuild compatibility.
2. Confirm its default transliteration for representative French accents and punctuation used by VibeEasy Projects.
3. Confirm no Node-only runtime import leaks into the Worker bundle.
4. Inspect current Project create/rename tests to preserve lost-response/natural-intent behavior exactly where intended.

# Engineering proof obligations

Normalization:

~~~text
Calculateur Finances Québec
→ calculateur-finances-quebec

Déjà Vu
→ deja-vu

trimmed / canonically equivalent Unicode name
→ one normalized persisted display name + deterministic slug
~~~

Uniqueness:

~~~text
workspace A + Calculateur Québec
→ succeeds

workspace A + same normalized name
→ conflict unless it is the same natural create replay

workspace A + different name that slugifies to the same slug
→ conflict

workspace B + same name/slug
→ succeeds
~~~

Rename:

~~~text
Project A rename
→ name changes
→ slug automatically changes

rename to slug already reserved in same workspace
→ atomic conflict
→ original name/slug remain unchanged

rename to same normalized current name
→ convergent no-op
~~~

Concurrency:

~~~text
two concurrent creates that normalize to same slug
→ at most one Project created for genuinely distinct intents

concurrent rename/create collision
→ database unique constraint chooses one winner
→ loser receives project.slug_conflict
~~~

# Implementation playbook

## Milestone 1 — Unicode-aware canonical name/slug helper

Pin the current published stable slug library and replace the hand-written ASCII regex with one Projects-owned helper using trim + NFC + deterministic transliteration.

Validate representative French/Unicode inputs and existing invalid-name/empty-slug behavior.

## Milestone 2 — correct create/rename uniqueness semantics

Use the existing workspace slug unique constraint as the atomic guard. Tighten natural-intent recovery so an existing same-slug Project is returned only for the same normalized name + same intended template; otherwise return `project.slug_conflict`.

Preserve automatic slug regeneration on rename with no suffix allocation.

## Milestone 3 — PostgreSQL race/regression proof

Prove cross-workspace reuse, same-workspace collisions, rename conflicts and concurrent create/rename behavior against real PostgreSQL, then run the full repository gate.

# Cross-cutting implementation rules

~~~text
- no caller-provided slug
- no in-memory slug counter
- no -2/-3 suffix generator
- no SELECT-then-insert uniqueness assumption without DB constraint
- no frontend duplicate slugify implementation
- no slug-based authorization/routing
- no project_id replacement
- no bulk historical slug rewrite
~~~

# Failure / recovery cases to implement

~~~text
name transliterates to empty/too-short slug
same natural create replay
different create intent with same slug
concurrent create collision
rename collision
concurrent rename/create
archived Project reserves slug
dependency/bundle incompatibility discovered during research
~~~

# Tests

Use small pure normalization tests plus existing ProjectsService real-PostgreSQL integration patterns.

Required focused coverage:

~~~text
French accents
canonical Unicode normalization
same-workspace duplicate
same-slug different display name
cross-workspace same name
natural create replay
rename regenerates slug
rename conflict preserves original row
concurrent create/rename collision
~~~

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update durable naming documentation only if one currently exists. Otherwise tests + task completion report are sufficient for this small behavior rule.

Record:

~~~text
Project names/slugs are workspace-scoped
slug is automatically derived/regenerated
same canonical slug means naming conflict
project_id remains stable identity
~~~

# Acceptance criteria

- [x] current published stable Unicode-aware slug library is pinned after compatibility verification;
- [x] `Calculateur Finances Québec` becomes `calculateur-finances-quebec`;
- [x] Project display name is trim/NFC normalized before persistence;
- [x] create and rename use the same canonical slug helper;
- [x] same workspace cannot contain two Projects whose names derive to the same slug;
- [x] no suffix allocator exists;
- [x] same name/slug in another workspace is allowed;
- [x] rename automatically regenerates slug;
- [x] natural create replay cannot absorb a genuinely different same-slug name;
- [x] archived Projects continue reserving their naming namespace;
- [x] `project_id` remains the canonical API/routing/preview identity;
- [x] focused PostgreSQL concurrency tests and full repository gate pass.

# Stop condition

Stop when Project naming is readable, deterministic and workspace-unique without changing routing or identity.

Do not expand into slug URLs, aliases, redirects, preview-host changes or suffix allocation.

# Non-goals

~~~text
- No slug-based URLs
- No dashboard route migration
- No preview/production hostname migration
- No duplicate Project display names in one workspace
- No -2/-3 slug suffixes
- No slug alias history/redirects
- No bulk backfill of old slugs
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative naming path reused:
- Unicode normalization/transliteration:
- workspace uniqueness/concurrency:
- natural-intent replay:
- identity/routing unchanged:
- shortcuts explicitly avoided:
Research:
Pinned slug library/version:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Execution completion — 2026-10-05

Implemented: one Projects-owned `normalizeProjectName` helper shared by create and rename; canonical display names, Unicode-aware slugs and exact-name natural-intent recovery.

Engineering evidence:
- authoritative naming path reused: REST/MCP → ProjectsService → Projects-owned helper → existing PostgreSQL admission/rename operations;
- Unicode normalization/transliteration: trim + NFC before shared ProjectNameSchema validation, then ASCII slugification; Calculateur Finances Québec → calculateur-finances-quebec;
- workspace uniqueness/concurrency: unchanged projects_workspace_slug_unique; separate DB connections and scoped advisory-lock/trigger barriers prove both create/rename winners, atomic loser conflicts and preservation of the original row;
- natural-intent replay: canonical-equivalent natural/keyed retries recover the same Project, while different display names or intended templates return project.slug_conflict;
- identity/routing unchanged: public IDs, dashboard paths and preview/production host helpers were untouched;
- shortcuts explicitly avoided: no suffix counter, name index, preflight-only uniqueness, caller slug, frontend slugification or historical data backfill.

Research: npm registry metadata verified latest stable 3.0.1. Reviewed the [official README](https://github.com/sindresorhus/slugify), [v3.0.1 release notes](https://github.com/sindresorhus/slugify/releases/tag/v3.0.1), and installed slugify/transliterate/escape-string-regexp sources. Defaults provide ASCII transliteration and hyphen separation. Disable decamelization to retain the capitalization-independent namespace. Browser-platform esbuild bundling of the actual helper passed with no external imports; repository workerd suites passed. This is local compatibility evidence, not hosted provider acceptance.

Pinned slug library/version: @sindresorhus/slugify 3.0.1; lockfile resolves @sindresorhus/transliterate 2.3.1 and escape-string-regexp 5.0.0.

Tests:
- focused normalization: 14/14;
- focused Project naming/create/lifecycle/admission PostgreSQL: 44/44;
- Platform typecheck: passed;
- Platform unit: 474/474;
- Platform integration: 225/225;
- corepack pnpm check: all 26 tasks passed, no cache hits;
- git diff --check: passed.

Failure/recovery evidence: invalid display names and empty/short slugs fail validation; archived reservations block create/rename; canonical retries recover committed identity; genuinely different colliding creates yield one success; controlled overlapping create/rename statements yield one owner and project.slug_conflict for the loser. Fixtures release advisory locks, drop their scoped triggers/functions and delete owned rows/connections.

Docs impact: docs/architecture.md records workspace-scoped naming, automatic rename regeneration, canonical-name/template replay and stable Project identity; queue updated. Starting-map prose above is historical evidence, not current implementation guidance.

Deviations from task: none; retained the existing two-character slug minimum. Explicitly disabled library decamelization to preserve the locked capitalization namespace invariant.

Follow-ups intentionally not done: historical slug backfill, slug URLs/aliases, suffix allocation, deployment and Task-35 hosted-assistant acceptance.
