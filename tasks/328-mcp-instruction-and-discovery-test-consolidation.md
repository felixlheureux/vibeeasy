# Task 328 — Consolidate MCP Instruction and Discovery Test Execution

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [327](327-static-checker-positive-fixture-isolation.md), [324](324-test-performance-baseline-and-proof-inventory.md), [326](326-single-execution-ax-baseline-results.md)
**Open questions:** none

## Goal

At `e636888`, the AX and MCP-instructions integration tests both validate the same static instruction constant, with overlapping but unequal term lists. The integration file establishes two modern SDK connections for discovery and footprint measurement. One content proof and one modern journey can carry that evidence; legacy initialization is a distinct protocol boundary and remains separately tested.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop condition / non-goals

Stop at duplicated proof execution removed. No instruction rewrite, protocol upgrade, weaker budget, cached fake discovery, broad integration-to-unit migration or user-credential flow changes.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md), [326](326-single-execution-ax-baseline-results.md) to avoid concurrent edits to `tests/ax.test.ts`.
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and exact starting map

Read parent 323, the current MCP/testing rules, and:

```text
tests/ax.test.ts
  advertises concise MCP server instructions within AX context budget
  operating-contract and deliberate-drift tests

apps/platform/tests/integration/mcp-instructions.integration.test.ts
  serves standard instructions via server/discover to official v2 client pinned to 2026-07-28
  ensures instructions are static, bounded, and satisfy required AX guidance rules
  serves operating instructions through supported stateless legacy initialize
  records baseline tool inventory footprint and discovery context delta

evals/ax/contract-guard.ts              # existing semantic guard and drift fixtures
apps/platform/src/mcp/instructions.ts  # canonical product string, read only
apps/platform/tests/integration/support/platform-request.ts
apps/platform/vitest.integration.config.ts
vitest.root.config.ts
```

Expected changes: the two test files and, only when useful, a pure root `tests/mcp-instructions.test.ts` owner or a small existing guard adjustment. Do not move the whole integration suite into a lower-fidelity lane just because a static case is pure.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: remove duplicated instruction-content validation and duplicate modern discovery setup while keeping all semantic and wire-level evidence. Two tightly coupled proof owners, no more than three milestones. No MCP product redesign, tool inventory reduction, provider upgrade or general test framework.

### Engineering-quality gate

**A/B — Authority:** current instruction export owns product text; current contract guard owns established semantic checks; official SDK and actual Platform request composition own wire delivery. Reuse these rather than snapshotting a second expected discovery response.

**C — State/retry:** one modern client per retained journey, closed in `finally`. Do not share an already-mutated connection with legacy tests or depend on another `it` having connected. A static-only test selection should not start PostgreSQL or connect a client just to inspect a string. Keep the integration suite's independently reachable Auth/session composition unchanged unless a separate task proves a lane move safe.

**D — Trust:** the instruction constant is trusted product guidance; returned Project/tool content stays untrusted. Fixture tokens remain private to the existing narrow Auth substitute. Log only bounded counts and protocol names, not credentials or complete discovery payloads.

**E — External facts:** inspect the pinned official MCP client APIs for `getProtocolEra`, negotiated version, discover result, repeated `discover`, `getInstructions`, `listTools` and legacy SSE framing. Preserve existing pinned modern/legacy values; do not adopt a newer protocol merely because public docs changed.

**F — Constants:** preserve the existing instruction byte ceiling and all measured wire bounds. Do not increase the 2048-byte budget, lower minimum sanity checks or replace exact checks with vague nonempty assertions.

**G — Rule → owner → proof:** semantic instruction content → one pure test/guard with independent expectations; modern delivery → real SDK through Platform request path; legacy delivery → actual initialize/SSE parsing; context size → serialized wire result, not a fabricated object. No application-user auth or UI changes.

### Mandatory union of retained semantic assertions

Inventory the current lists before editing; this is the original audited minimum, not permission to drop newer entries. The 2026-10-13 source review also finds first 512-character guidance assertions and product/recovery text checks in tests/ax.test.ts; these are mandatory parts of the union.

Required terms in at least the combined proof:

```text
projects.search
projects.list
project_id
workspace.read
workspace.edit
workspace.write
workspace.exec
workspace.checkpoint
edit.context_not_found
edit.context_ambiguous
```

Forbidden terms include:

```text
vibeeasy/dev
main branch
Sandbox
container
Hyperdrive
Workers for Platforms
D1 database
```

