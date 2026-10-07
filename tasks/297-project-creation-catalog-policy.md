# Task 297 — Project Creation Catalog and Template Capability Policy

**Status:** Queued — execute after Task 294 and before Task 298.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Successor:** [298 — Dashboard-Session-Only Atomic Project Creation API](298-dashboard-project-creation-api.md)

## Task-size gate
```text
[x] one dominant outcome: expose one server-owned new-Project catalog/policy
[x] template metadata + shared contract only
[x] no dashboard wizard yet
[x] no endpoint move yet
[x] <=3 milestones
```

## Goal
Create one authoritative bounded catalog describing which templates are selectable for new human-created Projects and the database policy for each. The dashboard must not hard-code template availability or infer it from retained registry artifacts.

## Current authoritative path
```text
project_templates
→ active_version_id
→ project_template_versions
→ ProjectsService.create(template key)
→ immutable registry source
```
Historical starter versions remain resolvable. There is currently no durable distinction between retained/resolvable historical template and available-for-new-creation.

## Locked catalog
Selectable after Tasks 287–294:
```text
app
basic
website
game
```
Historical `starter` remains resolvable for existing Projects but is not selectable for new creation. Do not filter it by UI string comparison.

## Durable template policy
Add the smallest schema needed to represent creation eligibility and DB policy without inventing a generic capability engine.

Expected template-level metadata:
```text
project_templates.create_enabled boolean not null
```

Expected immutable-version database policy after optional-DB work:
```text
database_default
database_required
```
or the narrowest equivalent representation Task 280 lands.

Locked values:
```text
App:      required=true,  default=true
Basic:    required=false, default=false
Website:  required=false, default=false
Game:     required=false, default=false
Starter:  create_enabled=false
```

Do not implement a generic arbitrary capability list in PostgreSQL. Reassess only when a second real capability is implemented.

## Control-panel creation catalog contract
Add one canonical schema in `@vibeeasy/contracts` for dashboard consumption.

Conceptual shape:
```text
{
  templates: [
    {
      key,
      name,
      description,
      best_for,
      technical_details,
      database: { available, required, default_enabled },
      accounts: { available, required, default_enabled, public_signup_default },
      coming_later: [...]
    }
  ]
}
```

Keep it bounded and static-size. User-facing descriptions may be code-owned typed presentation metadata. Separate durable eligibility/policy from friendly copy. Do not store marketing copy in PostgreSQL.

## Accounts metadata

Catalog policy must represent the already-implemented App Accounts capability:

```text
App:
  accounts.available = true
  accounts.required = true
  accounts.default_enabled = true
  accounts.public_signup_default = "closed"

Basic / Website / Game:
  accounts.available = false
  accounts.required = false
  accounts.default_enabled = false
```

Accounts is not configurable in the dashboard for beta; it is included with App and unavailable on the other starters.

Do not add an accounts_enabled creation input field. Project Accounts truth is copied from immutable template capability metadata.

## Coming-later metadata

Approved presentation-only roadmap hint:

```text
Game → Multiplayer — Coming later
```

Do not show App Accounts as Coming later. Basic/Website need no invented roadmap items.

Coming-later entries are disabled/non-interactive presentation metadata only: no request field, no Project state, no persistence, no enable API.

## Endpoint ownership
Expose this catalog only through the authenticated control-panel path, e.g. `GET /v1/control-panel/project-creation`, following current naming conventions.

Do not add an MCP catalog tool. Do not expose template version IDs, source_ref, SHAs or provider identities.

## Selection validation owner
`ProjectsService.create` must validate server-side:
```text
template exists
template create_enabled=true
active immutable version exists
initial database selection obeys required/default policy
App Accounts requirement is copied from template/version policy and cannot be disabled by creation payload
```
Do not trust dashboard state for correctness and do not scatter template conditionals through UI/BFF code.

## Migration
Use ordinary additive migration(s). Do not rewrite baseline/history. Existing Projects remain unchanged.

## Testing
Real PostgreSQL proof:
```text
catalog returns exactly App/Basic/Website/Game
starter omitted but still registry-resolvable
App DB required/on
Basic/Website/Game DB optional/off default
coming-later metadata limited to approved entries
no version/provider internals
forged create-disabled template rejected
App + database=false rejected
Basic/Website/Game database=false/true accepted
```

## Acceptance criteria
- [ ] retained and create-selectable templates are distinct server-side;
- [ ] catalog exposes exactly App/Basic/Website/Game;
- [ ] historical starter remains resolvable but not selectable;
- [ ] database required/default policy is authoritative server-side;
- [ ] friendly descriptions are typed presentation metadata, not DB bloat;
- [ ] coming-later entries are unpersistable presentation-only data;
- [ ] no MCP catalog/create capability is added;
- [ ] forged invalid combinations fail server-side;
- [ ] full deterministic gate passes.

## Stop condition
Stop when one server-owned catalog/policy exists and is proven. Do not build the wizard or move creation endpoints yet.

## Non-goals
```text
No wizard UI
No Project creation BFF mutation
No MCP removal yet
No auth/multiplayer implementation
No generic capability registry
No template marketplace
```

## Completion report
```text
Schema/migration:
Create-enabled policy:
Database policy:
Catalog contract:
Presentation metadata:
Coming-later metadata:
Historical starter proof:
Forgery/server-validation proof:
Tests:
Full gate:
Deviations:
```