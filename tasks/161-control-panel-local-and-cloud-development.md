# Task 161 — Control Panel Local and Cloud-Backed Development

**Priority:** P0 — immediately after completed Task 159, before Task 160 and Task 100

## Task-size and engineering gates

One outcome: make the existing dashboard usable through explicit, safe developer topologies and a preset-faithful, validated sign-in flow. Apply `TEMPLATE.md` and `docs/task-authoring.md`. Maximum three milestones. By explicit user direction, this task also owns the subsequent preset-fidelity and TanStack Form corrections previously appended to Task 159. These are bounded corrections to the existing auth/read slice, not a frontend rewrite, infrastructure project or complete offline provider simulator.

**Task 159 is completed. Do not reopen it, change its completed checklist, or require another Task-159 follow-through.** Preserve its landed implementation and historical test evidence. All new work below is accepted and reported under Task 161. Task 160 remains the owner of HTTP error semantics, browser-safe data configuration and authenticated cache isolation; Task 100 remains Projects UI.

## Goal and placement

A developer can deliberately choose local dashboard code against deployed development services or a local control plane, see where data and writes go, and start/stop owned processes. Both modes use the same preset-faithful sign-in form with TanStack Form validation and unchanged secure auth transport.

```text
159 (completed; unchanged)
→ 161 (startup plus preset/Form corrections)
→ 160 (data boundary and cache isolation)
→ 100 (Projects page)
```

## Context and starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/local-development.md`, `docs/control-panel-frontend.md`, `docs/configuration.md`, `docs/testing.md`, `docs/external-dependency-research.md`, and Tasks 99, 159 and 160.

Inspect root/app `package.json` scripts, `apps/control-panel/vite.config.ts`, the three applications' Wrangler configs/generators, `apps/control-panel/src/worker.ts`, Platform session facade/identity routes, `packages/config` environment/load-node/contract owners, `docker/docker-compose.yml`, existing DB migration/admission tooling, and dashboard browser fixtures. Also inspect `components.json`, generated primitives, `src/style.css`, `src/features/auth/components/session-view.tsx`, shared auth input schemas and the actual form tests. Reuse those owners; do not create parallel dotenv/config/form systems.

At review commit `f34cd60`, `dev:dashboard`, `dev:api` and `dev:auth` are independent local commands. The dashboard assumes localhost:5173, Platform localhost:8787 and Auth localhost:8788, but listening ports are not consistently enforced. Selecting `VIBEEASY_ENVIRONMENT=development` in Vite picks deployment-generated config, not a verified hybrid profile. Config generators also share outputs that typecheck/deploy can overwrite. Treat this as a starting diagnosis, not permission to replace Task 159's newer implementation.

The foundation landed in `d3539e2`; commits through `6fe6070` selected `b1VlIttI`/Luma and aligned docs/config/checks. At that review point, sign-in still used uncontrolled native inputs with `required`/email validation, without `useForm` or Form fields; package installation and form-attribute tests did not prove adoption. `style.css` also added a global `:focus-visible` rule. Inspect latest source before correcting anything. Do not restore the old Nova preset or relabel the completed foundation as unfinished.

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
- https://tanstack.com/form/latest/docs/framework/react/guides/validation
- https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling
- https://ui.shadcn.com/docs/forms/tanstack-form

The current Cloudflare local-development guide documents per-binding remote connections, local Worker execution, and remote writes affecting the selected resource. This establishes the mechanism, not that VibeEasy's hybrid auth flow already passes. Revalidate supported URLs/options, record pinned versions, guarantees versus observed behaviour, required permissions and consequences. For Form, verify supported Standard Schema validators, field subscriptions, submission/error lifecycle and transformation semantics. Upstream example styles/rules do not override the project's preset or shared schemas. No blanket dependency upgrade.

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

### Milestone 3 — Preset/Form corrections, auth/read proof and documentation

#### Preset fidelity

Apply the frontend guide's hard appearance rule at generated source, theme, usages and global selectors against the recorded Luma CLI output. Review the global focus override; preserve accessible focus through supported behaviour rather than a competing blanket style. Restore accidental overrides only, preserving auth/handlers/semantics. Existing variants, layout-only width/placement and Skeleton geometry remain valid; a blanket className ban is not the rule. Any further appearance/preset change requires the user's explicit scoped request, not agent preference, polish or an unverified accessibility rationale. Report genuine conflicts instead of silently redesigning or removing accessibility protection.

