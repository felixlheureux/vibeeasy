# Task 205 — Make Native Docker Testing Deterministic and Isolate External Egress

**Priority:** P0.
**Status:** Completed 2026-10-03.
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

- [x] Main native suite runs with networking unavailable and still passes.
- [x] Egress suite has no PostgreSQL/Testcontainers dependency.
- [x] Egress success requires completed execution semantics.
- [x] Native setup commands reject exit-zero unknown outcomes.
- [x] Docker ownership cleanup leaves zero owned resources on success and failure.
- [x] No historical unrelated Docker resource is deleted.
- [x] Docs no longer claim the deterministic suite requires package-registry HTTPS.
- [x] Turbo exposes native and egress as separate uncached lanes.

Stop before CI/final repeated acceptance.

## Implementation and validation

The authoritative path remains each explicit Vitest config → the actual ProjectSandbox/ProjectCoordinator worker → native Docker image, with the existing live creation recorder and stable-ID receipts owning cleanup. `native-config.ts` shares only image/plugin wiring. Native and egress configs explicitly own their global setup and provided data; egress imports neither PostgreSQL setup nor starter fixtures.

The deterministic worker subclasses the production ProjectSandbox and shadows only container `start()` to force `enableInternet:false`; the actual workerd DurableObjectState, native admission, I/O and lifecycle remain intact. Canonical starter manifests/lock/policy and the image's prefetched store supply every frozen offline install. Git HTTP interception uses a fixed documentation address with `--resolve`, retaining real Host/path policy without public DNS. A bounded fixed-address HTTPS probe requires a completed command with a failed exchange; the public egress lane separately requires a completed, successful, untruncated result and HTTP 200.

The shared setup matcher rejects exit-zero unknown receipts, not-started commands, nonzero exits, timeouts and truncated results. Semantic/TypeScript/HMR/D1 setup and semantic queries use it; readiness cannot accept unknown commands. Ordinary native I/O commands require completed outcomes, while tests deliberately asserting unknown outcomes use the explicit observation helper. Both Turbo lanes are uncached and remain outside `check`. No production/runtime/public contract changed, and no image rebuild was required.

Research: checked current official [native Container API](https://developers.cloudflare.com/containers/api/durable-object-container/), [local Containers development](https://developers.cloudflare.com/containers/guides/local-dev/) and [pnpm offline install](https://pnpm.io/cli/install) against pinned Sandbox 1.0.0, Miniflare 5.20260921.0-alpha, Vitest plugin 1.2.2 and image pnpm 12.5.1. The local egress proxy can acknowledge a TCP connection before upstream routing; raw TCP acceptance is not internet reachability. The actual HTTPS exchange is the denial probe. Initial fixture experiments exposed workerd's requirement for an actual DurableObjectState and this TCP-proxy distinction; the final fixture preserves the native state and tests HTTPS. No provider capability or production invariant was changed to resolve those failures.

Validation passed:

- Focused matcher, live-recorder ownership and lane-discovery regressions: 15 tests / 3 files.
- Separate registry HTTPS lane: 1 test / 1 file, HTTP 200 with completed execution; no PostgreSQL/Testcontainers setup.
- Full default `corepack pnpm check`: all 25 executable tasks successful, zero cache hits, 72.281 seconds; all typechecks, deterministic tests, dashboard build, live starter D1, architecture/convention/lint/docs/config/Sandbox checks passed. Existing 58 lint warnings remain. The initial sandboxed run failed on localhost/Wrangler filesystem permissions; the authorized rerun passed.
- Final configuration/tooling and offline-worker typechecks passed, along with docs/convention checks.
- After strengthening the ordinary command helpers, the actual native I/O and network files passed: 19 tests / 2 files, 144.70 seconds. The final focused matcher/recorder/lane regressions also passed (15 tests / 3 files).

The final offline native aggregate passed: 29 tests / 7 files, 310.25 seconds, with native internet disabled and the actual HTTPS-denial probe. A scoped real-Docker inventory acceptance created one never-started unrelated control container and ran both a passing offline probe and an intentional assertion failure after compute startup, leaving cleanup to global teardown. Both runs left zero new native main/proxy containers and zero new run image tags; every pre-existing native/proxy and persistent PostgreSQL stable ID and every prior native image tag remained unchanged. The control was checked by ID/name/image before removal. Temporary failure source was removed. Logs are `/tmp/vibeeasy-task205-cleanup-success.log` and `/tmp/vibeeasy-task205-cleanup.log`; the scoped script is `/tmp/vibeeasy-task205-cleanup.mjs`. The first inventory experiment included automatically disappearing Testcontainers resources, then the acceptance was correctly scoped to native cleanup; another harness assertion read Vitest's stdout instead of stderr. Neither harness mistake was reported as passing acceptance. The final script checked the actual failed assertion and preserved inventories. CI, final repeated-overlap reliability, caching decisions and Task-200 reconciliation remain Task 206. Task 193 retains deployed Cloudflare/provider acceptance; no deployment or shared-resource retirement occurred.

Docs impact: updated `docs/testing.md` and `docs/local-development.md` for offline native correctness, separate internet acceptance, fixture composition and uncached lane commands. Configuration classification: test-local network fault injection and observation bounds; no deploy-time knob or public contract change.
