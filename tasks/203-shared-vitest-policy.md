# Task 203 — Establish Shared Vitest Policy and Package Test Projects

**Priority:** P0.
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** [202](202-turbo-task-orchestration.md).

## Goal

Give all ordinary VibeEasy Vitest suites one shared repository policy, then compose package-specific configs from it instead of allowing every invocation to independently inherit host-sized defaults.

## Reference pattern

Cloudflare workers-sdk currently has a root shared Vitest config merged into package configs.

Adopt the pattern, not their exact defaults.

Do **not** adopt Cloudflare's global `retry: 1` or blanket 50-second timeout.

## Shared policy must own

At minimum:

~~~text
retry: 0
mock restoration/isolation defaults
reporter policy
base deterministic timeout/hook/teardown policy
ordinary Node worker policy
common failure diagnostics where useful
~~~

Worker-runtime/native/external lanes may override only what their mechanism requires.

## Package configs

Create explicit configs for packages currently running bare `vitest run`, including at least:

~~~text
@vibeeasy/contracts
@vibeeasy/config
@vibeeasy/db
@vibeeasy/dispatch
Auth ordinary Node tests
Control panel worker/jsdom tests
Platform ordinary Node tests
~~~

Use `mergeConfig`/project composition carefully; verify arrays/reporters/setup files are not accidentally duplicated.

### Concurrency

This task owns **ordinary Node/jsdom inner worker budgets**.

The Task-200 evidence showed:

~~~text
Contracts: 7 files → 7 workers
Config:    6 files → 6 workers
~~~

while several workspaces were admitted concurrently.

Replace machine-sized defaults with an explicit repository policy.

Do not choose per-package numbers by guesswork. Measure file counts and task costs, then choose a small shared default plus narrow overrides only where justified.

Useful parallelism must remain.

### Test taxonomy

Separate unit versus integration naming/configuration where a package currently mixes fundamentally different resource classes.

Do not move PostgreSQL integration into pure unit projects.

Do not move jsdom tests to Node or vice versa simply to reduce processes.

### Dashboard regression

Preserve Task 175's 3-second Testing Library observation budget.

Preserve the Task-200 split of the former giant onboarding test if it remains behaviorally equivalent.

Do not increase whole-test/DOM timeouts as a concurrency fix.

## Expected changes

Likely:

~~~text
vitest.shared.ts
package-level vitest.config.*
package.json test scripts
apps/control-panel/vitest.config.ts
apps/auth configs
apps/platform ordinary Node config
docs/testing.md
~~~

## Proof

Measure and record before/after:

~~~text
workspace task
test files
effective Vitest workers
wall time
discovery count
~~~

Run package-alone tests and normal Turbo-overlapped tests.

Verify the former 13-worker Contracts+Config burst is replaced by the intended bounded policy.

## Acceptance

- [ ] One shared Vitest policy owns ordinary defaults.
- [ ] All ordinary package configs compose from it.
- [ ] Default retry remains zero.
- [ ] No blanket timeout inflation.
- [ ] Node/jsdom worker policy is explicit and measured.
- [ ] Package test counts/assertions remain intact.
- [ ] Dashboard Task-175 behavior remains intact.
- [ ] PostgreSQL integration remains a distinct resource class.
- [ ] Docs explain shared defaults and allowed overrides.

Stop before workerd/native lane redesign.