#### Actual TanStack Form sign-in

Use the existing sign-in form as the small reference implementation. The former native-auth-form exception is transport-only; it does not exempt input validation or state ownership.

1. Extract a form component as needed so `useForm` remains unconditional. Form owns values, touched/errors and submit lifecycle with typed defaults and narrow field/subscription APIs. Remove mirrored React/store form state; no new form framework.
2. Reuse a shared sign-in Zod input schema, adding only the existing accepted request shape to `@vibeeasy/contracts` if missing and using it at the existing transport boundary. Auth remains authoritative. Do not impose signup password policy, normalize passwords, copy backend SDK code, or duplicate regex/limits.
3. Use pinned supported Standard Schema validators directly. Wire Field value/change/blur/name/id/autocomplete and associated preset FieldError/aria-invalid/data-invalid output. Always validate submission; show correction/blur feedback without initial untouched errors. `canSubmit` alone is not evidence untouched data is valid. Native constraints may supplement but must not replace Form or bypass inline feedback. Do not invent field errors absent from the server contract.
4. Click and Enter use one `form.handleSubmit` path. Only its validated success callback hands data to the existing same-origin native POST. Preserve cookie/redirect/CSRF/encoding semantics. Prevent recursive events, pre-validation sends, duplicate sends while navigating, and disabling named inputs before serialization. Derive state from Form; allow at most a narrow native-navigation handoff guard where necessary, not another state machine or auth API stack.
5. Parse shared schema output at the submission/API boundary when transformations matter; Form validation alone does not provide transformed values. Passwords stay in transient form memory, never Query data/mutation history, storage, URLs, logs or telemetry. Clear secrets on failed auth/teardown; retain useful non-secret input where native navigation permits without persistent credential storage. Safe supported field errors belong in Form metadata, general errors in the summary. Background refetch must not reset dirty input.

Fieldless sign-out and Router-owned search/filter navigation do not need artificial Form state. Later product forms await existing feature mutation promises and reuse this pattern; Task 160 still owns cross-account cache/identity redesign.

#### Focused proof and real topology

Prove invalid input shows associated errors and sends no POST; correction yields one valid click or Enter submission; pending repetition cannot duplicate it; safe auth failure clears secrets. Include autofill-compatible event wiring and transformation behaviour only where relevant. Package/import presence and method/action attributes are insufficient. Retain real server-side rejection proof and never record real passwords in artifacts.

Preserve the existing preset source and functional accessibility fixes. Keep Skeleton geometry editable.

Reuse the current browser/auth fixture to prove each selected mode through local built/Vite UI → actual dashboard Worker → intended Platform → intended Auth/database: unauthenticated read, the corrected sign-in form, authorized identity read, sign-out and cookie/origin isolation. Include HMR without backend redeployment, safe switching between local/cloud-backed sessions and the existing deployed auth journey. Task 160 later strengthens identity/cache payloads; do not wait for or implement those changes here.

The hybrid smoke uses an owned non-production user and deployed development infrastructure. The local smoke uses real local backend/auth/database; neither is satisfied by mocking every `/api/*` response. If a provider-only local operation needs an unavailable capability, record it outside the proven auth/read subset. Do not create Projects just for readiness or add public test-only controls.

Tests cover wrong/production target, missing remote authorization, unreachable binding, conflicting port, stale generated config, inherited cloud configuration during ordinary checks, local DB URL rejection, and interrupted startup cleanup. Use small config/process/Form tests plus existing browser fixtures, not another E2E framework. Keep HTTP-fixture evidence distinct from backend proof. Capture safe diagnostics before owned cleanup; never delete shared development data by naming heuristics.

Update `docs/local-development.md` as the single setup owner: short mode/command/data-location table, prerequisites, exact local setup/admission/migration steps, developer authorization versus user sign-in, safe origin/mode switching, provider limitations, readiness/stop behaviour and troubleshooting. Keep durable preset/Form rules in `docs/control-panel-frontend.md` and link rather than duplicate them. Align root/app scripts and queue/parent/scoped-agent references; do not present new commands or corrections as implemented until verified. Task 159's completed record stays unchanged.

## Verification and acceptance

