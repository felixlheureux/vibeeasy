# Task 288 — Basic Template Catalog and Working/Live Acceptance

**Status:** Queued — execute after Task 287.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Task 287 and completed optional database foundation.
**Successor:** [289 — Supported Astro Production Build Profile](289-astro-production-build-profile.md)

## Task-size gate — coordinated immutable-template promotion
```text
[x] one dominant outcome: publish immutable Basic v1 and prove real DB-less Project lifecycle
[x] template catalog + public Project acceptance are inseparable for this version
[x] no Basic source redesign
[x] <=3 milestones
```

## Goal
Add public template key `basic`, freeze exact Basic v1 source, and prove a fresh Basic Project through Working, checkpoint/recovery, release, and Live with no application database artifacts.

## Catalog model
Add new immutable template/version:
```text
template key = basic
database_enabled = false
active version = Basic v1
source_ref = basic/1/sha256:<exact digest>
initial Git SHA = exact retained Basic v1 source
```

App remains the default. Do not change DEFAULT_PROJECT_TEMPLATE_KEY.

Do not mutate App/starter retained artifacts.

## Registry
Retain exact Basic v1 bytes in the existing immutable template registry pattern.

Unknown/mismatched Basic version/source_ref fails closed.

No dynamic filesystem lookup at Project materialization.

## Public creation
Prove:
```text
projects.create({ name, template: "basic" })
→ exact Basic v1 selected
→ database_enabled=false
→ public result exposes no template-version/provider internals
```

Omitted template still selects App.

## Working acceptance
Fresh public Basic Project:
```text
first hydration exact source/initial SHA
frozen install
pnpm check
Working UI loads
stateless backend/health works
no DB source binding
no local D1 migration
```

Make a small source edit and prove HMR.

## Checkpoint/recovery
Through public workspace operations:
```text
manual checkpoint
→ source-only ready checkpoint
→ no DB snapshot
physical Sandbox destruction
→ source rehydrate
→ app still works
```

## Live acceptance
The checkpoint's release must show:
```text
build succeeded
database skipped
migrate skipped
publish succeeded
health succeeded
activate succeeded
```

Live URL serves Basic UI/backend.

Provider/control-plane inspection proves:
```text
no production database ownership row for Project
no provider D1 resource
candidate settings contain no DB binding
```

## Database-later discoverability
Do not enable DB during this acceptance. Verify the Basic README/AGENTS and ProjectResource truth make the upgrade path clear:
```text
database_enabled=false
→ projects.database.enable / Project Settings
→ ordinary source edits when persistence is actually needed
```

## Regression
Run App v1 focused starter/catalog regression to prove default selection and DB-backed template behavior remain unchanged.

## Failure/cleanup
Use current public/cloud fixture conventions:
```text
diagnostics before cleanup
observable polling with deadlines
exact owned resources only
no heuristic delete
unknown effects remain unknown
```

## Acceptance criteria
- [ ] Basic v1 has unique immutable ID/source_ref/SHA;
- [ ] basic public selector works while app remains default;
- [ ] Basic Project starts with database_enabled=false;
- [ ] Working install/check/UI/API/HMR pass;
- [ ] checkpoint is source-only and survives physical replacement;
- [ ] release database/migrate steps are skipped;
- [ ] no production D1 exists;
- [ ] Live candidate has no DB binding;
- [ ] Live app works;
- [ ] App/default regression passes;
- [ ] owned cleanup verified.

## Stop condition
Stop when Basic is a real public immutable starter with proven DB-less Working/Live lifecycle.

## Non-goals
```text
No database enable in fixture
No Basic auth
No Website/Game
No shared starter abstraction
```

## Completion report
```text
Basic version ID:
Source_ref:
Initial SHA:
Catalog migration:
Fresh Project:
Working/HMR:
Source-only checkpoint:
Physical recovery:
Release steps:
No-D1 proof:
Live proof:
App regression:
Cleanup:
```
