# Task 277 — App Template Catalog Promotion and Real Project Acceptance

**Status:** Queued — execute after Task 276.

**Priority:** P0

**Parent:** [272 — App Starter Foundation Plan](272-app-starter-foundation-plan.md)

**Depends on:** Tasks 273–276 complete and green.

**Successor:** late [37 — Agent-First Public API Ergonomics](37-agent-first-api-ergonomics.md), then the existing Sentry/final-beta sequence.

## Task-size gate — explicit migration exception

This task coordinates the immutable catalog/default-key change with exact bundled source retention and fresh-Project acceptance.

Splitting the catalog write from immutable-registry activation would create an invalid state where the public default resolves to no retained source or the wrong source.

~~~text
[x] one dominant outcome:
    new Projects default to exact immutable App v1

[x] one atomic invariant:
    public template key + active DB version + bundled registry source +
    materialized initial SHA agree exactly

[x] historical starter v1 remains immutable and resolvable
[x] no live-customer compatibility requirement for the old default key
[x] <=3 milestones
[x] one coordinated reviewable migration diff
~~~

Do not use this migration exception to add Website/Cron/auth features.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative template path

At authoring:

~~~text
packages/contracts/src/projects.ts
DEFAULT_PROJECT_TEMPLATE_KEY = starter

PostgreSQL:
project_templates
project_template_versions
projects.template_version_id

packages/db/baseline.sql
→ historical starter catalog seed

apps/platform/src/projects/templates/registry.ts
→ STARTER_VERSION_ID
→ STARTER_SOURCE_REF
→ starter-v1.json

ProjectsService
→ resolves requested/default key
→ locks exact active immutable version
→ records selected version on Project

template bootstrap
→ versionId + sourceRef
→ exact bundled files + exact initial Git SHA
→ no remote
~~~

Refresh all paths after Tasks 273–276.

## B. Target catalog model

After this task:

~~~text
default public template key = app

project_templates:
app → active App v1

retained:
starter → historical starter v1
~~~

Do not delete historical starter version identity or bytes while existing Projects may reference it.

New callers may explicitly request app.

Do not silently map an explicit historical starter selector to app. That would falsify template identity.

If current product/API policy supports preventing new selection of historical starter without schema bloat, do so narrowly; otherwise retaining explicit starter creation is acceptable until a separate cleanup task. Historical Project resolution is mandatory either way.

## C. Immutable App v1 artifact

Create a new retained immutable artifact from the exact completed templates/app source:

~~~text
apps/platform/src/projects/templates/app-v1.json
~~~

or the post-task equivalent registry location.

Requirements:

~~~text
complete source manifest
stable deterministic digest/source_ref
new immutable template version ID
fixed exact initial Git SHA
unknown/mismatched source fails closed
~~~

Do not mutate starter-v1.json.

Do not make App v1 resolve dynamically from live templates/app at runtime.

## D. Registry evolution

The current registry is hard-coded for one starter version.

Refactor only enough to support several immutable versions clearly.

Preferred conceptual structure:

~~~text
version ID
→ template key
→ sourceRef
→ files
→ initialSha
~~~

The lookup remains exact and fail-closed.

Do not create:

~~~text
generic plugin framework
template marketplace abstraction
remote template service
provider interface
dynamic runtime filesystem scan
remote Git fallback
~~~

Exact retained sources remain committed platform artifacts.

## E. PostgreSQL migration

Do not rewrite the applied baseline or prior migrations.

Add the smallest ordinary migration required to:

~~~text
insert app template key
insert immutable App v1 version metadata
set app.active_version_id = App v1
~~~

Existing projects.template_version_id values must remain untouched.

Do not mass-update existing Projects from starter to app.

If the schema has no active/inactive flag, do not add one solely to make historical starter unselectable unless current public-selection requirements truly need it.

## F. Public contract

Change:

~~~text
DEFAULT_PROJECT_TEMPLATE_KEY
starter → app
~~~

Update model/user-facing descriptions:

~~~text
template omitted → app
~~~

Public selectors remain stable template keys only.

Do not expose version UUIDs, source_ref, initial SHA, manifest digest, or registry internals.

Do not add website/cron template keys before those starter types actually exist.

## G. Active authoring terminology

Move current authoring/test language from generic starter to App where it describes current generated source:

~~~text
templates/app
App starter
App template
~~~

Retain starter when it means the general product concept or historical starter key/artifact.

Do not perform a blind repository-wide starter → app replacement.

Historical tasks must remain historical.

## H. Fresh Project acceptance — mandatory

Passing against templates/app alone is insufficient.

Prove the real public provisioning path.

At minimum:

~~~text
fresh projects.create with template omitted
→ Project records exact App v1 version
→ first workspace hydration materializes exact App v1 bytes
→ local Git clean at exact App v1 initial SHA
→ no Git remote
→ complete package/lockfile
→ pnpm check passes
→ app starts on port 5173
→ /health passes
→ reference feature works against development D1
~~~

Then use the existing release path for the smallest safe real development proof:

~~~text
explicit workspace.checkpoint
→ existing production release Workflow
→ successful active deployment
→ canonical Live URL
→ reference feature/API works through Live
~~~

Do not create a second deployment mechanism.

## I. Working acceptance

For the fresh App Project prove:

~~~text
Working iframe/public preview path loads
assets load
reference feature renders
create note works
note persists in development D1
HMR still works after a small source edit
~~~

Reuse existing browser/preview acceptance infrastructure.

Do not add a task-specific browser framework.

## J. Historical-resolution proof

Prove both immutable sources independently:

~~~text
historical starter version ID + source_ref
→ exact old file manifest
→ exact old initial SHA

