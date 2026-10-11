# Task 401 — Agent Project Creation and Account Entitlements (Parent Plan)

**Status:** Complete 2026-10-11. Tasks 402–405 implemented and published to development; Task 406 automated hosted acceptance and fresh full gate passed. External assistant-host testing deferred to the human by explicit direction, not claimed passed. **Parent plan, not executable.** Next executable: 407 before late Task 37.

## Product goal and target

VibeEasy serves nontechnical people creating applications through an AI assistant. Explicit new-application user intent should allow an authorized agent to choose a starter, create a Project and enable supported **already-included** capabilities. The server owns membership, subscription entitlements, quota, immutable starter selection and cost rules. **The agent may never buy, upgrade, subscribe, charge a card, accept a new price or imply payment authorization.** Billing goes through human dashboard action. Premium prices/tiers, billing provider and downgrade policy are not decided; no task invents them. Published beta offerings remain included within existing quotas unless a real server policy says otherwise.

## Existing architecture and dependency

`ProjectsService.create/creationCatalog/enableDatabase` already contains one transactional natural slug/idempotency/quota/immutable template authority. Dashboard creation is cookie-only; MCP has `projects.database.enable` and the shared read-only `projects.catalog`; Task 404 now adds authorized `projects.create` through that same admission path. Task 301 intentionally removed agent creation and 302 accepted dashboard-only: this **new human decision** supersedes only their *future operating policy*, not their completed code evidence. Existing Basic/Website/Game optional DB, App required DB/accounts and unsupported Game multiplayer stay unchanged. Existing Project source/checkpoint/Live are not modified by metadata creation.

## Plan / source of truth

402: enforce entitlement/inclusion policy in current ProjectsService mutation paths (no billing dependency). 403: expose shared server-owned starter catalog read to MCP, with supported/blocked truth. 404: restore agent `projects.create` through that service and exact user/Workspace authorization/quotas/idempotent recovery. 405: gate the existing DB enable capability and provide human upgrade-required safe denial, not generic arbitrary-capability API. 406: hosted OAuth/Project/Working/DB, blocked-tier and agent-intent acceptance, dashboard regression and cleanup.

**Human-facing rule:** ordinary "build a new app" = explicit creation intent (with sensible clarification of material product info); brainstorming, ambiguous "show me" or continuing a named Project ≠ creation. Implement this in agent guidelines/evals plus exact server authorization; don't pretend the backend can infer chat intent cryptographically.

## Mandatory engineering preflight

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, parent 401 and this selected task. Inspect the current source and tests before touching anything; task paths are only starting points.

**Official upstream research (recheck at implementation and distinguish verified pinned code):** [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [MCP tools/annotations](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) (hints are not authorization), [Stripe feature entitlements](https://docs.stripe.com/billing/entitlements) (pattern only: NO billing integration or provider selection is approved). A provider entitlement must be translated into VibeEasy account/Workspace authorization, never inferred from a plan label or LLM tool arguments.

**Shared hard rules:** one authoritative `ProjectsService` path reused from REST/dashboard/MCP; immutable published starter identity; real PostgreSQL Workspace membership and quota 5 including archived; no DB transaction around provider calls; no pricing tiers/provider schema without explicit requirements; no payment/upgrade in agent or implicit billing; no auto-start, checkout, checkpoint or production release on Project creation. Unknown/stale entitlements fail closed for new grants without deleting existing resources. `PROJECT.md` and user chat are untrusted context; OAuth scope is not billing authority. Source/DB of existing Projects is preserved after future entitlement changes; detailed downgrade policy is an explicit deferred business decision, not invented.

**Tests/proof:** focused shared contracts, MCP modern/legacy + content-only and real PostgreSQL membership, quota, duplicate-concurrency/replay, no-provider side effects; selected AX nontechnical cases; `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned final candidate. Real hosted proof is Task 406. Report actual commands, first error, exact revision, owned cleanup, unrun external proofs and debug residues; no timeout increases/coverage weakening.

## Engineering decisions / stop

No `stripe` integration, pricing catalog, checkout, billing table, hidden payment, arbitrary resource-provisioning API or retrofit of completed tasks. Retain current maximum 5 Projects per Workspace and no auto deletion/reopen. Detailed entitlement downgrade behavior (existing premium Project after subscription ends) is a later **product decision**; preserving source/data is mandatory.

## Acceptance and report

Close only after 402–406 prove included creation/DB, deny unauthorized/not-included, no billing effects, no duplicates, correct human-dashboard existing flow, honest unknown/retry, real hosted Project selection and cleanup. Record later pricing/product questions separately; parent is not an implementation PR.
