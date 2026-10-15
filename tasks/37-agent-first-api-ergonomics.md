# Task 37 — Agent-First Public API Ergonomics — Parent Audit

**Priority:** P0 — late complete-surface audit

> **Parent audit — do not assign this file as one implementation task.**
>
> The final beta surface spans Projects, Workspace, native image verification, Code, Production, errors, retries, trust boundaries, cancellation, and context cost. This audit deliberately spans them to find contract drift, but every independently actionable finding becomes a small executable task using `tasks/TEMPLATE.md`. Do not fix the whole API in one audit PR.


## Assignment and completion contract

Parent plan / audit index; not an executable implementation task.

Human-deferred. No automatic resumption; preserve prerequisites and the bounded finding-to-child workflow.

Executable children use [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md): stable ACs, explicit scope/owners/failure proof, required gates, and the exact task-filename commit subject followed by push and remote verification. This index does not create a second implementation or acceptance authority.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups. Parent closure requires all owned child outcomes and integrated gates, with exact limitations preserved. A planning-only update commits/pushes its own descriptive change; it never checks implementation criteria as passed.

Maintain a concise continuation record: completed children/criteria, exact blocker/question and resolution owner, evidence/candidate, owned resources, remaining work and safe next action. Preserve failed/unrun results and all previously scoped human deferrals.

## Goal

Audit the complete implemented closed-beta MCP/REST machine surface against the **actual runtime paths and failure semantics**, identify remaining agent friction or boundary violations, and close release-blocking findings through small evidence-backed tasks before Task 35 final acceptance.

## Required prerequisites

Run only after the implementation children of parent plans 24–34 and 36 are complete, under their recorded supersessions: native verification 428/434, source/runtime 471/493 accepted through 490/504, retained production behavior and final diagnostics. Retired Browser Run, hosted preview, snapshot and generic maintenance plans are not prerequisites to restore.

The post-dogfood application surface must also be complete before this late audit:

```text
Task 279 optional application database parent closed through Tasks 280–285
Task 278 App authentication parent closed through Tasks 303–310
Task 311 database capability recipe standard complete
Task 286 starter-family expansion parent closed through Tasks 287–294
Task 296 dashboard-only Project creation parent closed through Tasks 297–302
projects.create absent from MCP/general bearer creation surface
projects.database.enable present in the normalized REST/MCP surface
App-owned authentication cleanup 346–350 complete; retired account bootstrap absent
First-Project experience 360 complete through integrated acceptance 368
Basic / Website / Game template selectors present alongside App
```

Task 295 multiplayer remains deferred/non-blocking unless explicitly promoted before this audit starts. App authentication is a required beta surface and must already be complete.

Task 114 filesystem/editing production-readiness audit must also be complete, including all release-blocking child findings discovered by that audit. Task 37 consumes the resulting filesystem/path/write semantics; it must not waive an unresolved source-corruption/workspace-confinement risk merely because the public edit contract looks correct.

Reuse rather than rebuild:

```text
Task 40 normalized contract/architecture enforcement
Task 53 deterministic AX harness
Task 114 filesystem/editing production-readiness decisions/evidence
canonical @vibeeasy/contracts schemas + manifest
Tasks 49–52 error/telemetry/diagnostic foundation
Tasks 64–66 modern MCP operating-contract regressions
Tasks 78–83 bounds/quotas
Tasks 91–97 final deployment semantics
```

Real hosted-client interoperability remains Task 35's deployed acceptance concern. This audit must not invent local OpenAI/Claude/Gemini execution or resurrect Task 54.

## Core audit principle

**Do not trust declarations alone.**

For every public tool/resource sampled or flagged, trace the real path:

```text
public Zod schema / manifest metadata
→ MCP/REST adapter
→ application service authorization + semantics
→ DB/coordinator/runtime/provider port
→ concrete provider/durable state
→ canonical result/error mapping
```

A manifest that says `retry=safe` is not evidence the operation is actually safe. A schema that omits provider IDs is not enough if an error/result mapper leaks them at runtime. A `bounded=true` annotation is not enough if the provider/runtime first collects unbounded data and truncates afterward.

## Locked audit invariants

