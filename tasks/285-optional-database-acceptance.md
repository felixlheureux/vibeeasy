# Task 285 — Optional Database End-to-End Acceptance

**Status:** Queued — execute after Task 284.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Depends on:** Tasks 280–284.
**Successor:** starter-family expansion plan after optional DB is proven.

## Type
Acceptance task. It may add focused fixtures/assertions, but architecture defects must route to the smallest owning follow-up and then this acceptance reruns.

## Goal
Prove the complete optional-database lifecycle on real development infrastructure through public/product boundaries.

## Scenario A — never-DB Project
Create a fresh fixture Project from the smallest approved DB-less source/template fixture without yet adding the future Basic catalog.

Through public paths prove:
```text
database_enabled=false
workspace hydration
Working app works
manual checkpoint succeeds
checkpoint has snapshot_id=null
destroy physical Sandbox
rehydrate exact source
release succeeds
database step skipped
migrate step skipped
Live app works
```

Provider/control-plane inspection proves:
```text
no development DB snapshot row/object
no production_databases row
no provider D1 resource
published candidate has no DB binding
```

## Scenario B — enable but still unused
On the same Project invoke the real public enable operation (MCP preferred for machine-surface proof):
```text
database_enabled=true
source unchanged
checkpoint
release
```
Prove it is still source-only and still creates no D1/snapshot/binding. Enablement is permission, not provisioning.

## Scenario C — source opts into DB
Using ordinary workspace tools, add the smallest canonical DB integration:
```text
wrangler DB binding, remote=false
migrations directory + one migration
small API operation using DB
```
Do not call internal services to manufacture app DB state.

Then:
```text
workspace ensure
local migration applies
write development row A
manual checkpoint
checkpoint has DB snapshot
physical Sandbox replacement
source + row A restore
```

## Scenario D — first DB-backed Live release
Release that checkpoint and prove:
```text
database phase succeeds
first persistent production D1 lazily created
migrate succeeds
candidate has exact DB binding
Live DB operation succeeds
production row B persists
```
Development row A must be absent from production.

## Scenario E — second DB-backed release
Make a code-only change retaining DB config and release again.
Prove same production D1 identity and production row B persists.

## Scenario F — later source removes DB use
Remove canonical DB source config in a later source revision and checkpoint/release.
Prove:
```text
source-only checkpoint
database/migrate skipped
candidate has no DB binding
existing production D1 retained, not deleted
Project database_enabled remains true
```

## Scenario G — dashboard Settings
Use real local/browser-backed dashboard acceptance to prove Settings state and enablement correspond to ProjectResource. Do not use UI to prove provider absence; provider inspection remains separate.

## Existing App regression
Run a fresh App v1 DB-backed flow sufficient to prove optional support did not weaken the established default App contract.

## Failure / polling / cleanup
Follow current cloud fixture rules:
```text
diagnostics before cleanup
observable-condition polling with deadlines, no correctness sleeps
exact receipt-owned provider cleanup
ambiguous resources reported, not guessed/deleted
unknown provider outcomes remain unknown
```

## Acceptance criteria
- [ ] never-DB Project has no DB snapshot, production D1, or candidate DB binding;
- [ ] source-only checkpoint survives physical Sandbox replacement;
- [ ] database/migrate are truthfully skipped;
- [ ] enablement alone creates no database artifact;
- [ ] DB source after enable produces local migration + snapshot;
- [ ] first DB-backed release lazily creates production D1;
- [ ] development data is not imported to production;
- [ ] second DB-backed release reuses same D1;
- [ ] later DB-less release omits DB binding while retaining D1;
- [ ] dashboard Settings is truthful;
- [ ] App v1 DB-backed regression passes;
- [ ] owned cleanup verified.

## Stop condition
Stop when optional database behavior is proven end-to-end. Do not implement Basic/Website/Game in this acceptance.

## Completion report
```text
Never-DB Project:
Source-only checkpoint:
Physical recovery:
DB-less release:
No-D1 evidence:
Enable-only evidence:
DB source change:
Development restore:
First production D1:
Dev/prod data separation:
D1 reuse:
Later DB-less release:
Retained D1 evidence:
Settings browser proof:
App regression:
Cleanup:
Failures retained:
```