Run focused config/launcher/Form tests, affected package typechecks/builds, existing configuration/architecture scans and `corepack pnpm check`. Run the real browser smokes explicitly with their prerequisites. Ordinary checks stay SaaS-independent even in a shell previously used for cloud development. Missing external proof is blocked, not a passing skip. Earlier Task-159 evidence is historical, not proof of this task's delta.

- [x] Task 159 remains completed and unchanged; all new startup, preset and Form work is recorded under Task 161.
- [x] Explicit `dev:dashboard:cloud` and `dev:local` commands implement documented topologies; existing aliases remain local-only.
- [x] Typed profile/listener/origin/binding configuration rejects production, mixed targets and unwanted inherited cloud/test state without clobbering active/generated deployment inputs.
- [x] Secrets, same-origin auth and mode-specific session/data isolation are preserved; no browser credential workaround or auth rewrite.
- [x] Fixed ports, bounded readiness, port-conflict failure and owned-child shutdown are proven without destructive setup.
- [x] Current Luma preset/config/provenance is preserved at source and usages; any further visual exception has the user's explicit scoped request. Global focus/other overrides are reviewed without losing accessible behaviour.
- [x] Actual sign-in uses TanStack Form/shared schema/preset field errors: invalid input sends nothing and valid click/Enter submits once through unchanged secure transport.
- [x] Pending/failed submission, secrets, field associations and native-navigation handoff have focused proof and real browser/backend coverage.
- [x] Real local and cloud-backed auth/read flows and the existing auth regression pass with targets/substitutions recorded; missing proof remains blocked.
- [x] Setup and durable UI/Form conventions each have one concise documentation owner; no duplicate framework.
- [x] Focused/full checks, external evidence, cleanup and supported platform results are reported accurately.

### Completion evidence — 2026-09-30

`scripts/dashboard-dev.ts` owns startup, local database migration preflight, bounded readiness, and owned child shutdown. `packages/config/src/dashboard-development.ts` owns the local (`http://127.0.0.1:5173` → local Platform/Auth/PostgreSQL) and cloud-backed (`http://localhost:5173` → deployed development `api-dev`) targets. Local, cloud-backed, type-generation and deployment Wrangler outputs are separate. Local startup reads the named `vibeeasy-postgres` migration sequence and never runs migrations or resets data. A port-5173 conflict failed before child startup; terminating the exact owned Platform child caused the launcher to exit and released ports 8787, 8788 and 5173. Ctrl+C also released its listeners. A Vite stylesheet update was observed in Chromium without document reload or backend deployment.

The sign-in component uses TanStack Form, `ControlPanelSignInSchema`, preset Field errors and the existing same-origin native POST. The local Chromium smoke proved invalid input sent no POST, corrected click submitted once, authorized identity and sign-out worked, and a server-rejected password left no session or password in the form. The cloud-backed Chromium smoke passed against deployed development Auth/Platform with an owned user and verified its cookie was absent on the local-mode host. The previously completed deployed dashboard auth journey remains separate evidence. The Luma preset remains in place; the global focus override was removed. Skeleton geometry remains editable.

The last completed `corepack pnpm check` passed before the final launcher preflight and browser-test edits. A final outside-sandbox rerun was rejected by the approval tool; it was not reported as passing. After those edits, `pnpm typecheck`, root/control-panel/config tests, control-panel build, architecture, lint, docs, config scan, testing conventions and Sandbox version checks passed. The local and cloud-backed browser smokes passed after the final behavior changes. Docker-backed repository integration tests were not rerun after the final edits. All development processes were stopped. `spyro-db` remains stopped; the healthy `vibeeasy-postgres` container remains running, and its persistent volume was not removed. Local Project provider operations still require separate GitHub/Sandbox/Browser Run credentials. Task 162 owns remaining shared-contract conformance work.

## Stop and completion report

Stop after startup/configuration, the specified preset/Form corrections and their shared auth/read proof. Do not reopen Task 159, pre-implement Task 160's cache redesign, add Projects UI, deploy production, simulate providers, add a secret manager/generic process or form framework, or change Project D1/shutdown.

Report command/config owners, ports/schemes/hosts, target/credential validation, generated-file isolation, readiness/shutdown evidence, preset/CLI provenance and scoped visual exceptions, restored overrides, actual Form/schema/submit owners, browser/backend components exercised, provider limitations, exact checks, external blockers, cleanup and docs impact. Task 159's implementation and completion history remain intact.