```text
- authenticated identity/scopes/default personal workspace are server-derived;
- app_id remains explicit when project selection is genuinely ambiguous;
- no hidden current_app_id in auth/session/MCP/provider state;
- provider/source/runtime identities stay server-side unless an explicitly operator-only surface exists;
- public resources remain distinct from internal authorized/provider state;
- ordinary mutations do not require model-generated opaque idempotency keys;
- large results are bounded at or before the expensive owning layer with explicit range/cursor/truncation semantics;
- untrusted source/browser/log/runtime/diagnostic content remains result data, never instruction/auth/control metadata;
- every tool declares consequence/retry semantics that match real side-effect/failure behavior;
- unknown external outcomes remain inspect/reconcile-first;
- cancel requested never means rollback/non-execution;
- canonical errors provide stable machine recovery guidance;
- no fake caller-controlled `confirm`/`approved` boolean represents human authorization;
- REST and MCP share application-service semantics;
- modern MCP uses the final 2026-07-28 discovery/instructions/tool contract, not legacy session assumptions;
- complete discovery/tool context is intentionally bounded;
- production deploy is app-level intent and final production routing follows immutable WfP candidate + DB active pointer semantics;
- workspace source mutation inherits the explicit Task-114 confinement/symlink/write/unknown-outcome contract.
```

# Audit procedure

## 1. Freeze the final public contract inventory

Use the normalized manifest + canonical runtime schemas to inventory:

```text
apps.*
workspace.*
browser.*
code.*
production/deployments.*
any public operator surface that actually exists
```

For every input/output field classify:

```text
USER_INTENT
RESOURCE_SELECTOR
PAGINATION_OR_BOUND
AUTH_DERIVED
PLATFORM_DERIVED
PROVIDER_INTERNAL
RETRY_MECHANISM
UNTRUSTED_RESULT_DATA
```

Flag ordinary public `AUTH_DERIVED`, `PLATFORM_DERIVED`, `PROVIDER_INTERNAL`, or caller-owned `RETRY_MECHANISM` fields unless a concrete current product need justifies them.

Measure tool count, required input count, discovery bytes/tokens, description/schema sizes, and default result budgets using Task 53/66 existing measurement path.

## 2. Trace actual authoritative paths

For every mutation and representative read, record the concrete current functions/modules for:

```text
adapter → service → durable/coordination guard → provider/runtime → result/error
```

Check:

```text
- authorization occurs in the application service/domain, not only adapter/UI;
- transports do not call provider SDKs directly;
- provider objects/IDs are normalized before public mapping;
- DB transactions do not span remote provider calls;
- concurrency invariants use DB constraint/claim/lease/coordinator, not check-then-act;
- provider unknown outcomes have inspect/reconcile state rather than catch-and-retry;
- no new broad Env/config/provider dependency bypasses Task-40 architecture rules.
```

If the implementation path differs from the task/docs but is better/current, update authoritative docs/contracts rather than rewriting correct code to stale prose.

## 3. Audit retry/idempotency/cancellation from failure evidence

For each mutation classify the actual model:

```text
safe/naturally idempotent
durable-intent/convergent
inspect-first/unknown outcome
terminal user correction
```

Then compare public metadata + `next_action` against tests/implementation that prove:

```text
concurrent duplicate delivery
response loss after side effect
provider timeout/unknown result
restart/cold recovery
```

Mandatory focus:

```text
apps.create
workspace.write/edit/exec/checkpoint
browser open/interact
production.deploy
production.cancel
maintenance/operator mutations if public
```

Any `retry=safe` mutation without a convincing underlying proof is a finding.

## 4. Audit bounds at the expensive layer

For every potentially large result/input:

```text
apps list/search/history
workspace read/list/exec/logs
browser inspect/events/screenshot
code outline/references/diagnostics
deployment history
```

Verify bounds are enforced before/during expensive collection where practical, not by MCP string truncation after unbounded provider work.

Check byte vs character limits where relevant, cursor stability/tie-breakers, and malformed/tampered cursor behavior.

## 5. Audit trust/control-channel separation

Use deterministic fixtures with malicious-looking imperative strings in:

```text
source/comments
DOM/accessibility text
console/network errors
command output/logs
diagnostics
provider/customer error text
```

Verify returned data cannot alter:

```text
server instructions/tool descriptions
scopes/authorization
resource selector
native execution/image bounds and local browser trust boundaries
provider credentials/ownership
consequence/retry metadata
control-panel recovery action beyond closed NextAction enum mapping
```

Also inspect telemetry to ensure untrusted/customer payloads are not promoted into trusted tags/instructions.

## 6. Audit domain-specific production semantics

### Projects

Verify dashboard-only creation plus agent discovery/selection/lifecycle require no workspace/provider/idempotency plumbing; lost-response creation cannot duplicate a Project. Do not restore MCP projects.create.

### Workspace/source

Consume Task 114's evidence-backed filesystem decisions and verify the implementation actually enforces them beneath the public tools:

