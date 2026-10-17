# Documentation contract

**Development cancelled 2026-10-17.** The [shutdown status](decommission.md) supersedes deployment and active-work descriptions below. Other domain documents remain historical implementation references.

Start here after [AGENTS.md](../AGENTS.md). This index routes readers to authoritative owners; it does not repeat their architecture, task status or implementation history.

## 90-second agent boot sequence

1. Read [AGENTS.md](../AGENTS.md) and [Project vocabulary](project-vocabulary.md).
2. For queued work, use the validated [queue manifest](../tasks/queue.json) and its generated [table](../tasks/README.md) to select one eligible executable task, then read that task and its required predecessor evidence completely. Preserve human holds and already-admitted work.
3. Read the relevant domain owners in the table below and any applicable directory `AGENTS.md`.
4. Inspect current code/tests. Identify the authoritative path and documentation impact before editing.

Do not start from migration logs or historical discussions. For failures, read [debugging.md](debugging.md) before repeating expensive gates.

## Authoritative active docs

Each row owns a different kind of information. Read and update the owner whenever the change affects that contract; unrelated edits do not require rewriting every document.

| Owner | Read/update for |
| --- | --- |
| [AGENTS.md](../AGENTS.md) | Repository-wide engineering, trust, verification and change rules |
| [decommission.md](decommission.md) | Cancelled development, Cloudflare teardown evidence, and remaining billing/domain/provider actions |
| This index | Documentation ownership, reading routes and drift handling |
| [project-vocabulary.md](project-vocabulary.md) | Project/application/Workspace identity, naming and canonical source root |
| [architecture.md](architecture.md) | Current runtime topology, state ownership, supported stack, auth/source/release/serving boundaries and recovery |
| [code-architecture.md](code-architecture.md) | Module/dependency direction, application services, public/internal types, Principal, narrow capabilities, IDs, errors and architecture enforcement |
| [agent-interface.md](agent-interface.md) | MCP/REST tool names, discovery, schemas, descriptions/results, retry/consequence/trust semantics, editing and AX evaluation |
| [configuration.md](configuration.md) | Every meaningful timeout, TTL, retry interval, size/count/concurrency limit, quota, hostname, environment variable and operational constant |
| [debugging.md](debugging.md) | Failure evidence, hypotheses, costly-run checkpoints, focused diagnosis and debug cleanup |
| [testing.md](testing.md) | Test placement/discovery, validation cadence and metadata closeout, runners, fixtures, mocks, bounds, secrets/network policy, provider/browser/host proof, CI and flake policy |
| [external-dependency-research.md](external-dependency-research.md) | Built-in/existing-dependency reuse decisions, concrete custom-code exceptions, material provider/protocol/library assumptions, exact pins and official evidence |
| [resource-naming.md](resource-naming.md) | Naming/provisioning/reconciliation/deletion of provider, DNS, environment and test resources |
| [platform-infrastructure.md](platform-infrastructure.md) | Long-lived infrastructure, OpenTofu/runtime ownership and deployed bindings |
| [local-development.md](local-development.md) | Setup, commands, database/Worker profiles, ports, local config, readiness, builds and deployment procedures |
| [Runner dashboard](../runner-dashboard/README.md) | Private VM web controls, Tailscale access, operator instructions, run lifecycle and dashboard validation |
| [vibeeasy-task-runner.md](vibeeasy-task-runner.md) | Local task/session ownership, command execution, recovery, validation/delivery boundaries and runner setup |
| [doppler-bootstrap.md](doppler-bootstrap.md) | Manual Doppler configuration and bootstrap prerequisites |
| [beta-defect-runbook.md](beta-defect-runbook.md) | Sentry alerts, delivery proof and private issue-to-source triage |
| [app-standard.md](app-standard.md) | Generated application/starter dependencies, directory shape, runtime bindings, scripts and supported conventions |
| [generated-app-database-recipe.md](generated-app-database-recipe.md) | DB-less starter database guide authoring and discovery |
| [control-panel-frontend.md](control-panel-frontend.md) | Dashboard stack, Form/Query/Router/state ownership, auth/API, errors and frontend testing |
| [design-system.md](design-system.md) | Platform visual roles, shared UI/theme/controls, navigation, local reference and accessibility |
| [first-project-experience.md](first-project-experience.md) | Empty-account entry, creation destination, agent handoff and truthful first-development classification |
| [dashboard-view-design.md](dashboard-view-design.md) | Existing view composition, states and actual-screen review criteria |
| [task-authoring.md](task-authoring.md) | Task size/readiness, acceptance, no-open-question completion, verification ownership and Git delivery |
| [tasks/TEMPLATE.md](../tasks/TEMPLATE.md) | Executable task form; task-specific decisions, failures and evidence |
| [tasks/queue.json](../tasks/queue.json) | Sole execution order and human holds; generates [tasks/README.md](../tasks/README.md) |
| [README.md](../README.md) | Human-facing repository overview and quick start |

