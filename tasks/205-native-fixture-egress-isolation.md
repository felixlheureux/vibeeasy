# Task 205 — Make Native Docker Testing Deterministic and Isolate External Egress

**Priority:** P0.
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** [204](204-workers-test-lane-separation.md).

## Goal

Finish the native Sandbox 1.0 test architecture so deterministic Docker/container correctness is offline, receipt-owned and isolated from public-network acceptance.

## Preserve proven Task-200 fixes

Keep:

~~~text
live Docker creation recording
stable-ID ownership verification
bounded recorder
receipt-based cleanup
no broad historical resource deletion
fileParallelism:false where shared local Docker capacity requires it
~~~

Do not revert to retrospective Docker event history.

## Deterministic native lane

`test:runtime:sandbox` must prove only locally controlled behavior.

All dependency installation in this lane must use prefetched/canonical material and offline mode.

Audit:

~~~text
semantic TypeScript setup
starter D1
Vite/HMR
any package-manager invocation
Git/network intercept tests
~~~

A deterministic native run must not require npmjs.org, GitHub or Cloudflare network.

Require `execution_outcome: completed`, not only exit code 0, for setup commands that authorize later assertions.

## Egress lane

Make `test:runtime:sandbox:egress` a truly narrow external-network lane.

It must not inherit:

~~~text
PostgreSQL/Testcontainers setup
starter application fixtures not required by the test
unrelated integration setup
~~~

It should retain only native image/container ownership setup required to execute the egress probe.

The registry/HTTPS assertion must require:

~~~text
kind=result
exit_code=0
timed_out=false
truncated=false
execution_outcome=completed
expected HTTP status
~~~

A TLS/network failure remains a failed egress acceptance result.

## Native fixture composition

Avoid config spreading that silently imports unrelated globalSetup/provide state.

Create a small reusable native base config/helper if necessary, then compose deterministic-native and egress configs explicitly.

Do not create a generic testing framework.

## External dependency policy

Document:

~~~text
deterministic native correctness
!=
public internet acceptance
!=
real cloud/provider acceptance
~~~

Task 193 remains responsible for deployed Cloudflare/provider behavior.

## Acceptance

- [ ] Main native suite runs with networking unavailable and still passes.
- [ ] Egress suite has no PostgreSQL/Testcontainers dependency.
- [ ] Egress success requires completed execution semantics.
- [ ] Native setup commands reject exit-zero unknown outcomes.
- [ ] Docker ownership cleanup leaves zero owned resources on success and failure.
- [ ] No historical unrelated Docker resource is deleted.
- [ ] Docs no longer claim the deterministic suite requires package-registry HTTPS.
- [ ] Turbo exposes native and egress as separate uncached lanes.

Stop before CI/final repeated acceptance.
