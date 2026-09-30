# Task 161 — Control Panel Local and Cloud-Backed Development

**Priority:** P0 — immediately after Task 159, before Task 160 and Task 100

## Task-size and engineering gates

One outcome: make developer startup select an explicit, safe backend topology through a small canonical command/configuration path. Apply `TEMPLATE.md` and `docs/task-authoring.md`. Boundaries are startup/config generation, process lifecycle, and auth/read proof; maximum three milestones. This is not a frontend rewrite, infrastructure project, or complete offline provider simulator.

Task 159 is already being implemented. Do not edit, resize, or interrupt it. Inspect its completed scripts/config before this task begins and preserve newer correct work. Task 160 remains the owner of HTTP error semantics, browser-safe data configuration, and authenticated cache isolation; Task 100 remains Projects UI.

## Goal and placement

A developer can deliberately choose local dashboard code against deployed development services or a local control plane, see where data and writes go, and start/stop the owned processes without accidental environment switching.

```text
159 (finish current frontend foundation)
→ 161 (this startup/configuration contract)
→ 160 (data boundary and cache isolation)
→ 100 (Projects page)
```

## Context and starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/local-development.md`, `docs/control-panel-frontend.md`, `docs/configuration.md`, `docs/testing.md`, `docs/external-dependency-research.md`, and Tasks 99, 159 and 160.

Inspect root/app `package.json` scripts, `apps/control-panel/vite.config.ts`, the three applications' Wrangler configs/generators, `apps/control-panel/src/worker.ts`, Platform session facade/identity routes, `packages/config` environment/load-node/contract owners, `docker/docker-compose.yml`, existing DB migration/admission tooling, and dashboard browser fixtures. Reuse those owners; do not create a parallel dotenv/config system.

At review commit `f34cd60`, `dev:dashboard`, `dev:api` and `dev:auth` are independent local commands. The dashboard assumes localhost:5173, Platform localhost:8787 and Auth localhost:8788, but listening ports are not consistently enforced. Selecting `VIBEEASY_ENVIRONMENT=development` in Vite picks deployment-generated config, not a verified hybrid profile. Config generators also share outputs that typecheck/deploy can overwrite. Treat this as a starting diagnosis, not permission to replace Task 159's newer implementation.

## Locked command and topology contract

Commands below are deliverables, not a claim they already exist.

| Root command | Execution and data target |
| --- | --- |
| `pnpm dev:dashboard:cloud` | Local Vite + local dashboard Worker; only the Platform service binding targets deployed development `api-dev`. Auth, control-plane DB and Project infrastructure stay behind that deployed Platform. |
| `pnpm dev:local` | Coordinated local dashboard + Platform + Auth with local PostgreSQL and configured local Worker state. |
| `pnpm dev:dashboard`, `pnpm dev:api`, `pnpm dev:auth` | Preserve low-level local-only process commands; do not silently redirect existing aliases to cloud. |
| `pnpm check` | Isolated deterministic checks; no inherited remote binding or live-provider credentials. |
| `pnpm test:cloud ...` | Existing explicit deployed acceptance, preflight and fixture ownership. |

Cloud-backed development is the normal UI workflow, but it must be requested by the explicit cloud command. Backend source edits do not change deployed `api-dev`; use local mode for coordinated frontend/backend edits, then deploy separately for cloud proof. Both modes keep browser requests same-origin through the existing dashboard adapter. No direct browser bearer-token/CORS workaround, new tunnel/bridge, second deployed dashboard, or automatic fallback to cloud, local mocks, or production.

Local control plane does not mean every provider feature works offline. Document GitHub/Sandbox/Browser Run requirements separately; provider-unavailable operations fail truthfully. Do not add fake success, enable remote resources implicitly, or import development/production credentials just to start the local identity/read loop. Project-local D1 means state inside its Project Sandbox; it is distinct from local developer PostgreSQL and may be in a cloud Sandbox in hybrid mode.

## Configuration and safety invariants

