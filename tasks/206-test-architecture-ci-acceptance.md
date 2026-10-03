# Task 206 — Validate Test Architecture, CI Lanes, Caching and Reliability

**Priority:** P0 — final child of Task 201; blocks Task 193.
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** [202](202-turbo-task-orchestration.md), [203](203-shared-vitest-policy.md), [204](204-workers-test-lane-separation.md), [205](205-native-fixture-egress-isolation.md).

## Goal

Prove the refactored Turbo/Vitest/Workers/native architecture is reliable, resource-bounded and understandable on the final SHA, then make CI reflect the same lane model without enabling unsafe cloud/destructive work.

## Final command graph

Document the exact final graph for:

~~~text
check
typecheck
test
test:unit/package
test:integration
test:worker
test:native
test:egress
test:cloud
browser/auth acceptance
~~~

Show which are deterministic, cacheable, Docker-backed or externally dependent.

## Turbo concurrency

Choose final outer concurrency from measured supported environments.

Cloudflare currently uses distinct package/fixture caps in CI because heavyweight workerd suites can starve runners. Follow the pattern, not their exact numbers.

Record:

~~~text
developer default
CI package lane
CI fixture/workerd lane
native lane
~~~

Do not make all lanes share one unexplained number.

## Inner concurrency

Record final effective:

~~~text
ordinary Node Vitest workers
dashboard/jsdom workers
PostgreSQL integration workers
workerd workers
native file parallelism
~~~

Prove the totals under actual Turbo overlap.

## Cache validation

For every cached task, prove:

~~~text
declared inputs are sufficient
expected outputs/logical result are safe to reuse
environment hashing is correct
~~~

Explicitly verify that native/egress/cloud/browser-provider acceptance cannot be silently satisfied by a stale Turbo cache hit.

Use `cache:false` where execution itself is evidence.

## CI

Refactor the current manual-only CI into clear non-destructive lanes.

At minimum separate:

~~~text
checks/type/build
ordinary package/app tests
Worker/runtime fixture tests
native Docker lane if runner environment supports it
~~~

External cloud/provider/hosted-client acceptance remains explicit/manual or appropriately gated unless the repository already has safe dedicated credentials and ownership.

Do not silently enable destructive development cutover, namespace deletion, production, hosted-model or real-cloud mutation on PRs.

Upload/store Turbo run summaries/logs where useful for diagnosing future scheduling failures.

## Reliability acceptance

At the final SHA/configuration:

1. Run at least five consecutive fresh-process default deterministic checks with no shell concurrency override and no retry.
2. Run ordinary package/app tests alone.
3. Run Worker/runtime lane alone.
4. Run native deterministic lane repeatedly.
5. Run full deterministic check concurrently with native lane for repeated samples under the final scheduler.
6. Run egress separately; report network/provider failures separately.
7. Confirm zero owned native Docker residue after every completed native run.

Do not retry failures until green.

Record:

~~~text
task graph
outer concurrency
inner workers
wall times
test counts
peak process/workerd counts
relevant RSS/load samples
cache hit/miss status
failure phase
~~~

## Reconcile Task 200

Task 200's historical evidence must remain intact.

Add a final resolution note explaining which observations were:

~~~text
fixed by Docker ownership repair
fixed by deterministic/offline lane separation
fixed by scheduler architecture
still external-network/provider variability
still unresolved
~~~

Do not claim one mechanism caused every historical failure unless evidence proves it.

Task 200 can be marked complete only when its final requirements are actually satisfied by this architecture.

## Parent 194 closeout

Run the combined same-Project remediation acceptance required by Task 194 after the final scheduler is stable.

Do not use scheduler flakiness as an excuse to weaken the runtime regressions from 195–199.

## Acceptance

- [ ] Final Turbo task graph is documented and reproducible.
- [ ] Outer/inner concurrency is measured and intentional.
- [ ] Default deterministic gate passes five consecutive fresh runs with retry=0.
- [ ] Repeated native deterministic runs pass with zero owned residue.
- [ ] Repeated deterministic+native overlap passes under the final scheduler.
- [ ] Egress remains separate and uncached.
- [ ] CI lanes mirror resource classes and remain non-destructive.
- [ ] Turbo cache cannot substitute for required native/provider execution.
- [ ] Task 200 final status is reconciled honestly.
- [ ] Task 194 combined closeout passes.
- [ ] Task 201 may close and Task 193 becomes the next executable task.

## Stop / report

Report exact final SHA, Turbo version, pnpm version, Vitest/Cloudflare versions, task graph, cache policy, worker/resource counts, all repeated-run tables, CI changes, Task-200 reconciliation, Task-194 closeout and remaining provider limitations.

Stop before Sandbox development cutover. Task 193 owns deployment and namespace retirement.
