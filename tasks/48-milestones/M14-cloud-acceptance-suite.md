# Milestone 14: Real-Cloud Acceptance Suite Execution

## Status
**In progress — verifying the corrected boot-ID lifecycle witness (2026-09-24).**

The timestamp-based attempts below exposed an invalid placement-identity assumption. The user approved replacing the timestamp-change assertion with Linux boot-ID evidence. The focused lifecycle must pass before the final full suite.

## Objective
Verify the end-to-end distributed system against real Cloudflare, Neon PostgreSQL, and GitHub services using the safe cloud acceptance harness.

## Prerequisites
- Milestones 00 through 13 must be completed.
- Target environment must have `destructiveTestsAllowed: true`.
- Preflight checks pass via `tests/cloud/preflight.ts`.

## Execution commands
The wrappers load Doppler's `platform/test` configuration. The configured `test` environment currently targets the development Workers. Do not bypass the destructive-target gate.

```bash
corepack pnpm cloud:preflight
corepack pnpm test:cloud golden
# Only after the focused golden lifecycle passes:
corepack pnpm test:cloud
corepack pnpm check
```

## Suite
- `tests/cloud/auth-boundary.cloud.test.ts`: auth readiness, OAuth rejection on platform, discovery, and session façade.
- `tests/cloud/golden.cloud.test.ts`: OAuth/MCP, concurrent ensure, real preview/HMR, command execution, checkpoint persistence, and two explicit physical destruction/recovery cycles.

## Implemented
- Wrangler JSON is normalized once into a provider observation with `durableObjectId`, state, location, version, and created timestamp.
- Active placement requires `running`, DO identity, a valid provider creation timestamp, and a valid Linux boot ID. Inactive compute never passes activation. Exact Wrangler `--search` joins all pages before matching the Sandbox.
- During activation observation, the test reads `/proc/sys/kernel/random/boot_id` through `workspace.exec`. The boot ID must remain stable throughout observation; this traffic keeps the intended runtime active without changing keepalive or sleep configuration. No runtime probe runs during the post-destroy observation.
- Replacement requires a changed Linux boot ID and unchanged DO identity. The user explicitly approved this deviation after the cloud timestamp discrepancy was established. Provider `created` remains diagnostic evidence.
- Each preview loads before its active/replacement placement is observed. Browser contexts close before destruction.
- Destroy uses the existing private Service Binding and production `sandbox.destroy()` path, then requires absent/inactive/stopped provider observation. A replacement appearing before intentional recovery fails.
- Cleanup destroys the owned workspace even when the initial observation says stopped/inactive, since the failed run demonstrated potentially stale observations. It then verifies physical state loss; provisioning/unhealthy/failed states cannot pass cleanup.
- Timestamped safe placement observations and destroy-return timestamps provide lifecycle evidence. Failure diagnostics no longer label DO identity as a generation.

## Provider semantics verified / Research
Installed Wrangler **4.134.0**, `node_modules/wrangler/wrangler-dist/cli.js`, `buildInstanceRows` and `rowsToJsonOutput`:
- Joins `durable_objects[].deployment_id` to `instances[].id`.
- Emits `durableObject.id` for DO-backed JSON rows.
- Emits `inactive` without a matched physical instance.
- Emits matched `instance.created_at` as `created`; this is a supported public witness, not a canonical placement ID.

Official [Cloudflare Wrangler command reference](https://developers.cloudflare.com/containers/reference/wrangler-commands/) was checked; the installed implementation provides the precise JSON semantics. No undocumented API was called.

[Linux kernel documentation](https://docs.kernel.org/admin-guide/sysctl/kernel.html#random) defines `boot_id` as stable after its first retrieval. [Cloudflare runtime documentation](https://developers.cloudflare.com/containers/concepts/architecture/#container-runtime) states each container runs in its own VM. The runtime boot ID therefore distinguishes boots without treating either DO identity or the provider slot creation timestamp as a physical generation.

## Real-cloud evidence and discrepancy
Preflight passed with auth/platform release `bb836297467f9a068c27499995b6924b61bfcfba`, contract version 1.

Focused golden run, 2026-09-24:
- App: `01a0d354-d12a-73d8-8a1f-0e41174d41a9`.
- Concurrent workspace ensure succeeded, source read succeeded, and Playwright loaded the real preview with `VIBEEASY_E2E_INITIAL`.
- Initial placement observation failed after **62,134 ms** (60-second polling budget plus an in-flight CLI query).
- Observations from `12:13:11.067Z` through `12:14:08.777Z` consistently reported:

```json
{
  "durableObjectId": "94341d6b10bee70bb75f4c62ef686a3ed832268ceef2f14320321b4493dab81d",
  "name": "01a0d354-d12a-73d8-8a1f-0e41174d41a9",
  "state": "stopped",
  "location": "iad22",
  "version": "1",
  "created": "2026-09-23T18:53:56.544Z"
}
```

The configured account is `672764fb301314616907f08c99358164` (Doppler override); the configured application is `a03acadc-51a0-4d1d-9d4a-0004892bba08`. Supported `wrangler containers list --json` confirmed that application is active, named `api-dev-sandbox`, version 1, in that account. The platform service is `api-dev`, public origin `https://api-dev.vibeeasy.workers.dev`.

The creation witness predates the test app and also appeared on the known orphan after destroy. This is an observed discrepancy, not proof of a particular provider bug or timestamp meaning. The fixture must not accept stopped/inactive as running or substitute DO IDs for physical placement identity.

Later cleanup observation: at `12:18:33.945Z` the failed test app was reported **running**, with the same DO, location, version, and old creation timestamp. Explicit private destroy then produced **inactive** at `12:18:43.924Z`. This establishes delayed provider visibility beyond the discovery window and confirms the failed-run workspace was destroyed. It does not establish replacement timestamp uniqueness.

Lifecycle results:
- Placement A: no active witness obtained.
- First and second lifecycle destruction/recovery: not reached.
- Placements B/C: not obtained.
- Checkpoint recovery and dirty-state loss: not reached.

## Known orphan cleanup
Target `01a0d0db-038c-7a5b-8d6a-afeecbf6b423`:
- Before: inactive, DO `5beced9d9d77eee46e387fb25641a73739aff9aead196a2ca7f51f8fa5e7e661`, no location/version, assigned timestamp `2026-09-24T01:02:30Z`.
- Existing local operator invoked the private destroy path successfully.
- After, at `2026-09-24T12:18:08.884Z`: stopped, same DO, location `iad19`, version 1, created `2026-09-23T18:53:56.544Z`.
- No active placement observed afterward. One-time cleanup code lives outside the repository; no public endpoint or scavenger was added.

## Validation
- Focused deterministic fixture tests: **38 passed** (placement semantics and existing fixture ownership/diagnostics).
- Cloud TypeScript check: passed.
- Focused golden cloud test: **failed**, initial activation observation as recorded above.
- Full `corepack pnpm test:cloud`: **not run**, because the required focused golden gate failed.
- `corepack pnpm check`: **passed**, including PostgreSQL Testcontainers, after starting Docker Desktop. Biome reported 20 existing warnings, no errors.

## Follow-ups intentionally not done
No provider internal API integration, production runtime changes, timeout inflation, lifecycle redesign, orphan scavenger, or unrelated Task 48 work. Resolve the supported provider-observation discrepancy, then rerun the focused golden lifecycle and final configured full acceptance.