The dashboard has an additional [directory contract](../apps/control-panel/AGENTS.md). Shared Auth/dashboard UI changes involve both frontend and design owners; generated customer templates keep their own visual/product conventions.

## Documentation ownership map

Use the owner table above by **changed behavior**, not just filename:

- HTTP/MCP adapters and shared contracts: agent interface; code architecture for composition/type boundaries; runtime architecture for changed ownership. Recheck AX proof for material machine-interface changes.
- Workspace/source/deployment implementations: runtime architecture; agent interface for public behavior; code architecture for internal boundaries. Configuration owns timing, bounds and policy classification.
- Auth/session and security changes: runtime and code architecture plus the relevant operational owner. Security invariants do not become configurable merely because configuration exists.
- Config/Worker/infra/provider changes: configuration, infrastructure, local development and resource naming as applicable. Check source/owner/destination restrictions before introducing a setting.
- Dashboard or shared UI: frontend, design system and the affected journey/view document. Include auth/private-state and actual-rendered proof when relevant.
- Templates: application standard and their own instructions; the Platform registry contains the immutable published artifacts. Authoring source is not automatically deployed content.
- Tests, package scripts, Docker and CI: testing and local development; configuration/resource naming when they introduce settings or provider resources.

Database migrations and schema source are the executable schema truth. Document changed ownership/invariants, not a second handwritten schema. Tests establish observed behavior, not authority to override the intended contract.

## Current architecture, plans and evidence

Current domain docs describe implemented behavior. The [backend redesign plan](../tasks/514-backend-simplification-plan.md) owns approved future changes and links their individual owners; it is not evidence that those changes are deployed. Follow [the queue](../tasks/README.md) for admission and holds. Do not copy its combined execution sequence into READMEs or parent plans.

Parent plans retain shared target decisions and child/acceptance ownership. Individual executable tasks retain their scope, dependencies, detailed failure cases and evidence. Task records own completion, failed/waived checks, candidate IDs and cleanup; domain docs may link those records without copying their chronology.

`discussions/` and `docs/archive/` are non-authoritative research/history. A current task must explicitly adopt a proposed decision before it changes the implemented contract. A dated assessment is evidence for a decision, not an additional runtime policy.

## Documentation impact protocol

Before editing, identify affected owners or record `Docs impact: none` with a reason. Resolve contradictions using [instruction precedence](../AGENTS.md#authority-and-scope), current task authority and implementation evidence; do not choose whichever text is convenient.

Update the authoritative owner in the same change that invalidates it. Repair referring links and remove obsolete guidance. At completion report which contracts changed, or why no public behavior, architecture, setup, security, configuration, test, resource-naming or starter convention changed.

## Keep docs durable, not verbose

- Give each rule one owner. Other documents link to it and state only their local consequence.
- Keep `AGENTS.md` focused on global engineering rules; keep current mechanisms in domain docs and task-specific changes/failure cases in tasks.
- Keep shared task procedure in task-authoring; the template prompts for concrete task answers. Never replace a detailed failure scenario or acceptance obligation with a vague link.
- Do not copy queue sequences, next-task status, test totals or phase-by-phase progress into onboarding or architecture prose.
- Do not bulk rewrite completed or in-flight task evidence to match a new template. Preserve explicit supersessions, limitations and human waivers without presenting them as current mechanisms or passes.
- Prefer ownership, invariants, supported workflows and recovery semantics over a second copy of functions, columns or configuration values.

## Automated checks

`corepack pnpm docs:check` validates required documents, local links and versioned task contracts. [Task-authoring](task-authoring.md#mechanical-checks-and-adoption) defines its limits. `corepack pnpm check:architecture` enforces selected code dependency/vocabulary rules.

These checks do not prove that prose is consistent, that a plan shipped, or that a required test passed. Review those claims against the actual owner and evidence.

