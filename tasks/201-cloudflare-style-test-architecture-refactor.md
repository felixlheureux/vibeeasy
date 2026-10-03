# Task 201 — Cloudflare-style Test Architecture Refactor

**Status:** Closed by operator acceptance in Task 206; see final closeout and recorded exceptions.

**Type:** Parent Plan / Blocking Test Architecture Gate — execute children, not this file.
**Priority:** P0 — mandatory before Task 193.
**Working branch:** `migrate-sandbox-1`.
**Predecessor:** Task 200 remains the historical diagnosis/evidence owner for the post-Sandbox-1.0 concurrency failures. Do not enlarge or reopen Task 175.

## Goal

Replace VibeEasy's ad-hoc recursive-pnpm test scheduling with a deliberate monorepo test architecture modeled on Cloudflare's current `workers-sdk` shape:

~~~text
pnpm
→ package manager / workspace dependency graph

Turbo
→ repository-wide task graph, outer concurrency and cache ownership

shared Vitest policy
→ consistent test defaults and package-specific composition

plain Vitest
→ pure Node/domain/package tests

@cloudflare/vitest-plugin
→ tests that actually need Workers/workerd/DO bindings

native Docker fixture lane
→ deterministic local Sandbox/container correctness

explicit egress / cloud / browser / OAuth lanes
→ external-network and deployed-provider acceptance
~~~

This gate exists because Task 200 established that multiple independent workspace Vitest pools, workerd instances and Docker/native execution currently compete without one repository-wide scheduler. The new architecture must make the resource model explicit instead of continuing package-by-package worker guessing.

## Authoritative reference architecture — verify before coding

Recheck current Cloudflare `workers-sdk` main and current official testing docs before implementation. The reviewed pattern at task authoring is:

- `pnpm` remains the package manager.
- Turbo orchestrates workspace tasks through a root `turbo.json`.
- Cloudflare maintains a root shared Vitest config merged into package configs.
- CI runs package tests and fixture tests as distinct lanes.
- Cloudflare bounds outer Turbo concurrency (reviewed CI: packages `--concurrency=3`, fixtures `--concurrency=2`) specifically to prevent CPU starvation when heavyweight suites overlap.
- Workers Vitest integration is used where tests need workerd/runtime/bindings/DO internals.
- Broader fixtures/E2E are kept in separate lanes.
- Their shared config currently contains large 50s timeouts and `retry: 1`; **VibeEasy must not copy those defaults blindly.**

Reviewed upstream files:

~~~text
cloudflare/workers-sdk:
  turbo.json
  vitest.shared.ts
  vitest.workspace.ts
  .github/workflows/test-and-check.yml
  package-specific vitest.config.*
~~~

Official docs:

~~~text
https://developers.cloudflare.com/workers/testing/
https://developers.cloudflare.com/workers/testing/vitest-integration/
https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/
https://developers.cloudflare.com/workers/testing/test-harness/
~~~

Record current upstream behavior and any relevant version changes before implementation.

## Locked VibeEasy decisions

### pnpm stays

Do not replace pnpm.

~~~text
pnpm owns:
- install
- lockfile
- workspace dependency relationships
- package resolution

Turbo owns:
- task graph
- outer task concurrency
- affected/cached execution
- task execution history
~~~

### No generic retries

Do **not** copy Cloudflare's current `retry: 1` default.

VibeEasy's default deterministic tests remain:

~~~text
retry = 0
~~~

A failed test is evidence, not an automatic second attempt.

### No blanket 50-second defaults

Do not copy Cloudflare's shared 50s test/hook/teardown defaults.

Keep short deterministic defaults where they are valid. Heavy fixture/workerd/native suites may own longer explicit budgets at their config/test boundary with documented mechanism.

### No global serialization

Turbo must preserve useful parallelism.

Do not make:

~~~text
turbo --concurrency=1
pnpm workspace-concurrency=1
maxWorkers=1 everywhere
fileParallelism=false everywhere
~~~

the default architecture.

### External network is not deterministic correctness

The main native correctness lane must remain offline/deterministic.

Public npm registry, real GitHub, real Cloudflare, OAuth-host, browser-provider and similar external acceptance belong in explicit lanes that are not silently folded into the deterministic default check.

### Cloudflare Vitest only where workerd semantics matter

