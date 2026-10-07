# Task 309 — Mutate Retained App v1 Artifact and Active Catalog

**Status:** Queued — execute after Task 318 (dashboard-managed account primitives/API/UI).
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** completed Tasks 303–306 and new Tasks 314–318. Tasks 307/308 are superseded/cancelled.
**Successor:** [310 — App Authentication Working/Live Acceptance](310-app-authentication-acceptance.md)

## Goal
Replace the unused retained App v1 artifact with the completed authenticated App source without introducing App v2 or compatibility layers.

## Hard precondition
Before changing retained artifact bytes, query real development/local PostgreSQL and prove:
```text
count(projects where template_version_id = APP_VERSION_ID) = 0
```

Also inspect any durable Project/template acceptance fixtures that could reference App v1.

If count is non-zero: STOP. Do not mutate retained artifact and do not invent migration/compatibility. Human decision required.

## Artifact mutation
Keep existing:
```text
template key = app
version = 1
APP_VERSION_ID unchanged
```

Replace:
```text
app-v1.json exact files
APP_SOURCE_REF digest
APP_INITIAL_SHA
```

Generate retained artifact from exact completed `templates/app` source using the repository's established deterministic tooling/procedure.

Do not hand-edit JSON independently from authoring source.

## PostgreSQL catalog
Do not edit migration 0012.
Add a new migration that updates the App v1 `source_ref` to the new exact digest and any Task-303 accounts metadata required by current schema.

Because hard precondition proves zero Project references, this is an intentional pre-use mutation of the catalog artifact.

## Documentation
Update active App standard/README/task queue truth:
```text
App v1 includes Better Auth Accounts
closed signup default
dashboard-managed first-user creation and password reset
user-owned Notes
Working/Live auth isolation
```

Remove active wording that App v1 lacks auth.

Historical completed Task 272/273–277 evidence may retain old statements as historical records; do not rewrite completion history unless current queue text incorrectly claims present behavior.

## Registry tests
Prove exact source_ref/digest/initial SHA and bootstrap materialization.
Changing mutable templates/app later must not mutate retained App v1 automatically.

## Acceptance criteria
- [ ] zero-reference precondition proven against real DB;
- [ ] APP_VERSION_ID remains unchanged;
- [ ] App v1 retained bytes exactly match completed authenticated source;
- [ ] source_ref and initial SHA updated deterministically;
- [ ] additive catalog migration updates source_ref/capability truth;
- [ ] no App v2/fallback/compatibility path;
- [ ] active docs say App v1 includes Accounts;
- [ ] registry/bootstrap/full gate pass.

## Stop condition
Stop after exact authenticated App v1 is active in the catalog. Task 310 owns real Working/Live acceptance.

## Non-goals
```text
No existing Project migration
No compatibility shim
No App v2
No Basic/Website/Game auth
```

## Completion report
```text
Zero-reference query/evidence:
APP_VERSION_ID:
New source_ref:
New initial SHA:
Artifact generation:
Catalog migration:
Docs:
Registry/bootstrap tests:
Full gate:
Deviations:
```
## Superseding account-flow clarification (2026-10-07)

The retained artifact contains the completed Task-314/315 generated-App internal account primitives, **no /setup or setup-code UI**, and source-owned closed public signup. Tasks 316–318 own Platform/BFF/dashboard and are not bundled in the generated App. Preserve zero-reference guard and deterministic artifact/catalog procedure unchanged.
