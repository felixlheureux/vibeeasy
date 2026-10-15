# Documentation contract

This is the **start-here index for coding agents** working in `vibeeasy/platform`.

The repository intentionally keeps the authoritative documentation set small. Active docs describe what is true now. Historical design notes explain how decisions were reached. Tasks describe work that is not finished yet.

## 90-second agent boot sequence

Before changing code:

1. Read [`../AGENTS.md`](../AGENTS.md) — engineering contract and hard architecture rules.
2. Read this file — documentation map and drift rules.
3. Read [`project-vocabulary.md`](project-vocabulary.md) — canonical **Project vs application** terminology, including `/workspace/project` and `PROJECT_DIR`.
4. If the work came from the queue, read exactly one file from [`../tasks/`](../tasks/README.md).
5. Read the relevant active domain document below.
6. **If the change adds or alters MCP/REST agent-facing tools, schemas, results, retry semantics, editing primitives, or tool discovery, read [`agent-interface.md`](agent-interface.md) before editing.**
7. **If the change alters application-service boundaries, public/internal types, provider adapters, dependency direction, IDs, result/error shaping, or module structure, read [`code-architecture.md`](code-architecture.md) before editing.**
8. **If the change adds or changes a meaningful timeout, TTL, size/count/concurrency limit, retry interval, runtime tuning knob, provider coordinate, hostname, environment variable, quota, or other operational constant, read [`configuration.md`](configuration.md) before editing.**
9. **If the change adds, moves, renames, configures, or materially changes tests, fixtures, mocks, test secrets/configuration, browser/provider acceptance, or test commands, read [`testing.md`](testing.md) before editing.**
10. **If the change creates, renames, provisions, reconciles, or deletes provider resources, DNS names, test resources, or environment-scoped infrastructure, read [`resource-naming.md`](resource-naming.md) before editing.**
11. Inspect the current implementation and tests before editing.

Do **not** start by reading migration logs or design discussions. They are context, not current truth.

## Debugging entry point

When investigating a failure, read [debugging.md](debugging.md) before editing or repeating expensive gates. It owns hypothesis-driven diagnosis, Cloudflare/Playwright observations, resource checkpoints and focused-to-full validation. [testing.md](testing.md) still owns mandatory test tiers and completion proof.

The [remaining error-visibility plan](../tasks/449-remaining-error-visibility-plan.md), local Tasks 450–469, corrections [527](../tasks/527-retirement-reconciliation-cause-preservation.md)/[528](../tasks/528-auth-session-origin-diagnostics.md), and the directed retirement origin fix are accepted by [470](../tasks/470-remaining-error-visibility-acceptance.md). Its final inventory, actual hosted boundary records, clean serving artifacts, exact cleanup and fresh full deterministic gate are recorded with explicit per-destination retention and native-frame limits. Local emission remains distinct from ingestion. Completed [448](../tasks/448-error-diagnostics-hosted-acceptance.md) and its human named-host deferral are preserved; the task queue owns execution order.

The [hosted-preview removal plan 505](../tasks/505-hosted-preview-removal-plan.md) groups implementation Tasks 506–512 and development rollout/acceptance [513](../tasks/513-preview-removal-development-acceptance.md). Hosted preview APIs, native ingress, template bridges, configuration and development resources are removed without a compatibility layer. Optional local app/Chromium/auth/source workflows and confirmed Live review remain. Auth/API/dashboard domains and Live TLS retain independent ownership; 513 records exact retirement and retained-service evidence. Its remaining acceptance state and the separate 434 host deferral are explicit in the task record. The task queue owns subsequent execution order.

## Planned backend simplification

[Plan 514](../tasks/514-backend-simplification-plan.md) owns the approved target and [the queue](../tasks/README.md) owns execution. 515/516 have removed Project archival/reopen locally, with coherent rollout owned by 489, while preserving existing Projects, data, membership and quotas; formerly archived Projects become ordinary discoverable Projects. Proper deletion is deferred, with a read-only ownership inventory in 524. Source ZIP archives and historical SQL migrations are unrelated to archival removal.

