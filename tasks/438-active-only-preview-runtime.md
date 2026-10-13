# Task 438 — Start an App Only Within the Existing Active Workspace Generation

**Status:** Queued — 2026-10-12. **Priority:** P1 correctness. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [437](437-explicit-development-process-start.md). **Next:** [439](439-human-preview-start-operation.md).

## Task-size gate

One outcome: a narrow runtime start operation cannot wake, create or hydrate a workspace, including races. Two milestones across the existing IDE runtime port and native admission/managed-process implementation. Human HTTP/UI wiring belongs to439/440.

Target one reviewable PR of roughly 30–90 minutes of focused human-equivalent implementation, normally a few hundred changed implementation lines. If the actual native/consumer work exceeds that boundary, split before coding; do not enlarge this task or alter in-flight scope.

## Engineering-quality gate

**A/B — path/pattern:** WorkspaceRuntime → SandboxIdeRuntime → ProjectSandbox.perform/native admission → existing process start/reuse/native supervision. Reuse the Project lease, source continuity, physical generation and role identity; do not call the ordinary wake-capable ensure from this path.

**C — races:** bind internal active-only authority to the observed current physical generation, revalidated after Project admission and at native effects. A prior status check is advisory. Stop/sleep/destruction/replacement during any await must produce rejected/unknown status without a call to container.start or cold preparation. Concurrent human/agent starts converge on the one managed role under Project coordination; no check-then-act-only guard.

**D — trust:** active-only admission is server-owned, cannot be relaxed by a request Boolean/header and cannot leak generation/provider tokens publicly. Preserve existing source dirty tracking, pending-effect settlement, lease completion and recovery fences.

**E/F — external/config:**435 links checked Cloudflare direct native exec documentation: it does not boot stopped compute. Inspect current native wrappers/types/config before coding. Existing ProjectSandbox startRole, runCommand and file helpers call ensureCompute; every reachable branch must obey active-only authority. Keep shared operation/dev-readiness budgets; no new environment knob, retry loop or larger timeout.

**G — proof:** native admission owner → disappearance/replacement injection at the real owned boundary; runtime port → narrowed active-only call; source/role owners → no hydration or duplicate role, preserved D1/auth; native harness → actual start and inactive rejection. No public DTO or UI/Form yet.

## Goal / context / map

Read root AGENTS.md, docs/README.md, architecture.md, code-architecture.md, configuration.md, testing.md, debugging.md, parent 435,436/437 results and TEMPLATE.md. Inspect ide/{runtime,project-operation}.ts, sandbox/{ide-runtime,workspace,project-sandbox,native-admission,native-io,processes}.ts and current native admission/generation/retirement tests.

The current unconditional ensureCompute calls make an outer “if running” check insufficient. The child operation must lack wake authority all the way through startup, prerequisite checks and local readiness probing.

## Locked scope and mechanism

Add the narrow active-workspace app-start port needed by 439. Enforce no-wake/no-hydration as an internal native admission invariant, using existing operation/generation ownership rather than a new coordinator, durable preview session or public idempotency token. Exact helper/argument placement is an implementation choice after tracing current native RPC; it must survive asynchronous boundaries without mutable global cross-request flags.

Require an existing active usable Project source generation. Reuse437's managed process logic, auth and Working D1. Warm validation/convergence may use existing files only where needed by that managed start; cold materialization, checkpoint/template restore, source replacement, generation creation and continuity reset are forbidden. If prerequisites require recovery, return unavailable/inspection-needed for the normal agent workflow.

Propagate active-only authority through every nested command, dependency/readiness helper or file operation; a helper must reject if satisfying it would require ensureCompute to wake compute. Reuse one semantic policy owner, not independent allow_start Booleans on unrelated methods. Preserve existing wake-capable behavior for authorized agent source/ensure operations.

A matching healthy process is reused. A known mismatching process follows current managed-role identity rules under the same generation/lease, with no duplicate or blind kill. Unknown start/stop settlement is inspect-first; cancellation does not authorize replacement or source recovery.

## Implementation playbook

### Milestone 1 — generation-bound active-only admission

Trace the complete native effect graph, introduce the narrow invariant in existing admission, and adapt the managed runtime start to consume it. Prevent nested compute startup and all cold restore/materialization, including during readiness polling. Retain current retirement and lease/source fences.

### Milestone 2 — focused native race and lifecycle proof

Prove actual warm/no-server start plus reuse, cold rejection, disappearance before native launch, stop/replacement between awaits, uncertain launch settlement and current source fences. Record zero container-start/restore calls from this operation and exact source/D1 preservation. Use real native fixtures for native guarantees and narrow owned-boundary fault injection for deterministically timed races; do not claim mocks prove provider behavior.

## Failure/recovery / verification

Cold/changed generation → unavailable without startup. Unknown native completion → preserve ownership/fence and inspect. Missing source prerequisites → return to agent preparation, never fallback. Late completion must not write to a successor. No fake running role, barrier shortcut, reset or destructive cleanup.

Start with existing native-admission/process/role focused tests. Use corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/native-admission.test.ts plus actual changed selectors, then the current test:runtime:sandbox:foundation harness with verified native fixture selection. Retain relevant idle-retirement/lease-completion/source tests, then affected type/architecture/docs checks and fresh corepack pnpm check.434 owns matching hosted behavior; no repeated provider experiments.

## Acceptance criteria

- [ ] Active prepared workspace with no server can start the existing managed app process through the narrow port.
- [ ] No reachable path can boot compute, hydrate/restore source or create a replacement generation.
- [ ] Sleep/stop/replacement races fail closed at native effects, not only at an earlier status check.
- [ ] Existing managed-role convergence, auth/D1 and source/lease/retirement ownership remain intact.
- [ ] Lost/unknown outcomes and late results preserve fences without replay or successor mutation.
- [ ] Focused/native/fresh deterministic proof documents actual no-wake and source-preservation evidence.

## Stop / report

Stop at the active-only runtime capability. No HTTP route, UI, public preview session service or general admission rewrite. Report TEMPLATE fields, complete reachable effect audit, direct native guarantee versus observation, exact race evidence, config ownership, hosted limits and debug residues.
