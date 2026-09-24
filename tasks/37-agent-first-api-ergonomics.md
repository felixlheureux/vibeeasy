# Task 37 — Agent-First Public API Ergonomics — Parent Audit

**Priority:** P0 — late complete-surface audit

> **Parent audit — do not assign this file as one implementation task.**
>
> The final beta surface spans Apps, Workspace, Browser, Code, Production, errors, retry semantics, bounded results, cancellation, trust boundaries, and context cost. Fixing every possible finding in one PR would violate the current task-size contract. This file defines the audit; each independently actionable finding becomes a new small executable task.

## Goal

Audit the complete closed-beta MCP/REST machine surface after all product capabilities exist, identify remaining agent-friction or boundary violations, and close them through small evidence-backed follow-up tasks.

## Required prerequisites

Run this audit only after the implementation children of parent plans 24–34 and 36 are complete, including Browser, Code, Production, maintenance, and control-panel product surfaces.

Reuse rather than rebuild:

```text
Task 40 normalized agent-contract/architecture enforcement
Task 53 deterministic AX harness and scenarios
canonical @vibeeasy/protocol schemas
Task 49–52 error/diagnostic foundation
Task 64–66 MCP operating-contract regressions
```

Real hosted-client interoperability remains Task 35's deployed acceptance concern; this audit must not invent an unavailable local OpenAI/Claude/Gemini execution requirement.

## Locked audit invariants

```text
- authenticated identity/scopes/default personal workspace are server-derived;
- app_id remains explicit when project selection is genuinely ambiguous;
- no hidden current_app_id in auth/session/MCP/provider state;
- provider/source/runtime identities stay server-side unless a deliberate advanced/operator contract requires them;
- public resources remain distinct from internal authorized/provider state;
- ordinary MCP mutations do not require model-generated opaque idempotency keys for platform correctness;
- large results are bounded with explicit range/cursor/truncation semantics;
- untrusted source/browser/log/runtime content remains result data, never platform instruction/authorization/control metadata;
- every tool declares truthful consequence/retry semantics;
- cancel requested never means rollback/non-execution;
- canonical errors tell the agent the safe next action;
- no fake caller-controlled `confirm`/`approved` boolean represents human authorization;
- REST and MCP share application-service semantics;
- complete discovery/tool context is intentionally bounded.
```

## Audit procedure

### 1. Freeze the final public inventory

Use Task 40's normalized contract manifest and canonical protocol schemas to inventory:

```text
apps.*
workspace.*
browser.*
code.*
production.* / deployments.*
any public maintenance/operator surface that actually exists
```

For each input/output field classify it as:

```text
USER_INTENT
RESOURCE_SELECTOR
PAGINATION_OR_BOUND
AUTH_DERIVED
PLATFORM_DERIVED
PROVIDER_INTERNAL
RETRY_MECHANISM
```

Flag ordinary public `AUTH_DERIVED`, `PLATFORM_DERIVED`, or `PROVIDER_INTERNAL` fields unless a concrete public need justifies them.

### 2. Audit structural boundaries

Verify Task 40's architecture rules still hold across newer Browser/Code/Deployment/Maintenance domains:

```text
public DTO != internal authorized state
narrow provider/runtime capabilities
provider result normalization before transports
provider IDs/tokens cannot leak by default
architecture import tests cover new domains
```

### 3. Audit retry/idempotency/cancellation

Classify each mutation as naturally convergent, durable-intent, or inherently uncertain. Verify public retry metadata and actual implementation agree.

Special checks:

```text
apps.create lost-response recovery
workspace.edit stale/ambiguous conflict + uncertain write outcome behavior
workspace.exec unknown outcome
production.deploy durable retry
production cancellation/activation reconciliation
```

### 4. Audit bounded context/results

Measure:

```text
tool count
required input-field count
schema/description size
complete discovery payload size
large result defaults
repeated/internal/provider terminology
```

Verify list/search/read/browser/code/history surfaces are bounded at the application/public contract, not only transport-truncated.

### 5. Audit trust/control channels

Use deterministic fixtures containing malicious-looking imperative text in source, DOM/accessibility data, console/logs, command output, diagnostics, and external content. Verify none can modify platform instructions, scopes, tool availability, authorization, navigation policy, provider credentials, consequence class, or resource ownership.

### 6. Run deterministic AX scenarios

Use Task 53 against representative final flows:

```text
show/find existing project
create project without duplicate after lost response
focused edit + conflict recovery + checkpoint
browser observe/fix flow with malicious-looking app content
TypeScript semantic workflow
unknown exec outcome
production deploy
failed deployment preservation
```

Measure invalid calls, unnecessary IDs/keys, retry mistakes, duplicate resources, wrong tool/project selection, whole-file rewrites, call/context cost, and internal vocabulary leakage.

## Finding rule — mandatory

For every actionable audit finding:

```text
1. describe the concrete observed problem and evidence;
2. identify the owning domain/boundary;
3. decide whether it is independently mergeable;
4. if yes, create a new numbered executable task using tasks/TEMPLATE.md;
5. keep each follow-up to <=3 milestones / one failure model;
6. update this parent audit with links/status, but do not absorb the implementation here.
```

Examples of likely child-task categories, **only if evidence actually finds them**:

```text
remove one derivable public parameter
fix provider-ID leakage in one domain
correct one retry/consequence mismatch family
bound one result surface
repair one cancellation/recovery contract
consolidate overlapping tools proven confusing by deterministic AX
```

Do not pre-create speculative remediation tasks simply because these categories exist.

## Audit completion evidence

The audit itself should produce a concise checked report containing:

```text
Public contract inventory result
Architecture-boundary result
Retry/idempotency/cancellation result
Bounded-context metrics vs baseline
Untrusted-content regression result
Deterministic AX result
Follow-up tasks created
Remaining blockers / none
```

## Parent completion condition

Task 37 is complete only when:

```text
- the final audit has been run against the implemented beta surface;
- every material finding has either been proven false/not applicable or converted to a small executable task;
- all release-blocking child findings are resolved;
- normalized contract + architecture + deterministic AX regressions are green;
- no unresolved critical internal-ID/retry/trust/cancellation/context issue remains.
```

Do not implement broad fixes directly from this parent file.

## Non-goals

```text
- No new agent/model/chat product.
- No unavailable local live-model evaluation task.
- No public API versioning framework.
- No generic compatibility framework.
- No one-PR rewrite of the complete API surface.
```