- Separate code execution location from backend target. Use one explicit typed startup profile resolved by existing configuration tooling; a generic environment variable or the current `test` label is not proof of local isolation. Reject contradictory/inherited target selection before starting work.
- Root scripts are thin developer entry points, package scripts run one application, shared configuration owns origins/ports/service names/allowed targets, and existing generators emit the selected profile. No duplicated host/port literals or secret values in package scripts, UI code or `VITE_*`.
- Local mode uses explicit loopback listeners, the local Auth/Platform service names, and verified local PostgreSQL coordinates. Fail on occupied ports instead of silently selecting alternatives. Derive advertised URLs and listener settings from the same owner. Local DB setup/migration is an explicit existing-tool step; reject a remote DB target for that step.
- Hybrid mode allows only the configured development account/service, with `remote: true` on the Platform service binding using Cloudflare's supported path. Keep the actual local dashboard origin in local config; never reuse the deployment's `dash.vibeeasy.dev` origin for localhost requests. Do not independently bind local Auth/DB to deployed services.
- No production startup target. Validate profile, account/service selection and credential precedence before remote interaction; do not rely on a hostname substring. Print local dashboard URL, backend mode/target, data location, and a warning that cloud writes affect shared development data and can incur provider costs. No secrets in banners/logs.
- Keep Cloudflare developer authentication separate from product user sign-in. Use the established Wrangler/operator credential path with documented minimum permissions; never copy Auth signing secrets, DB credentials or provider tokens into the browser or local dashboard runtime merely to reach `api-dev`.
- Preserve host-only HttpOnly cookies, origin/CSRF checks, independent Platform authorization, and canonical error semantics. Verify Secure-cookie behaviour on the chosen local origin; use local HTTPS when needed, not attribute stripping, broad cookie domains, disabled TLS verification, or `NODE_TLS_REJECT_UNAUTHORIZED=0`.
- Ports do not isolate cookies. Define a safe mode-switch rule so local and cloud-backed sessions/state are never silently reused under one localhost host. Use distinct approved loopback hostnames or an explicit sign-out/session-reset workflow, with browser proof; do not invent a new auth system. Never transfer cookies from deployed `dash.vibeeasy.dev` into local browser storage.
- Distinguish local, hybrid, deployment and test generated outputs/selection. Starting one mode, running typecheck/types generation, or preparing deployment must not overwrite a running mode's input or leak remote settings into tests. Ignore generated sensitive files and validate output before use. No credentials committed to disk artifacts, console output, or source.
- Startup performs no deployment, `tofu apply`, remote migration, resource provisioning, database reset or volume deletion. It may ensure the known local PostgreSQL service is available without erasing data. Use existing explicit setup/admission steps to create a local test user; do not create a hidden auth bypass or hard-coded live account.

## Narrow upstream research

Before implementation verify the pinned Cloudflare Vite/Wrangler versions and current official remote-service-binding, multi-Worker discovery, local HTTPS, port and configuration-selection behaviour. Check the existing Auth cookie/origin path against the selected local scheme/host. Preserve the product invariants if an option has changed; route unrelated auth/provider defects to a small owning task rather than weakening security here.

Official starting points:

- https://developers.cloudflare.com/workers/local-development/
- https://developers.cloudflare.com/workers/local-development/supported-bindings/
- https://developers.cloudflare.com/workers/development-testing/multi-workers/
- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/workers/vite-plugin/

The current Cloudflare local-development guide documents per-binding remote connections, local Worker execution, and remote writes affecting the selected resource. This establishes the mechanism, not that VibeEasy's hybrid auth flow already passes. Revalidate supported URLs/options, record pinned versions, guarantees versus observed behaviour, required permissions and consequences. No blanket dependency upgrade.

## Implementation playbook

### Milestone 1 — Explicit profiles and non-overlapping configuration

Extend the existing typed tooling/config owners with local and cloud-development startup selection. Generate actual listener/origin/service bindings from one source. Lock ports and same-origin routing, reject unsupported/production combinations, keep remote bindings out of local/test profiles, and separate generated artifacts from deploy/typecheck outputs. Cover selection and failure cases before wiring launch commands.

Reuse Task 159's Vite/Worker integration. Do not bypass its preset/router/TS conventions or pre-implement Task 160's frontend transport/cache redesign. Update deployment selection only as needed to prevent accidental reuse; do not deploy anything as part of the implementation gate.

**Gate:** configuration tests demonstrate exact local versus hybrid targets, mismatch rejection, test isolation, and no active-config clobbering.

### Milestone 2 — Thin launchers and predictable lifecycle

Add the two named root commands, retaining existing local aliases. Reuse established scripts and supported multi-Worker development mechanisms; use the smallest process runner needed, not a generic supervisor framework.