App v1 version ID + source_ref
→ exact App file manifest
→ exact App initial SHA
~~~

Changing templates/app later must not mutate retained App v1 bytes automatically.

## K. Creation concurrency and retry semantics

Preserve current ProjectsService semantics.

Prove:

~~~text
duplicate/natural replay of same Project creation
→ same selected App version

response loss / retry of creation
→ no second Project or alternate template version

active App version changes later
→ existing Project remains on recorded version

missing/mismatched App registry source
→ project provisioning fails closed
→ never substitute current templates/app
→ never fall back to starter v1
~~~

Do not add caller-generated idempotency machinery.

## L. Production source boundary

Deployment must continue using exact durable Project checkpoint source.

The App catalog change must not make production builds read from templates/app or app-v1.json after Project creation.

Expected:

~~~text
template
→ initial Project source only

after creation
→ Project-owned mutable source
→ checkpoint
→ exact release source
~~~

Do not couple production deployment to the template registry.

# Prohibited shortcuts

Do not:

~~~text
overwrite starter-v1.json
reuse STARTER_VERSION_ID for App
make all version IDs resolve current templates/app
rewrite applied baseline
change existing Project template_version_id
map historical starter IDs to App bytes
delete retained starter history
add GitHub/template publication
add Website/Cron placeholders
add auth
skip real fresh-Project acceptance
claim monorepo template tests prove public provisioning
~~~

# Goal

Make app the canonical default Starter type for newly created Projects while retaining exact historical template versions and proving the new App through real Working and Live paths.

# Required context

Read current main after Tasks 273–276:

~~~text
AGENTS.md
docs/task-authoring.md
tasks/TEMPLATE.md
docs/project-vocabulary.md
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md

tasks/123-project-template-catalog-and-selection.md
tasks/218-github-free-project-bootstrap.md
tasks/227-remove-github-starter-publication.md
tasks/272-app-starter-foundation-plan.md
tasks/273-app-starter-visual-ui-foundation.md
tasks/274-app-starter-full-stack-reference-flow.md
tasks/275-app-starter-verification-loop.md
tasks/276-app-starter-guidance.md

packages/contracts/src/projects.ts
packages/db/src/schema/templates.ts
packages/db current migrations
packages/db/baseline.sql
apps/platform/src/projects/templates/**
apps/platform/src/projects/service.ts
apps/platform/src/sandbox/template-bootstrap.ts
current registry/bootstrap tests
current cloud Project/preview/release acceptance
~~~

# Implementation playbook

## Milestone 1 — immutable App artifact and catalog migration

Freeze exact App v1 bytes, source_ref and initial Git SHA.

Add App template/version records through a new migration.

Change the default public key to app.

Retain starter v1 unchanged.

## Milestone 2 — registry/service/test convergence

Refactor one-version registry only as much as necessary.

Prove exact App/starter resolution, default selection, duplicate creation behavior, active-version stability and fail-closed unknown source.

Run DB/integration/offline bootstrap checks.

## Milestone 3 — fresh deployed Project acceptance

Through public interfaces:

~~~text
omit template
→ exact App v1
→ workspace hydration
→ pnpm check
→ Working UI/API/D1/HMR
→ explicit checkpoint
→ release
→ Live UI/API reference flow
~~~

Capture bounded diagnostics before owned cleanup on failure.

# Verification ladder

Focused:

~~~text
contracts Projects tests
DB migration/integration tests
template registry tests
offline native bootstrap
templates/app pnpm check
architecture/config/docs checks
~~~

Repository:

~~~bash
corepack pnpm check
~~~

Development cloud:

~~~text
fresh public Project creation
workspace hydration
Working browser/API/D1 reference flow
HMR
explicit checkpoint
successful release
Live reference flow
owned cleanup
~~~

Skipped cloud acceptance is not a pass.

# Acceptance criteria

- [ ] app is the default public template key;
- [ ] App v1 has a unique immutable version ID/source_ref/initial SHA;
- [ ] exact App v1 bytes are retained independently of templates/app;
- [ ] starter v1 artifact remains unchanged and resolvable for historical Projects;
- [ ] existing Project template_version_id values are not rewritten;
- [ ] omitted template resolves deterministically to App v1;
- [ ] duplicate/lost-response Project creation cannot select a different version;
- [ ] unknown/mismatched registry source fails closed;
- [ ] fresh Project through the public path receives exact App v1;
- [ ] generated App pnpm check, port 5173, /health, Working UI/API/D1/HMR pass;
- [ ] explicit checkpoint/release produces a functional Live reference flow;
- [ ] production still consumes exact Project checkpoint source, not template bytes;
- [ ] no Website/Cron/auth/marketplace/publication framework is introduced;
- [ ] full deterministic gate and real development acceptance pass.

# Stop condition

Stop when App v1 is the default immutable starter for new Projects and both Working and Live acceptance pass through existing public/product paths.

# Non-goals

~~~text
No Website starter
No Cron starter
No App v2
No auth recipe implementation
No user template marketplace
No remote template publishing
No existing Project migration to App v1
~~~

# Completion report

Append:

~~~text
Implemented:
Default template key:
App version ID:
App source_ref:
App initial SHA:
Historical starter ID/source_ref/SHA unchanged:
Registry shape:
DB migration:
Duplicate/create evidence:
Offline bootstrap:
Generated pnpm check:
Fresh Project ID:
Working proof:
Working D1/HMR proof:
Deployment/Live proof:
Cleanup:
Deterministic gate:
Cloud acceptance:
Docs updated:
Deviations:
Follow-ups intentionally not done:
- Website starter
- Cron starter
- Task 278 auth recipe
~~~