Preserve exact-case/substr semantics unless the current guard intentionally defines another rule. The pure proof retains UTF-8 encoded length <=2048 and >500, or current stronger equivalents. Do not construct the expected term list by parsing the product instruction string itself. Preserve negative drift fixtures for excess bytes, forbidden vocabulary, missing guidance, internal schema fields, missing tools, incorrect retry and annotation metadata; these prove the guard can fail.

Retain the current first 512-character assertions for explicit new-app intent, included catalog/create, exact existing/manual Project ID, no creation during brainstorming, no local terminal requirement, source inspection, behavior verification and checkpoint queue-versus-Live authority. Retain the full-string assertions for missing product questions, routine technical choices, useful increments, failed-browser truth, reporting limitations, confirmed Live review, absence of hosted-preview links/workflows after 505/512, and inspection after unknown outcomes. Include new error-text/recovery guards from 445 where they actually belong; deduplication must not change product instructions. Preserve native Playwright/exec/read_image guidance and retired-tool absence in their current owners.

### Mandatory modern and legacy wire assertions

The retained modern journey must assert all former discovery and footprint checks:

- modern protocol era and negotiated `2026-07-28` at the audited pin; supported versions and capabilities present;
- initial discovery instructions equal the canonical export; `getInstructions()` agrees;
- a repeated actual `discover()` returns identical instructions;
- real `listTools()` succeeds with the existing inventory sanity bound (at audit, >=14);
- description bytes remain positive with the existing >500 check;
- actual serialized discover bytes and the serialized version without instructions establish the same instruction-delta bound;
- encoded returned instruction bytes match the canonical string exactly.

Keep `2025-06-18` stateless legacy initialize separate: POST framing, Accept header, status 200, actual SSE `data:` extraction, returned instructions and serverInfo name/title. It must not be replaced by a call to the modern client's cached result.

## Behavior and acceptance

- [ ] AC1: complete union of former instruction terms/bounds and negative drift proofs retained in one pure owner;
- [ ] AC2: one modern SDK journey retains discovery, repeat discovery, tool listing and actual serialized footprint checks;
- [ ] AC3: distinct legacy initialize/SSE proof retained unchanged in fidelity;
- [ ] AC4: no cross-test client/result dependence and reliable close-on-failure;
- [ ] AC5: static-only selection works without an integration fixture;
- [ ] AC6: targeted/AX/type/fresh full gate passes and actual connection-count evidence is recorded.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Missing discover instructions, malformed SSE, wrong negotiated version, absent tool inventory, or oversized serialized delta → fail the relevant wire case. Incorrect static text → pure test fails even if transport correctly echoes it. Connection/assertion failure → client closed; no success from stale cached state. Selected static test → no implicit integration preflight. Avoid adding catches that turn SDK failures into empty lists.

## Implementation plan

### Milestone 1 — One semantic content owner

Expand the assertion ledger to the union of both original static blocks and the existing guard. Choose the smallest pure owner, preserving negative fixtures. Move pure string assertions out of DB-backed execution where appropriate. A new root test file is acceptable only if the existing root discovery picks it up; avoid a parallel validator.

**Validate:** run the pure test alone without Docker; deliberately missing a required term or adding a forbidden term in an isolated test input fails the owning check. Preserve the existing real product constant; temporary fault probes are restored before commit.

### Milestone 2 — One modern discovery/metrics journey

Move footprint assertions into the existing modern discovery test, using its actual client responses. Remove only the second unchanged modern connection/test setup and obsolete imports. Do not drop repeated `discover()` coverage or change SDK/auth request composition. Keep legacy initialization and all cleanup.

**Validate:** modern selected alone, legacy selected alone and the full integration file pass. A wrong instruction value in the narrow response fixture fails the wire equality assertion; static content alone must not mask a broken transport.

### Milestone 3 — Evidence and regression

Run the changed root/AX owner and integration suite together. Count actual modern client creations before/after in a temporary diagnostic run. Confirm the term union and every wire assertion map to a retained test. Record same-scope timing and unchanged protocol/tool inventory; do not mistake fewer connections for fewer supported protocols.

## Removal and documentation

### Documentation impact

Update this task's old/new assertion/title map and current testing guidance if the pure owner changes. Product MCP instructions, protocol support, tool schemas and completed task records remain unchanged.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Use current selected pure filename if one is introduced:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/mcp-instructions.integration.test.ts
corepack pnpm check:architecture
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check --summarize
```

Run modern and legacy titles separately with `-t`; run the new pure owner separately without Docker. Fresh final execution after Task 332 is mandatory. No hosted ChatGPT/Claude/OAuth acceptance or deployment required for this test-only consolidation.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`328-mcp-instruction-and-discovery-test-consolidation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