For local mode, validate Docker/PostgreSQL/setup prerequisites, start or reuse only explicitly verified local dependencies, and run Auth, Platform and dashboard with their fixed ports/service identities. Reuse committed DB migrations through an explicit local setup step. For hybrid, start only local dashboard code and the supported remote binding connection; do not require local PostgreSQL or copies of backend runtime secrets.

Use bounded observable readiness checks and return an actionable error for unavailable services, bad credentials, port conflicts, missing migrations or config. A successful unauthenticated response may prove reachability, not successful user authorization. Do not print ready until the selected topology is reachable. Label process logs without echoing secrets.

Ctrl+C, child exit and partial-start failure must shut down only children/resources owned by the launcher, preserve the failing exit result, and release listeners. Never use broad `pkill`, kill another developer's existing listener, stop an unrelated Docker stack, destroy Project Sandboxes, or remove persistent local data. Readiness/termination budgets have a named canonical tooling/config owner. No fixed sleep as readiness and no background orphan process.

**Gate:** start/stop and injected startup failure/port conflict behave predictably on supported macOS/Linux environments; document any platform limitation rather than claiming untested support.

### Milestone 3 — Auth/read proof and concise operator documentation

Reuse the current browser/auth fixture to prove each selected mode through local built/Vite UI → actual dashboard Worker → intended Platform → intended Auth/database: unauthenticated read, sign-in, authorized identity read, sign-out, and cookie/origin isolation. Include HMR without backend redeployment and safe switching between local/cloud-backed sessions. Task 160 later strengthens identity/cache payloads; do not wait for or implement those changes here.

The hybrid smoke uses an owned non-production user and deployed development infrastructure. The local smoke uses real local backend/auth/database; neither is satisfied by mocking every `/api/*` response. If a provider-only local operation needs an unavailable capability, record it outside the proven auth/read subset. Do not create Projects just for readiness or add public test-only controls.

Tests cover wrong/production target, missing remote authorization, unreachable binding, conflicting port, stale generated config, inherited cloud configuration during ordinary checks, local DB URL rejection, and interrupted startup cleanup. Use small configuration/process tests plus the existing browser fixture, not another E2E framework. Capture safe diagnostics before owned fixture cleanup; never delete shared development data by naming heuristics.

Update `docs/local-development.md` as the single setup owner: a short mode/command/data-location table, prerequisites, exact local setup/admission/migration steps, cloud developer authorization versus user sign-in, safe origin/mode switching, supported provider limitations, readiness/stop behaviour and troubleshooting. Link from the frontend guide rather than duplicating setup. Align root/app script descriptions and queue/parent/scoped-agent sequence references; do not present new commands as implemented until verified.

## Verification and acceptance

Run focused config/launcher tests, affected package typechecks/builds, existing configuration/architecture scans and `corepack pnpm check`. Run the two browser smokes explicitly with their documented prerequisites. Ordinary checks stay SaaS-independent even in a shell previously used for cloud development. No silent passing skip for an unconfigured external proof.

- [ ] Explicit `dev:dashboard:cloud` and `dev:local` commands implement the documented topologies; existing aliases remain local-only.
- [ ] Typed profile/listener/origin/binding configuration rejects production, mixed targets and unwanted inherited cloud/test state without clobbering active/generated deployment inputs.
- [ ] Secrets, same-origin auth and mode-specific session/data isolation are preserved; no browser credential workaround or auth rewrite.
- [ ] Fixed ports, bounded readiness, owned-child shutdown and partial-start failure are proven without automatic destructive setup.
- [ ] Real local and cloud-backed auth/read/browser flows pass with targets and substitutions recorded; missing proof remains blocked, not passed.
- [ ] Local-versus-cloud data/provider limitations and setup commands have one concise documentation owner.
- [ ] Focused/full checks, explicit external evidence, cleanup and supported platform results are reported accurately.

## Stop and completion report

Stop after reliable startup/configuration and its auth/read proof. No Task-159 expansion, Task-160 cache redesign, Projects UI, production deployment, provider simulator, new secret manager, generic process framework, or Project D1/shutdown work.

Report command/config owners, chosen ports/schemes/hosts, target and credential validation, generated-file isolation, readiness/shutdown evidence, browser/backend components actually exercised, local/provider limitations, exact checks, external blockers, cleanup and docs impact. Preserve the current Task 159 implementation while adding this task to the queue.