Do not run pure domain/config/contracts/PostgreSQL/jsdom tests inside workerd merely for uniformity.

Do not move direct Durable Object/container-internal tests away from the Workers Vitest integration merely to reduce concurrency.

### Task 200 evidence remains historical input

Task 200's measurements, Docker live-ownership repair and failure samples remain useful evidence.

Do not rewrite Task 200 as though this architecture was already its planned fix.

The new gate owns the replacement architecture and final reliability proof.

---

# Execution plan

1. [202 — Turbo outer task graph and repository scheduling](202-turbo-task-orchestration.md)
2. [203 — Shared Vitest policy and package test projects](203-shared-vitest-policy.md)
3. [204 — Workers/workerd runtime and integration lane separation](204-workers-test-lane-separation.md)
4. [205 — Native Docker fixture and external-egress isolation](205-native-fixture-egress-isolation.md)
5. [206 — Test CI, caching, concurrency and final reliability acceptance](206-test-architecture-ci-acceptance.md)
6. Only then close this parent gate and proceed to Task 193.

Required order:

~~~text
202 → 203 → 204 → 205 → 206 → close 201 → close/resolve 200 evidence gate → close 194 → 193
~~~

If a child discovers an independent product/runtime defect, create a narrow follow-up before 206 rather than expanding that child into another epic.

---

# Target test taxonomy

The final repository should have named, understandable resource classes.

## Lane A — cheap Node/package

Examples:

~~~text
@vibeeasy/contracts
@vibeeasy/config
@vibeeasy/db unit tests
@vibeeasy/dispatch
pure Platform unit/domain tests
~~~

Properties:

~~~text
plain Vitest
no workerd
no Docker
no Testcontainers unless explicitly integration
fast
cacheable when inputs permit
~~~

## Lane B — app/integration

Examples:

~~~text
Auth PostgreSQL integration
Platform PostgreSQL integration
dashboard jsdom/App/Router/Query/MSW integration
root structural/config tests
~~~

Properties:

~~~text
plain Vitest where possible
Testcontainers only where DB behavior is genuinely required
finite explicit worker budget
no public network
~~~

## Lane C — Worker/runtime

Examples:

~~~text
Durable Object behavior
Miniflare/workerd routing
Workers bindings
starter D1 runtime
~~~

Properties:

~~~text
@cloudflare/vitest-plugin
bounded workerd concurrency
direct bindings/runInDurableObject only where appropriate
not mixed with unrelated Node package tests
~~~

## Lane D — native fixture

Examples:

~~~text
Sandbox 1.0 native Container lifecycle
native process supervision
native files
semantic role
local D1 in generated starter
preview/HMR through native image
~~~

Properties:

~~~text
explicit Docker-backed command
offline deterministic dependencies
receipt-verified ownership cleanup
file-level serialization only if justified by shared Docker capacity
no public npm/GitHub/Cloudflare dependency
~~~

## Lane E — external acceptance

Examples:

~~~text
public HTTPS egress
real GitHub smart HTTP
real Cloudflare
real browser provider
real OAuth hosts
hosted assistants
~~~

Properties:

~~~text
explicit command
not ordinary deterministic check
real credentials/prerequisites explicit
no fake pass when unavailable
network/provider failure classified honestly
~~~

---

# Target command contract

Preserve simple developer entry points.

The final architecture should make commands conceptually similar to:

~~~text
pnpm check
→ deterministic required local gate through Turbo

pnpm test
→ deterministic repository tests through Turbo

pnpm test:native
→ deterministic Docker-backed native fixture lane

pnpm test:egress
→ explicit public-network native egress lane

pnpm test:cloud
→ real provider acceptance

pnpm test:browser / auth browser
→ explicit browser-backed journeys
~~~

Exact names may preserve current commands where clearer.

The default `pnpm check` must not require:

~~~text
Cloudflare API credentials
GitHub network
npm registry
hosted model
real browser SaaS
public internet
~~~

except dependency installation already completed before the check.

---

# Resource model

Turbo owns outer task admission.

Vitest/workerd own inner parallelism, but each lane gets a deliberate finite policy.

The final model must answer:

~~~text
How many workspace/package tasks may run at once?
How many Vitest workers may each class use?
How many workerd processes may run concurrently?
Which fixtures must serialize files?
Which external lanes must not overlap with deterministic acceptance?
~~~

