# Task 189 — Sandbox 1.0 release, image and native lifecycle

**Priority:** P0 — next executable task, before 187.
**Parent:** [188 — Sandbox migration plan](188-sandbox-sdk-1-migration-plan.md).
**Next:** [190 — Execution, files and processes](190-sandbox-1-execution-files-processes.md).

## Goal and task-size gate

Establish one verified native Container foundation: exact package/shim/toolchain, VibeEasy-owned Durable Object and canonical generated configuration. Do not migrate all application workflows here; 190–192 own their callers and 193 owns deployment acceptance.

This is a coordinated migration checkpoint, not an independently deployable release. The user's development-stage authorization permits necessary breaking changes and temporary compile failures on the migration branch. List remaining failures by owner; do not add compatibility aliases, no-op implementations or disabled tests to pretend the whole branch passes. No incomplete deployment.

Read the parent, `AGENTS.md`, `tasks/TEMPLATE.md`, `docs/configuration.md`, `docs/code-architecture.md`, `docs/testing.md` and `docs/external-dependency-research.md`. Task 141 remains completed and untouched.

## Authoritative starting path

- `apps/platform/package.json`, `pnpm-lock.yaml`: old exact preview package.
- `apps/platform/Dockerfile`: copies old daemon from `/container-server/sandbox`, preserves starter cache and semantic tooling.
- `apps/platform/src/sandbox/container.ts`: SDK subclass plus Git outbound function. Task 191 migrates that function; do not accidentally delete its security behavior.
- `apps/platform/src/sandbox/runtime.ts`: `getSandboxInstance`, `SandboxInstance`, `CloudflareWorkspaceComputeControl`, `withKeepAlive`.
- `apps/platform/src/env.ts`, `src/index.ts`, `src/sandbox/operations.ts`: bindings/exports/internal compute control.
- `apps/platform/wrangler.jsonc`, `apps/platform/scripts/wrangler-config.ts`, generated Worker types.
- `infra/modules/cloudflare-platform/` and its callers: inspect who owns each application/config field before changing it.
- `packages/config/src/`, `scripts/check-sandbox-version.ts`, `tests/sandbox-version.test.ts`, `apps/platform/src/sandbox/runtime.test.ts`: canonical policy and reproducibility guards.

Reuse the existing service → runtime → provider boundary and ProjectCoordinator. Do not move authorization, Git credentials or durable Project semantics into public transport handlers.

## Milestone 1 — Resolve artifacts and runtime support, then pin

Reviewed target is `@cloudflare/sandbox@1.0.0` and `cloudflare/sandbox:1.0.0`. Verify publication rather than treating a package.json on upstream main as a released artifact. Record npm integrity/tarball, exports, image digest/architecture, exact Wrangler/workerd and test-runner support. Example research commands, not automatic deployment:

```bash
corepack pnpm view @cloudflare/sandbox dist-tags --json
corepack pnpm view @cloudflare/sandbox@1.0.0 version dist exports dependencies --json
docker buildx imagetools inspect docker.io/cloudflare/sandbox:1.0.0
```

Download/inspect the exact tarball in an owned temporary directory, compare it with `0.13.0-next.751.1`, and inspect the shim image. Use official migration docs and native API types, not 0.12 or `/1-0-preview/` examples interchangeably:

- https://developers.cloudflare.com/sandbox/sdk/migrate/replace-the-sandbox-class/
- https://developers.cloudflare.com/containers/api/durable-object-container/
- https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/
- https://developers.cloudflare.com/workers/wrangler/configuration/

Native scheduling is beta even when the helper package says 1.0.0. If account/runtime support or artifacts are missing, report that concrete blocker. Never select old GitHub `releases/latest` 0.12.10, an unreleased Git checkout, or a floating `next` as an invisible substitute.

Install the exact target using the repository's pinned pnpm. Upgrade Wrangler, generated runtime types, workerd/Miniflare or `@cloudflare/vitest-plugin` only to a verified mutually compatible set required for the native API; record why each changes. Do not upgrade React, Auth, MCP, TypeScript or the entire workspace incidentally. Remove old transitive SDK dependencies only when no other legitimate consumer remains.

### Image and parity guard

Replace the old daemon copy/entrypoint with the matching `/usr/local/bin/sandbox-shim` helper and a minimal long-lived main process. Keep the current exact supported Node/glibc base and pnpm unless target compatibility requires a documented change. Preserve Git, curl, procps, CA certificates, starter `pnpm fetch --store-dir /pnpm/store`, Project directories and all immutable semantic scripts/language-server installation.

Verify required process-control utilities (`timeout`, `setsid` and process inspection) rather than assuming the base image contains them. Retain effective child reaping; a tini grep alone is not proof that native exec descendants are supervised correctly. Task 190 proves process-tree behavior. Remove old daemon ports/EXPOSE requirements that native networking no longer uses; document application/internal ports in their canonical owners instead.

Evolve `checkSandboxVersionParity` and its tests to check actual target package/shim identity, reproducible build inputs and the chosen bootstrap, not the deleted `/sandbox` COPY/ENTRYPOINT string. Keep negative mismatch tests. If using an image digest, record how it is tied to the package version; do not weaken parity to accept any tag. Build the actual image from the repository root context and smoke-check its tools, helper and main-process startup.

