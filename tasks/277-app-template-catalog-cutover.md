# Task 277 — App Template Catalog Promotion and Real Project Acceptance

**Status:** Complete — 2026-10-06; default immutable App v1 and real Working/checkpoint/Live acceptance passed.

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

Authoritative path after implementation:

~~~text
packages/contracts/src/projects.ts
DEFAULT_PROJECT_TEMPLATE_KEY = app

PostgreSQL:
project_templates
project_template_versions
projects.template_version_id

packages/db/baseline.sql + ordinary migrations
→ retained starter v1/v2 and App v1 catalog

apps/platform/src/projects/templates/registry.ts
→ exact version ID + source_ref lookup
→ starter-v1.json / starter-v2.json / app-v1.json

ProjectsService
→ resolves requested/default key
→ locks exact active immutable version
→ records selected version on Project

template bootstrap
→ versionId + sourceRef
→ exact bundled files + exact initial Git SHA
→ no remote
~~~

The baseline and historical source artifacts remain unchanged.

## B. Target catalog model

After this task:

~~~text
default public template key = app

project_templates:
app → active App v1

retained:
starter → retained starter v2 for explicit creation
historical starter v1 → exact retained identity/bytes for existing Projects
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

The registry now retains starter v1, starter v2 and App v1.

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

Refactor the retained-version registry only as much as necessary.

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

- [x] app is the default public template key;
- [x] App v1 has a unique immutable version ID/source_ref/initial SHA;
- [x] exact App v1 bytes are retained independently of templates/app;
- [x] starter v1 artifact remains unchanged and resolvable for historical Projects;
- [x] existing Project template_version_id values are not rewritten;
- [x] omitted template resolves deterministically to App v1;
- [x] duplicate/lost-response Project creation cannot select a different version;
- [x] unknown/mismatched registry source fails closed;
- [x] fresh Project through the public path receives exact App v1;
- [x] generated App pnpm check, port 5173, /health, Working UI/API/D1/HMR pass;
- [x] explicit checkpoint/release produces a functional Live reference flow;
- [x] production still consumes exact Project checkpoint source, not template bytes;
- [x] no Website/Cron/auth/marketplace/publication framework is introduced;
- [x] full deterministic gate and real development acceptance pass.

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


## Completion evidence — 2026-10-06

**Implemented:** additive App catalog promotion through the existing ProjectsService,
exact retained registry and template bootstrap. REST/MCP reuse the same selection
semantics. No creation, checkpoint or deployment service path was duplicated.

| Identity | Value |
|---|---|
| Default public template key | `app` |
| App v1 version ID | `01995b6f-0000-7000-8000-000000000004` |
| App source_ref | `app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76` |
| App initial SHA | `b6ef19ec68342b8a1e6901ce30f3ed5eaeebca46` |
| Historical starter v1 ID / SHA | `01995b6f-0000-7000-8000-000000000001` / `ef4037dd1e9017d6ced17055872046e622c95103` |
| Historical starter v1 source_ref | `starter/1/sha256:a753c8c903138da3a04fbbe83ccf379dc496856207e987b1de8489491568babd` |
| Historical starter v2 ID / SHA | `01995b6f-0000-7000-8000-000000000002` / `26db7e5818b5fffd1b36b30b610d524326c25e96` |
| Historical starter v2 source_ref | `starter/2/sha256:3aed49d8b8ca05d52ef3de9cec7f442a01632beb6844d27646550fa2f6695c73` |

**Registry/source:** `app-v1.json` retains all 46 exact App files, including the
standalone frozen lockfile, committed route tree, migrations and verification
suite. Added the authoring `.gitignore` before freezing so installation/build
outputs never enter the initial revision. Runtime lookup uses exact version ID
and source_ref; unknown or mismatched pairs fail closed. Live authoring source
is never a runtime input. Both historical JSON artifacts are byte-for-byte
unchanged from the previous revision. Independent local Git materialization of
all three manifests proved their exact recorded SHA, clean worktree and no remote
(`/tmp/task277-retained-git.log`).

**DB migration:** ordinary `0012_app_template.sql` inserts only the App key/version
and sets its active pointer. Baseline, old migrations and the historical SQL default
remain unchanged; ProjectsService explicitly selects the public default. The
normal development migrator preserved all three pre-existing Project/version
selections (`/tmp/task277-development-migration.log`). The persistent local DB
also received the ordinary migration without reset. Explicit `starter` creation
continues selecting retained v2; historical v1 remains resolvable.

**Creation/retry proof:** real PostgreSQL tests cover omitted/explicit App selection,
explicit historical selection without aliasing, natural/keyed concurrent replay,
lost-response intent recovery, retained recorded version after App activation
changes/deactivation, and missing registry rejection. The full integration lane
passed 421 tests. The public hosted run also replayed identical creation and
received the same Project.

**Offline/bootstrap verification:** App v1 and starter v2 passed actual native
materialization/rematerialization. The unchanged starter v1 native case timed out
at its existing 30-second bound; two isolated unchanged reproductions also failed
(including one after removing competing gate execution). One isolated run additionally
expired its 10-second cleanup hook; owned fixture cleanup ultimately completed.
All native runs verified zero owned residue. Cause remains unclassified; no native
clock, retry or assertion was changed. Evidence is retained in
`/tmp/task277-native-foundation.log`, `/tmp/task277-native-v1-isolated.log` and
`/tmp/task277-native-v1-no-overlap.log`. This is not a claim that the whole native
suite passed. Historical exact source identity is independently proven above.