```text
exact edit semantics
explicit workspace confinement/symlink policy
write atomicity/interruption behavior
provider not-found vs real read failure
unknown write outcome behavior
byte/transfer bounds
metadata/text policy
autosave remote durability, exact checkpoint pinning and separate release state
unknown command outcome behavior
```

Do not treat the exact-edit pure algorithm as proof that the underlying filesystem mutation is release-safe.

### Browser

Verify optional image-owned Playwright/Chromium through workspace.exec, resumable execution identity, bounded read_image output, Project isolation and untrusted page/output handling. No persistent public browser tool family, Browser Run provider or hosted preview is restored.

### Code

Verify project-load readiness/freshness barriers and diagnostics do not falsely claim a known-old document version as current.

### Production

Verify actual implemented chain:

```text
exact pinned saved-source revision/manifest identity
→ durable deployment intent
→ deterministic Workflow
→ exact-source build/migrations
→ immutable deployment-specific WfP candidate
→ direct candidate health
→ canonical desired/active deployment publication and exact routing projection
```

Flag any public/provider code still assuming one mutable WfP script or provider-side active version.

### Maintenance

Verify destructive paths require fresh positive ownership proof + durable claim/revalidation; ambiguity/quarantine is non-destructive.

## 7. Run deterministic AX scenarios

Use Task 53 against representative final flows:

```text
find existing project
create after lost response
focused edit + stale conflict recovery + checkpoint
browser inspect/fix flow with malicious-looking content
semantic TypeScript workflow after edit
unknown exec outcome
production deploy + failed deploy preservation
```

Measure:

```text
invalid tool calls
unnecessary IDs/keys
retry mistakes
whole-file rewrites when focused edit fits
duplicate resource attempts
wrong project/tool selection
context/tool-call cost
internal/provider vocabulary leakage
failure-recovery correctness
```

No live model access is required.

## 8. Compare REST/MCP parity and public vocabulary

For operations intentionally available on both transports, assert one service semantic path and compatible canonical error/result vocabulary. Do not require both transports to expose every capability if product design intentionally differs.

Flag duplicate tool concepts or vocabulary proven confusing by deterministic AX/contract analysis; do not consolidate tools speculatively.

# Finding rule — mandatory

For every actionable finding:

```text
1. record concrete evidence (schema + actual path/test/runtime behavior);
2. identify owning domain/boundary;
3. classify release severity;
4. decide whether independently mergeable;
5. create a new numbered executable task using tasks/TEMPLATE.md when actionable;
6. task must include the exact failure/proof evidence found by this audit;
7. do not implement broad fixes inside this parent audit;
8. rerun the affected focused audit after the child task lands.
```

Examples only when evidence exists:

```text
remove one derivable input
fix one provider-ID leakage
correct one retry/effect mismatch family
move one result bound below transport
repair one lost-response convergence bug
fix one trust-channel leak
remove one obsolete mutable-WfP activation assumption
```

Do not pre-create speculative remediation tasks.

# Audit evidence artifact

Produce a concise checked report containing:

```text
final public contract inventory + context metrics
authoritative implementation path spot-check/result
retry/idempotency/cancellation evidence matrix
bounds-at-source result
trust-content regression result
domain-specific semantic result
Task-114 filesystem/source-mutation result
REST/MCP parity result
deterministic AX result
release-blocking findings + child task IDs
non-blocking/post-beta findings
remaining blockers / none
```

Avoid dumping entire schemas/source into the report.

# Parent completion condition

Task 37 is complete only when:

```text
- Task 114 is complete and all of its release-blocking findings are resolved;
- audit ran against the actually implemented final beta surface;
- declarations were checked against real service/provider/durable-state paths;
- every material finding is proven false/not-applicable or becomes a small executable task;
- all release-blocking child findings are resolved and focused audit rerun;
- normalized contract, architecture checks, bounds, trust regressions, and deterministic AX are green;
- no unresolved critical provider-ID/retry/trust/cancellation/context/deployment/filesystem issue remains.
```

## Prohibited audit shortcuts

```text
- review manifest only and assume runtime matches;
- count test names without inspecting whether they prove failure semantics;
- use prose description as evidence of retry safety;
- accept transport truncation as proof provider work is bounded;
- run only happy-path AX scenarios;
- treat Task 39's pure edit tests as proof of provider filesystem safety;
- turn audit into a one-PR refactor;
- add live-model/local-LLM infrastructure;
- waive a critical finding because Task 35 might catch it later.
```

## Non-goals

```text
- No new agent/model/chat product.
- No unavailable local live-model evaluation.
- No public API versioning framework.
- No generic compatibility framework.
- No one-PR rewrite of the complete API.
```
