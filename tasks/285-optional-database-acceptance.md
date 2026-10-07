# Task 285 — Optional Database End-to-End Acceptance

**Status:** Complete — full hosted lifecycle and App aggregate passed with verified owned cleanup; Task 312 prerequisite closed.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Depends on:** Tasks 280–284.
**Successor:** Task 303 under the App authentication plan, then starter-family expansion.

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
- [x] never-DB Project has no DB snapshot, production D1, or candidate DB binding;
- [x] source-only checkpoint survives physical Sandbox replacement;
- [x] database/migrate are truthfully skipped;
- [x] enablement alone creates no database artifact;
- [x] DB source after enable produces local migration + snapshot;
- [x] first DB-backed release lazily creates production D1;
- [x] development data is not imported to production;
- [x] second DB-backed release reuses same D1;
- [x] later DB-less release omits DB binding while retaining D1;
- [x] dashboard Settings is truthful;
- [x] App v1 DB-backed regression passes;
- [x] owned cleanup verified.

## Stop condition
Stop when optional database behavior is proven end-to-end. Do not implement Basic/Website/Game in this acceptance.

## Completion report

### Evidence retained on 2026-10-07

The initial hosted run `e2e-efb236758867` passed scenarios A–G on the same
Project, including two physical recovery cycles, five releases, development row A
restoration, production row B separation/reuse, later DB-less D1 retention and
real Settings Off/On. The subsequent App regression failed; the complete suite
is **not** a pass. All owned resources in that run were cleaned up.

Deterministic `corepack pnpm check` passed all 27 tasks / 1,723 tests.
Focused real native immutable fixture rematerialization passed (1 selected test,
24 unselected). Registry (5) and operator (25) tests passed. Development additive
migrations advanced the journal from 13 to 16 while preserving the 3 existing
Project/template selections; no reset. Matching development services/dashboard
were published; production was excluded.

First failures remain in private local logs: the initial check's starter D1
fixture cleanup `ENOTEMPTY` (unchanged isolated and full reruns passed), the
initial hosted App failure, a network-interrupted focused run (`EADDRNOTAVAIL`),
and a later preflight failure before allocation. The interrupted run's cleanup
was independently reconciled against its exact Project/account ownership and
verified. No timeout was increased and no unknown mutation was replayed.

The unchanged focused App reproduction `e2e-606f3383a2eb` then proved
`workspace.ensure` succeeded but the immediate checkpoint failed with
`checkpoint_source_not_prepared`; structured telemetry confirms successful idle
retirement before that failure. Its cleanup passed. Task 312 owned the narrow
recovery defect; the final passing rerun below closes this acceptance. See Task 312 for exact
Project, error/operation IDs, timestamps and private evidence paths.

After the Task 312 development publication, the unchanged focused App test
passed. The first full rerun then passed the App regression again
(`e2e-7d8218681837`, Project `prj_01m4bqqxyeftcvcdwepjwwth42`, deployment
`dep_01m4bqxhdme0hsegygfcbpn77j`) but the optional lifecycle
`e2e-d1f3f62ea496` stopped at ordinary DB source addition with a client fetch
`TypeError` whose cause code was `ECONNRESET`. Both owned cleanups passed.
This is retained as a transport interruption, not an application acceptance pass
or a claim about its underlying network cause. No timeout expired or changed.
Read-only release preflight passed before the unchanged full suite was rerun on
fresh Projects; the interrupted mutation was not replayed. Evidence:
`/private/tmp/vibeeasy-285-cloud-final.log` (1 passed / 1 failed, 585.48s),
`/private/tmp/vibeeasy-285-transport-preflight.log`.

The next fresh lifecycle run `e2e-ee35f952a507` reached manual DB-backed
checkpoint after source addition, then failed with `workspace.outcome_unknown`.
Exact operation `c8c4a244-a084-4b7d-b284-d25b15e999d3`, error
`45962e19-ab71-4ad3-b266-85babf74feab`, records
`execution.outcome_unknown` caused by `Network connection lost.` The unknown
command was not replayed, and exact owned cleanup passed. This is separate from
the fixed absent-marker defect; no claim is made about the underlying provider
connection cause or exact command side effects. Evidence:
`/private/tmp/vibeeasy-285-cloud-final-2.log`,
`/private/tmp/vibeeasy-285-final-telemetry.log`,
`/private/tmp/vibeeasy-285-final-operation.log`.

Implementation includes a separate immutable acceptance-only source artifact,
receipt-owned temporary catalog admission, public MCP source/capability/save
operations, private bounded provider inspection and owned cleanup. Ordinary
catalog defaults were not changed. Active architecture/testing docs describe
these acceptance boundaries.

Research used current official Cloudflare documentation for explicit
[WfP binding isolation](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/),
[local D1 state](https://developers.cloudflare.com/d1/best-practices/local-development/),
and [Sandbox DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/).
Provider absence, exact candidate bindings and physical recovery are observed
acceptance results rather than claims of provider-wide guarantees.

### Final acceptance

The unchanged full suite passed both tests on the published development code.
Optional lifecycle `e2e-b0241db2959a`, Project `prj_01m4brn3wtfvnrrdvn71av97jx`,
passed in 427.306s. App regression `e2e-4b5609001899`, Project
`prj_01m4bs1z2bfzara2anv01dj5dj`, deployment `dep_01m4bs84q4e8eak77hqqdc5h8k`, passed.
Aggregate: `745.31s (transform 230ms, setup 0ms, import 747ms, tests 744.48s, environment 0ms)`. Both exact owned cleanups verified with zero failures.
Evidence: `/private/tmp/vibeeasy-285-cloud-final-3.log`.

Final deterministic gate: 27 tasks / 1,731 tests passed. The immutable source-only
native fixture and both cold manual-checkpoint native pair cases passed with
zero owned container residue. Task 312 records focused PostgreSQL/runtime proof
and the development publication versions. No timeout or retry policy changed;
all earlier failures above remain retained. No production publication or database
reset occurred. App remains the ordinary default; the temporary acceptance catalog
and its owned Project artifacts were removed. Task 303 is next; it was not started.

```text
Never-DB Project: public creation database_enabled=false; Working and Live passed.
Source-only checkpoint: exact ready backup with snapshot_id=null; R2 size verified.
Physical recovery: saved source restored; uncheckpointed source discarded.
DB-less release: exact candidate served successfully.
No-D1 evidence: no snapshot/production ownership/provider D1/candidate DB binding.
Enable-only evidence: MCP false→true preserved source and no database artifacts.
DB source change: ordinary workspace writes added canonical config/migration/API.
Development restore: paired SQL digest/size/marker and saved row A restored.
First production D1: lazily provisioned only for the first DB-using release.
Dev/prod data separation: development row A absent; production row B persisted.
D1 reuse: code-only release kept exact database identity and row B.
Later DB-less release: snapshot null, database/migrate skipped, candidate DB omitted.
Retained D1 evidence: owned D1 identity retained, capability remained true.
Settings browser proof: actual dashboard Off/On reflected ProjectResource.
App regression: immediate checkpoint, paired restore truth, Live Notes persistence.
Cleanup: both final runs verified; provider/R2/PostgreSQL/catalog/account ownership.
Failures retained: historical App retirement defect and later connection interruptions.
```