Do not derive all values from an 8-core developer laptop and call them universal.

Choose local/CI defaults using actual supported environments, with CI-specific outer concurrency only when needed.

Cloudflare's current numbers are evidence of the pattern, not VibeEasy's required values.

---

# Caching rules

Turbo caching must be conservative.

Safe examples may include:

~~~text
pure typecheck
pure build output
pure Node tests with deterministic local inputs
structural checks
~~~

Never cache a task result whose correctness depends materially on:

~~~text
Docker native state
Testcontainers state
external provider/network
browser provider state
cloud credentials
real OAuth
timing/fault-injection acceptance
~~~

unless the task inputs/output semantics genuinely make replay safe.

No cache hit may substitute for a required explicit native/cloud acceptance run in Tasks 201/193.

---

# CI direction

Current VibeEasy CI is manual-only and currently runs one broad `pnpm check`.

The refactor should prepare or repair CI into explicit lanes, following Cloudflare's shape without copying their entire matrix:

~~~text
checks
package/app tests
Worker/runtime tests
native fixture (where runner supports Docker)
explicit external/cloud acceptance separately
~~~

Task 206 owns exact CI activation decision. Do not silently enable destructive/cloud jobs on pull requests.

---

# Completion criteria

- [ ] Turbo is the single outer task scheduler for repository checks/tests/builds; pnpm remains package manager.
- [ ] Shared Vitest configuration exists and package configs compose from it rather than independently inheriting machine-sized defaults.
- [ ] Test taxonomy/lane ownership is explicit in code and docs.
- [ ] Worker/workerd tests use Cloudflare's supported integration only where needed.
- [ ] Native deterministic fixture is offline and distinct from public-egress acceptance.
- [ ] Outer and inner concurrency are both bounded deliberately, with useful parallelism retained.
- [ ] No default retries or blanket timeout inflation were introduced.
- [ ] Default deterministic check is network/provider independent.
- [ ] Turbo cache rules do not hide native/provider acceptance.
- [ ] Repeated final-SHA acceptance proves reliable default checks and native fixtures under the new architecture.
- [ ] Task 193 remains blocked until Task 206 passes.
- [ ] Task 200's historical findings are reconciled explicitly into the new architecture report rather than discarded.

## Stop / report

Each child reports changed task ownership, before/after command graph, effective concurrency, cache behavior, tests, performance, and deviations.

The parent closes only when the repository has one coherent testing architecture and Task 206 has proven it. Do not deploy Sandbox development cutover in this parent.


## Operator-accepted Task-206 closeout — 2026-10-03

The user directed us to move on during Task 206's repeated acceptance. This gate is closed by explicit operator acceptance with the remaining repetitions waived; this is not a claim that every original acceptance checkbox was proven. [Task 206](206-test-architecture-ci-acceptance.md#implementation-and-operator-accepted-closeout--2026-10-03) records exact configuration, versions, counts, timings, resource samples, failed fixture/launcher experiments and skipped work. Four final-configuration default checks passed (992 tests each), independent package and Worker lanes passed, and the combined same-owned-Project F1–F5 native/PostgreSQL journey passed. GitHub CI remained suspended/manual-only and unexecuted as requested. Task 193 is next; deployment/retirement and shared-resource mutation were not performed.

Task-200 reconciliation: live creation receipts fixed the demonstrated retrospective Docker ownership leak; offline native/explicit egress separation removes public registry availability from deterministic correctness; Turbo outer admission and shared finite Node/workerd budgets replace unbounded nested package scheduling. Actual final task overlap peaked at two, Node workers at four and default workerd at two, versus historical 13 Node workers/six workerd. This is measured resource reduction, not proof that one mechanism caused every historical failure. External TLS/provider variability and Test1's historical cause remain unproven. Final repeated native/overlap, egress, the fifth final default and new matched serial control were stopped/waived, so reliability beyond the recorded samples remains unverified. Existing Task-200 raw failure tables, serial comparison and Task-194 destruction erratum remain intact; Tasks 195–199 are not reopened. The prior automatic retained-lease recovery could destroy ephemeral source; ordinary settled conflicts now release ownership, while unresolved durable command effects remain fail-closed.