## Milestone 2 — Native DO and canonical configuration

Create the permanent `ProjectSandbox` class using `DurableObject` from `cloudflare:workers`, with `PROJECT_SANDBOX` binding and one named image key. Retire the SDK `Sandbox` subclass, `ContainerProxy` and `getSandbox` dependency, not reimplement their whole API locally. Task 191 owns removal of legacy routing consumers.

The dedicated Containers policy guide requires a new class/namespace/application. Its rule conflicts with the Sandbox in-place migration examples; follow the parent’s new-namespace default and verify exact current provider behavior in an isolated target. Do not test changing policy on the existing application: Worker deployment may succeed before container setup fails.

Add a new supported SQLite DO migration for ProjectSandbox. Do not rename or recreate ProjectCoordinator/BrowserQuotaLedger or edit already-applied provider migration tags to simulate a reset. Task 193 removes retired resources after disposition. No permanent dual-binding selection logic; one development cutover switches the current runtime.

Update the base and local/types/deploy config generators together:

- Native `scheduling_policy`, unique environment-specific application name and named `images` entry.
- Correct Dockerfile/build context for all repository COPY inputs; verify schema-supported fields rather than carrying old `image_build_context` blindly.
- Remove incompatible old per-application `image`, `instance_type` and `max_instances` fields from the native entry; choose equivalent supported instance/start policy through one canonical config owner. Do not accidentally replace an enforced quota with an unenforced startup hint.
- Explicit internet setting and startup env; preserve current requirements until Task 191 installs the precise egress policy.
- Retain required `nodejs_compat`; verify compatibility-date/runtime support for `ctx.container` and `ctx.exports`. Generate actual types; no `any`, declaration merging or casting around missing APIs.
- Inspect local launcher, deployment generator and OpenTofu ownership so they cannot produce different bindings/application names. Generated configs and secrets must not be committed accidentally.

Native RPC methods should expose only the narrow VibeEasy operations needed by later children. Do not expose arbitrary port forwarding or compute destruction publicly. Keep native Container/Process objects inside the DO; explicitly verify which Request/Response/stream values can cross RPC.

### Lifecycle invariants

Implement shared in-flight startup/setup with failure cleanup that allows later retry. Distinguish physical creation, startup readiness, and reinitialization of a restarted DO around an already running container. `running` alone is not application readiness. Observation methods must not call an eager ensure routine.

Reapply inactivity/egress setup after DO restart without erasing prepared files. Use one alarm owner for keepalive/managed work if required; no unconditional polling or `monitor()` call that accidentally keeps every idle dev server alive forever. Native monitor/stream activity can affect inactivity: verify the observed behavior and preserve the intended idle policy. Keepalive must last only as needed for real owned work and survive interruption safely, not be a permanent boolean in DO memory.

Do not copy the upstream example's destructive setup-failure cleanup for a container that may contain user work. Fail closed and preserve uncertain state. No automatic destroy/recreate after a generic network/reset exception.

Resolve a fresh same-identity DO stub after a transport-invalidating failure for subsequent observation. Do not retain broken stubs in a long-lived map or automatically retry side effects. Task 192 integrates this into ensure reconciliation.

Explicit compute destruction remains privileged, with typed purpose/correlation such as owned-test reset versus cleanup. No arbitrary caller string; no public API expansion. Task 192 updates fixture callers, 193 tests their attribution.

## Milestone 3 — Prove the foundation and hand off

Add narrow runtime/fake-native tests for: missing binding, concurrent startup, setup retry after failure, DO reconstruction around a running container, cold observation without start, inactivity rearming, no implicit destroy, and fresh stub resolution. Use real Workers/native runtime testing where its semantics matter; a plain JavaScript fake is not evidence that native startup works.

Run the updated parity guard, types generation/check, scoped lifecycle tests, config/architecture checks and the real image smoke. Attempt the full gate to inventory expected migration fallout; 192 is the integrated green gate. Keep failing callers assigned to 190–192 without hiding them.

No shared-development/production rollout in this checkpoint. A uniquely named disposable native runtime smoke is allowed only through the repository's explicit provider test setup and recorded resource ownership.

## Acceptance criteria

- [ ] Exact target artifacts and necessary toolchain compatibility are verified and recorded.
- [ ] Package/shim pins and regenerated lockfile match; actual custom image builds with all VibeEasy tools.
- [ ] Parity tests reject mismatch and no longer depend on deleted daemon bootstrap.
- [ ] One permanent native ProjectSandbox class/binding/configuration is established, without an SDK compatibility clone.
- [ ] All generated config modes agree; namespace/application migration is supported and preserves unrelated DOs.
- [ ] Lifecycle distinguishes cold start, live-container DO restart and passive observation; idle policy is deliberate.
- [ ] Failed stubs are not reused, uncertain work is not replayed, and setup failure does not destroy retained data.
- [ ] Exact passed checks and unfinished integration failures are reported; no half-migrated deployment.

## Stop and report

Stop at the verified foundation. Do not consume 190's command/file migration or 191's network policy. Report: artifacts and sources; package/toolchain diff; image/bootstrap evidence; config/schema diff; lifecycle/recovery proof; focused checks; unresolved callers; temporary work to remove; deployment performed/not performed; handoff to 190. Update only durable active docs relevant to the completed boundary, not historical task records.