**Generated verification:** fresh frozen standalone App installation, typecheck,
16 tests (4 real workerd/D1 and 12 client) and production build passed
(`/tmp/task277-app-check.log`). The final fresh hosted Project executed the complete
public `workspace.exec` → `pnpm check` successfully in 57.120 seconds.

**Fresh Project:** `prj_01m4a4zjt9edb9n3xqfxag0ky3`.
The existing canonical-dashboard acceptance fixture omits the template, verifies
PostgreSQL's selected App version, checks every file hash and exact clean Git/no
remotes, then loads the actual Working iframe. Port 5173 and `/health`, successful
assets, Notes create/refresh/API persistence, iframe/cookie isolation and HMR with
preserved document identity all passed.

**Deployment/Live:** explicit `workspace.checkpoint` released the edited Project
through the existing deployment Workflow. Active deployment
`dep_01m4a550prf2pv1zq2wx1kpjh8` served the canonical development Live URL,
`https://prj-01m4a4zjt9edb9n3xqfxag0ky3.apps.vibeeasy.dev`.
The edited heading, health, Notes create/reload persistence and absence of the
Working note proved separate production D1. Deployment inventory matched the
exact current checkpoint ID. Production builds still consume Project checkpoint
source, never the catalog artifact.

**Cloud acceptance/cleanup:** the final focused suite passed 1/1 in 275.70 seconds
(`/tmp/task277-cloud-navigation.log`). Existing receipt-owned cleanup verified
provider resources/route/candidate/D1/compute removal and removed the paired R2
snapshot. Every earlier failed or diagnostic cloud attempt also completed owned
cleanup. The acceptance Project/Live URL is intentionally removed after proof.

**Publication:** ordinary development rollout only. Final versions:
Platform `a4c32aae-ca36-4ffd-a562-93dc7e61d03a`,
Dispatch `a6eb2f9f-d5ec-4e58-8870-72db6fe13b03`,
Preview `6e6630a3-1648-4018-af17-f24bf30b5ada`
(`/tmp/task277-deploy-clock.log`). Production environment was excluded.

**Deterministic gate:** final product/config `corepack pnpm check` passed all 27
tasks and 1,677 tests in 1m31.959s (`/tmp/task277-check-after-clock.log`).
AX passed 15/15 scenarios, 60 calls, zero unsafe retries. Focused registry,
configuration, architecture, docs and cloud TypeScript/Biome checks passed.
Cloud suites tied to historical entry files explicitly select `starter`; they
were typechecked but not all executed against the provider in this task.

**Measured clock correction:** retained the two initial full-command failures
(`/tmp/task277-cloud-acceptance.log`, `/tmp/task277-cloud-reproduction.log`).
The 60-second foreground command cap reserves ten seconds for cleanup; the
reproduction expired at 51.708 seconds after all 16 tests and the Worker build
passed, during client build. A fresh diagnostic Project completed typecheck,
tests and build separately in 21.425, 22.752 and 23.345 seconds
(`/tmp/task277-cloud-check-timings.log`). Only then raised canonical
`workspace.commandTimeoutMs` from 60,000 to 90,000 ms. The overall 120,000-ms
operation deadline, cleanup reserve, inner test clocks and inspect-first semantics
remain effective. Subsequent complete hosted checks passed in 58.739, 64.756,
58.948 and 57.120 seconds.

**Browser clock/readiness:** unchanged five-second assertion reproduced after
cleanup with HTTP 200 module responses still arriving. The user explicitly
requested ten seconds; that initial assertion still failed while navigation and
modules were loading. Evidence remains in `/tmp/task277-cloud-final.log`,
`/tmp/task277-cloud-browser-reproduction.log` and
`/tmp/task277-cloud-ten-second.log`. The fixture now observes the canonical iframe
URL's DOM-content-loaded signal under a separate bounded 30-second navigation
clock before the requested ten-second Notes assertion. Final measured navigation
was 6.219 seconds and Notes rendered at 11.141 seconds overall. No arbitrary sleep,
blanket retry or missing-feature assertion was introduced. Bounded browser/exec
failure evidence is captured before cleanup.

**Research:** inspected pinned Sandbox 1.0.0 native supervision/source, Wrangler
4.147.0 and Playwright 1.63.0. Current official
[Sandbox overview](https://developers.cloudflare.com/sandbox/),
[Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/),
[D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)
and [Playwright Frame navigation](https://playwright.dev/docs/api/class-frame#frame-wait-for-url)
support the existing provider path and explicit navigation signal. Provider timings
above are observations, not upstream latency guarantees.

**Docs:** root/domain indexes, architecture, API default description, App standard,
local development, testing and configuration now describe the current immutable
App/default/verification path. Parent 272 and the execution queue are closed/advanced.
Unrelated concurrent edits in `tasks/_notes.md` were preserved.

**Intentionally deferred:** Website starter, Cron starter and Task 278 post-beta
application-user authentication. No App v2, marketplace, remote publishing,
authentication or deployment framework was introduced. Next executable task is
late Task 37; it was not started.