526 establishes native command ownership before runtime implementation. 519–522 replace custom PostgreSQL client machinery with explicit short connection scopes; 493/471 deliver one runtime owner and durable source; 517/518/523 simplify shared diagnostics, bounded I/O and deployment phases. 525 accepts the final backend before performance work. The [planned request-budget contract](configuration.md#planned-workspace-request-budgets) belongs to the existing runtime/source/client tasks; [529](../tasks/529-workspace-request-budget-acceptance.md) adds local request accounting after 503, before 492/489, with hosted confirmation in 504-Q. Current implementation descriptions below remain true until the owning task changes code and documentation together. Current admission is recorded in the task queue and 470's execution record; 513 remains suspended. This plan itself does not execute deployment or grant additional reset authority.

## Design-system entry point

For platform UI, theme, primitive or navigation changes, read [design-system.md](design-system.md) with [control-panel-frontend.md](control-panel-frontend.md) and [the dashboard agent contract](../apps/control-panel/AGENTS.md). The design-system document owns visual roles, Tailwind/React reuse rules and the human-approved compact rail; frontend architecture retains Form/Query/Router, transport, authentication and workspace ownership.

**The semantic theme, shared controls, offline reference, compact shell and page adoption are implemented and integrated acceptance is complete.** Tasks 353–359 under [parent 352](../tasks/352-vibeeasy-design-system-plan.md) execute only after Task 302. Task 356 implements the desktop rail and compact mobile header/Sheet; primary actions now use solid semantic pairs. The approved target supersedes those presentation constraints for that scheduled work only; it does not authorize early redesign, a different component library, copied Sentry colors, weaker accessibility/security, or changes to generated customer applications. Each implementing task reconciles the precise current description when its code changes.

## First-Project experience entry point

[First-project-experience.md](first-project-experience.md) owns the implemented **post-359** journey: verified empty default landing directly into creation, confirmed creation into the actual Project, and concise Project-specific agent setup before development starts. [Parent 360](../tasks/360-first-project-experience-plan.md) records the rendered review, scoped implementation and integrated local acceptance. PostgreSQL owns truthful first-development history; sleeping/legacy Projects retain ordinary workspace presentation. These records do not certify a cloud rollout or provider installation and do not reopen completed design-system acceptance.

## Remaining-view design entry point

[Dashboard-view-design.md](dashboard-view-design.md) owns the approved **post-368** composition targets and actual-screen review criteria for the remaining existing platform views. [Parent 369](../tasks/369-dashboard-view-quality-plan.md) records Tasks 370–382 and their completed acceptance; the current [queue](../tasks/README.md) owns remaining work. Reuse the creation-flow reference, semantic theme and component owners rather than introducing new features or another UI framework. **Task 372 removed Open full size and its redundant dedicated-view presentation, without a replacement control; that former alias is now removed by 506.** Tasks 371–381 are implemented and integrated acceptance completed in 382, including actual compiled/native visual review and retained real-local behavior. Auth headers now use the dashboard wordmark treatment. Completed 368 evidence is preserved; the historical queue prioritized [Tasks 383–386](../tasks/queue-record-before-2026-10-14-cleanup.md#immediate-p0--hosted-browser-preview-reliability-and-source-recovery-evidence-2026-10-11) by human direction for Browser Run and source-coherence evidence. Tasks 383–384 are complete and Task 385’s canonical browser-error distinction is accepted locally and published in Task 393’s matching development cutover, with hosted no-session classification proof. Task 386’s read-only evidence audit is complete: current R2 integrity and focused exact source/D1 recovery passed; historical mixed-source attribution remains unknown and supplemental native receipt deadline failures remain recorded. Tasks 389–391 are locally complete; Task 392 and [the checkpoint investigation](../tasks/400-consecutive-automatic-checkpoint-failure.md) were closed by human direction after an unchanged consecutive-checkpoint pass established intermittency. Remaining hosted checks were waived, not passed; earlier unknown receipts and cleanup limits remain recorded. [Tasks 387–388](../tasks/queue-record-before-2026-10-14-cleanup.md#immediate-p0--working-preview-access-is-human-dashboard-only-2026-10-11) are implemented and deployed; [Task 393](../tasks/393-preview-consumer-migration-and-hosted-proof.md) is complete: consumer migration, matching full development rollout, four selected hosted private-browser/iframe/HMR/readiness journeys and fresh deterministic acceptance passed with exact owned cleanup. Failed acceptance is preserved before the late Task 37 audit. The [historical source-download queue, Tasks 389–392](../tasks/queue-record-before-2026-10-14-cleanup.md#p1--download-latest-finalized-project-checkpoint-as-zip-human-dashboard) followed those immediate tasks: a human-only R2 checkpoint archive stream is validated and converted to ZIP in the browser, then downloaded via the Project dashboard; the verified, bounded browser converter and private BFF/Project Code ZIP download are implemented and locally accepted; development rollout and partial ZIP fidelity proof passed in Task 392; full hosted acceptance remains unverified under its human-directed closure. That series did not implement live-source or server-side ZIP export; the planned replacement is scoped in [471](../tasks/471-background-source-autosave-plan.md). The previously recorded next-task status is historical.

**Post-Sentry nontechnical agent experience:** [Parent Task 394 and Tasks 395–399](../tasks/queue-record-before-2026-10-14-cleanup.md#post-sentry-p1--nontechnical-agent-guidance-optional-skill-and-user-outcome-evaluation) form the completed post-Sentry guidance series preceding the test-performance work. Their scope is measured improvement to current MCP guidance and dashboard Project handoff, one optional Skill candidate and cross-host evaluation for nontechnical users. Tasks 395–397 have local baseline/guidance/copy acceptance with explicit model/host gaps; Task398 has a validated repository-only optional Skill candidate and completed development rollout. Task399 and parent394 are closed by direct human instruction, preserving unrun model differential, loaded-Skill activation and new named-host/mobile checks. Current `docs/agent-interface.md` and implemented interfaces remain authoritative; local acceptance is not deployment, model improvement, hosted adoption or a published Skill.

**Agent Project creation policy planning (2026-10-11):** [Parent Task 401 and executable Tasks 402–406](../tasks/queue-record-before-2026-10-14-cleanup.md#immediate-after-400--agent-project-creation-and-paid-entitlement-boundaries) historically preceded late API audit 37. They intentionally supersede completed 301/302's *future* dashboard-only creation policy while preserving their implementation evidence; Task 402 locally implements the shared server-owned included-beta entitlement seam; Tasks 403–404 locally implement shared catalog and authorized MCP creation, with integrated hosted acceptance in 406. Agents may create expressly requested Projects through authorized MCP and use entitled capabilities, but never purchase/upgrade. Future subscriptions/prices/downgrade semantics are explicitly undecided. Nontechnical guidance Tasks 395–399 must follow whichever agent-create contract Tasks 402–406 actually validate.

**Agent Project creation and two-method dashboard onboarding (2026-10-11):** [Tasks 401–406](../tasks/queue-record-before-2026-10-14-cleanup.md#immediate-after-400--agent-project-creation-and-paid-entitlement-boundaries) govern real entitlement-safe Project creation and existing DB capability activation. **[Tasks 407–409](../tasks/queue-record-before-2026-10-14-cleanup.md#immediate-after-400--agent-project-creation-and-paid-entitlement-boundaries)**, scheduled after 406 and before late Task37, reuse current dashboard Project creation/Guide so a user can choose **Let my AI set it up** or **Choose the setup myself**. Only the first delegates Starter/configuration to the AI; both use AI to build the app. Tasks 402–409 record actual accepted backend/UI behavior and development publication, including explicit human waivers. Selecting a method or copying a prompt is never proof that the AI is connected or a Project exists. No new backend service, wizard or billing authorization is approved by this plan.

## Authoritative active docs

| Document | Owns |
| --- | --- |
| [`../AGENTS.md`](../AGENTS.md) | Engineering rules, architecture invariants, security/testing/change discipline |
| [`project-vocabulary.md`](project-vocabulary.md) | Canonical Project vs application naming; `project_id`, ProjectsService, ProjectCoordinator, `/workspace/project`, and legitimate app/application exceptions |
| [`beta-defect-runbook.md`](beta-defect-runbook.md) | First-party Sentry beta alert settings, delivery proof and issue-to-source/private-diagnostic triage; Task 113 records configuration status |
| [`architecture.md`](architecture.md) | Runtime boundaries, transport/domain adapters, source model, Sandbox/production model, public architecture contracts |
| [`agent-interface.md`](agent-interface.md) | Agent-first public interface architecture: tool intent, derivable context, canonical schemas, progressive disclosure, retry semantics, context/tool budgets, trust/consequence/cancellation/compatibility rules, editing principles, and Agent Experience evaluation |
| [`code-architecture.md`](code-architecture.md) | Code-structure enforcement: public/internal separation, principal ownership, narrow capabilities, provider-leak firewall, typed IDs, bounded results, trust boundaries, architecture tests, and contract evolution guardrails |
| [`configuration.md`](configuration.md) | Canonical ownership/classification of EnvironmentConfig, CONFIG_CONTRACT, QuotaPolicy, RuntimeConfig, public contract bounds, security invariants, and local implementation constants; prevents duplicated hard-coded operational values and config sprawl |
| [`debugging.md`](debugging.md) | Evidence-first debugging, Cloudflare tracing, costly-run checkpoints and focused regression before full acceptance |
| [`testing.md`](testing.md) | Test tiers, placement/naming, runners/libraries, fixture isolation, mocks/network policy, secrets/configuration, cloud/provider/browser conventions, CI and flake policy |
| [`resource-naming.md`](resource-naming.md) | Provider-aware resource naming grammar, environment codes, per-Project tokens, E2E names, rename semantics, and naming/reconciliation rules |
| [`doppler-bootstrap.md`](doppler-bootstrap.md) | Exact manual Doppler project/environment/config/key matrix required before Task 43 cutover |
| [`external-dependency-research.md`](external-dependency-research.md) | Required current-upstream research workflow for changing provider/protocol/framework-dependent behavior |
| [`local-development.md`](local-development.md) | Developer setup, local commands, local Worker/database configuration |
| [`platform-infrastructure.md`](platform-infrastructure.md) | OpenTofu vs runtime API ownership, long-lived platform infrastructure |
| [`app-standard.md`](app-standard.md) | Customer/generated application shape actually supported by `templates/app` |
| [`generated-app-database-recipe.md`](generated-app-database-recipe.md) | Authoring contract for future DB-less starter database guides and their AGENTS/README discovery |
| [`control-panel-frontend.md`](control-panel-frontend.md) | Human control-panel SPA architecture: stack, state ownership, code structure, auth/API/query/error/testing conventions, approved optional dependencies, and roadmap sequencing |
| [`design-system.md`](design-system.md) | Platform visual contract, semantic theme and React/Tailwind component ownership, approved post-302 compact rail, local reference boundaries and accessibility; implementation status is explicit |
| [`first-project-experience.md`](first-project-experience.md) | Approved post-359 empty-account entry, creation/destination/agent-setup experience, truthful first-development history, private transient handoff and rendered quality criteria; not a claim of deployed behavior |
| [`dashboard-view-design.md`](dashboard-view-design.md) | Approved post-368 per-view composition, retained-state and visual-review proof, and explicit full-size retirement; implemented composition and integrated acceptance, without another theme |
| [`../tasks/README.md`](../tasks/README.md) | Current execution queue and unfinished work |
| [`task-authoring.md`](task-authoring.md) | Task readiness, behavioral criteria, no-open-question completion, verification ownership and commit/push delivery |
| [`../tasks/TEMPLATE.md`](../tasks/TEMPLATE.md) | Compact versioned executable-task form; existing in-flight/completed scope remains unchanged |
| [`../README.md`](../README.md) | Human-facing repository overview and quick start |

`templates/app` owns current published generated/customer application conventions;
`templates/basic` owns the lightweight Basic authoring source; `templates/website` owns the static-first Website authoring source (retained as immutable Website v1); `templates/game` owns the DB-less Phaser Game authoring source retained as immutable Game v1; the Platform template registry retains immutable bundled versions used by Project bootstrap. `packages/db` migrations are the executable source of truth for the database schema. Tests are evidence for implemented behavior.

If active documentation and code disagree, treat that as **documentation drift**, not permission to pick whichever version is convenient. Determine the intended contract from the current task + `AGENTS.md`, then reconcile code, tests, and docs in the same change.

## Non-authoritative material

These are useful for history only:

```text
discussions/
docs/archive/
```

They may contain superseded Go, Sandbox Bridge, migration, or intermediate architecture details. Do not implement behavior from them unless a current task or active document explicitly revives that decision.

The archived rebuild log and unified Worker decision are preserved under `docs/archive/` for historical context.

## Documentation ownership map

Use this table during every change. It does **not** mean every edit requires a docs edit; it tells you which document owns the contract if your change alters it.

| Code/config area changed | Re-check/update when behavior changes |
| --- | --- |
| `apps/platform/src/index.ts`, `apps/platform/src/http/**` | `architecture.md` when top-level host routing, API composition, request middleware, or transport/domain boundaries change; `code-architecture.md` when composition/dependency direction changes; `configuration.md` when composition introduces/changes/runtime config/quota injection; keep `index.ts` limited to Worker exports/composition/host routing |
| `apps/platform/src/projects/http.ts`, `apps/platform/src/projects/mcp.ts`, `apps/platform/src/ide/http.ts`, `apps/platform/src/ide/mcp.ts`, `apps/platform/src/mcp/**` | `architecture.md` when REST/MCP surface, scopes, result mapping, retry semantics, or adapter ownership changes; **always re-check `agent-interface.md` when agent-facing names, schemas, required inputs, outputs, descriptions, annotations, retry behavior, or tool count change**; `code-architecture.md` when tool/result-definition structure or transport/provider boundaries change; `configuration.md` when product/runtime limits are added/changed; `project-vocabulary.md` when Project/application naming changes |
| `packages/contracts/**` | `architecture.md` when public IDs, host routing, shared errors, or transport-neutral external contracts change; `agent-interface.md` when canonical agent-facing schema ownership or public machine semantics change; `code-architecture.md` when public/internal typing, branded IDs, bounded value shapes, or typed safe errors change; `configuration.md` when deciding whether a numeric bound is truly public-contract-owned rather than runtime-config-owned; `resource-naming.md` when canonical encoded IDs are used to derive provider-visible names; `project-vocabulary.md` for Project identity vocabulary |
| `packages/config/**`, root `config/**`, `apps/platform/src/env.ts` | **Always re-check `configuration.md`**; `local-development.md` when operator/developer configuration changes; `platform-infrastructure.md` when deployed bindings/ownership change; preserve Task-43 source/owner/destination restrictions |
| `apps/platform/src/ide/**`, `apps/platform/src/sandbox/**` | `architecture.md` when Project workspace behavior or the IDE/runtime boundary changes; `agent-interface.md` when editing/runtime operations exposed to agents change; `code-architecture.md` when provider-capability boundaries or safe result shaping change; **`configuration.md` when timeouts, output limits, lease/heartbeat/TTL/runtime tuning change**; `local-development.md` when host/config/setup changes; `resource-naming.md` when Sandbox/preview/provider names change; `project-vocabulary.md` if Project ownership or `/workspace/project` changes |
| `apps/platform/src/auth/**` | `architecture.md` when auth/OAuth trust boundaries change; `agent-interface.md` when authenticated context or client/session assumptions exposed to agents change; `code-architecture.md` when Principal/request-context ownership changes; `configuration.md` for rate limits/TTLs/runtime knobs versus fixed security invariants; `local-development.md` for setup/config changes |
| `apps/platform/src/deployments/**` | `architecture.md` when exact-source deployment semantics, activation, provider/build boundaries, or recovery behavior changes; `agent-interface.md` when public deployment intent/result/retry/cancellation contracts change; `code-architecture.md` when durable-operation/provider boundaries change; `configuration.md` for deployment quotas/timeouts/runtime tuning; `resource-naming.md` when User Worker/D1/provider naming changes; `project-vocabulary.md` for Project-owned deployment state versus generated application/Worker terminology |
| `apps/platform/wrangler*.jsonc`, `apps/platform/src/env.ts`, Worker scripts | `local-development.md`; `configuration.md` for typed config/env projection and ownership; `platform-infrastructure.md` when deployed bindings/ownership change; `code-architecture.md` when application services begin/stop depending directly on broad Worker environment capabilities; `resource-naming.md` when Worker/environment resource names change |
| `apps/dispatch/**` | `architecture.md`; `configuration.md` when domains/provider coordinates/config projection change; `platform-infrastructure.md` when namespace/domain/binding requirements change; `code-architecture.md` for dependency-direction enforcement; `resource-naming.md` when dispatch Worker/namespace names change |
| `packages/db/src/schema/**`, `packages/db/migrations/**` | `architecture.md` only when durable ownership or a platform invariant changes; `project-vocabulary.md` when Project persistence vocabulary changes; migrations themselves remain schema truth |
| `templates/app/**`, `templates/basic/**`, `templates/website/**`, `templates/game/**` | **Always re-check `app-standard.md`** when dependencies, directory shape, runtime bindings, scripts, or supported application conventions change |
| `apps/control-panel/**` | **Always re-check `control-panel-frontend.md`** for frontend dependency/state/API/auth/error/testing architecture; `design-system.md` for visual/component/navigation changes; `architecture.md` for trust boundaries; `configuration.md` for public frontend configuration; `testing.md` for component/browser/provider testing. |
| Existing platform view composition and deliberately retired UI actions | `dashboard-view-design.md` for approved post-368 page targets and full-size retirement; `design-system.md` for tokens/reuse; `control-panel-frontend.md` for implemented state/navigation. Preserve completed evidence, explicitly map retained/migrated/retired tests, and update current descriptions only with implemented behavior. |
| Default landing, Project creation destination, contextual agent guide, Project first-development classification | `first-project-experience.md` for zero-account/unknown/started semantics and private transient handoff; `control-panel-frontend.md` for actual current Query/Router/Form ownership; `code-architecture.md`/`architecture.md` when Project persistence or public projection changes. Keep a planned target distinct from implemented behavior. |
| `packages/ui/**`, shared native Auth presentation and compiled UI assets | `design-system.md` for semantic values, variants, props/ref/DOM composition and both real consumers; `control-panel-frontend.md` for package/theme/Form boundaries; existing Auth build guidance for generation/CSP. Do not retheme customer templates or add private/runtime state to shared UI. |
| Local-only design reference entry/config | `design-system.md` and `local-development.md` for the implemented command, loopback ownership and color-edit workflow; `testing.md` for actual discovery and production-exclusion proof. Do not advertise proposed commands as available or ship a hidden production gallery. |
| `apps/**/tests/**`, root `tests/**`, `*.test.ts`, `vitest*.config.ts`, Playwright/Testcontainers/MSW test infrastructure | **Always re-check `testing.md`** when tier, placement, naming, fixtures, network/secrets, runner/config, browser/provider behavior, or test commands change; `configuration.md` when tests introduce/duplicate configuration defaults instead of consuming canonical typed config; `local-development.md` when developer commands/setup change; `resource-naming.md` when tests create real provider resources |
| `infra/**` | `platform-infrastructure.md`; `configuration.md` for environment/provider coordinates and config projection; `resource-naming.md` when external provider names change; `local-development.md` if developer setup/validation changes |
| root/package scripts, Docker/local tooling, CI commands | `local-development.md` when the documented developer workflow changes; `configuration.md` when scripts introduce environment variables/provider coordinates/runtime knobs; `testing.md` when test commands/tier selection/CI test behavior changes; `code-architecture.md` when architecture/contract checks are added or changed; `resource-naming.md` when scripts provision/rename provider resources |
| any security/trust-boundary change | `architecture.md` + `code-architecture.md` + the relevant operational doc; re-check `configuration.md` before making the invariant configurable |
| any material agent-facing contract change | `agent-interface.md` + relevant architecture/task docs; run/extend AX evaluations when the implemented behavior changes tool choice, arguments, results, retry behavior, trust/consequence classification, or editing semantics |
| any public/internal/provider boundary change | `code-architecture.md` + `architecture.md` when implemented runtime/domain behavior changes |
| any Project/application vocabulary or source-root change | `project-vocabulary.md` + affected architecture/agent/task docs; `corepack pnpm check:architecture` must remain green |
| any meaningful timeout/TTL/limit/retry/count/size/runtime knob | **`configuration.md`** to classify canonical ownership before implementation; do not introduce duplicate hard-coded semantics or unnecessary env vars |

## Documentation impact protocol

Every agent change must classify its documentation impact before editing:

```text
Docs impact: none
```

or:

```text
Docs impact: architecture.md + agent-interface.md + code-architecture.md + configuration.md + testing.md + local-development.md
```

A docs update belongs in the **same commit/change** as the behavior that invalidates it. Do not leave "update docs later" as cleanup.

At completion, report one of:

```text
Docs impact: updated docs/configuration.md because runtime/config ownership changed.
```

or:

```text
Docs impact: none — internal refactor only; no public contract, architecture, setup, infrastructure ownership, agent-interface invariant, code-architecture invariant, configuration invariant, testing invariant, resource-naming invariant, project-vocabulary invariant, or starter convention changed.
```

If you cannot explain why docs are unaffected, re-check the ownership table.

## Keep docs durable, not verbose

Prefer documenting:

```text
why a boundary exists
who owns state
public/runtime invariants
security boundaries
supported workflows
required configuration
failure/recovery semantics
agent-interface design rules that prevent drift
code-structure rules that make important invariants mechanically enforceable
configuration/policy ownership that prevents semantic magic-number duplication and config sprawl
testing tiers and boundaries that prevent false confidence or accidental real-provider access
resource naming rules that preserve stable identity and provider-safe operations
Project/application vocabulary rules that prevent domain drift
```

Avoid copying volatile implementation details that code already expresses better, such as every function name, every table column, or phase-by-phase progress.

Temporal information belongs in the task queue or CI results, not in architecture docs.

## Automated checks

`corepack pnpm docs:check` validates the active documentation set, local Markdown links and versioned numbered task contracts: metadata, IDs/dependencies, required sections, template placeholders, AC identifiers and completion/open-question consistency. Existing unversioned tasks are not retroactively reformatted. `corepack pnpm check` includes this check. See [task-authoring.md](task-authoring.md#mechanical-checks-and-adoption) for scope and limitations.

`corepack pnpm check:architecture` additionally enforces high-risk Project/application vocabulary invariants in active code, including the canonical `/workspace/project` source root.

Automation can catch broken references and selected architecture/vocabulary drift. It cannot decide whether every numeric literal is a runtime knob, public bound, security invariant, or harmless local implementation detail; agents must apply `configuration.md` before introducing or duplicating meaningful operational values.
