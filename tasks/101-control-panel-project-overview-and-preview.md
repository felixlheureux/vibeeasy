# Task 101 — Control Panel Project Overview and Live Preview

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add one project overview page that summarizes development/production state and opens the canonical live preview.

```text
- frontend project overview + existing REST/preview APIs
- <=3 milestones
- one state-rendering/preview failure model
- no deployment history/settings mutations
```

## Goal

Let an authenticated user understand one project's current development/production state and open the same canonical live preview path used by agents.

## Why now / dependency

Depends on Tasks 70, 96, 99, and 100.

## Required context

Read:

```text
tasks/33-control-panel-mvp.md
tasks/70-preview-http-hmr-cloud-acceptance.md
tasks/96-production-deployment-public-surface.md
tasks/99-control-panel-authenticated-shell.md
tasks/100-control-panel-projects-page.md
current platform project/workspace/deployment REST endpoints
```

## Locked decisions / invariants

```text
- overview uses product concepts, not provider/runtime IDs;
- development state is derived from authoritative workspace/app state;
- production state is derived from DeploymentService/public production state;
- failed deployment messaging states previous production remains live only when that invariant is true;
- live preview uses canonical Task-68/70 preview path;
- no dashboard-only preview environment;
- new-tab preview is sufficient for beta.
```

## Scope

Expected: project overview UI/data-loading tests and a small missing REST mapper only if required. Do not add deployment history actions, rename/archive settings, or embedded IDE.

# Implementation playbook

## Milestone 1 — product-state overview

Render useful Development and Production summaries from existing platform REST responses, translating canonical states into human language.

**Gate:** no raw internal enum/provider ID leaks.

## Milestone 2 — live preview action

Use the same platform preview URL/bootstrap semantics as agents and open the canonical per-app origin.

**Gate:** no separate preview environment/token handling in frontend.

## Milestone 3 — failure/needs-attention rendering

Add bounded human-readable states for unavailable preview, workspace needs attention, not deployed, failed deploy with previous production still live when applicable.

# Failure / recovery cases to implement

```text
workspace unavailable/needs attention
preview unavailable
not deployed
latest deployment failed
expired auth handled by shell
```

# Tests

```text
safe state rendering
canonical preview URL path
no provider/internal IDs
failed-deploy preservation message truthfulness
```

# Verification ladder

```bash
# focused frontend tests
corepack pnpm check
```

Run deployed preview-open smoke when configured.

# Documentation impact

Only update UI/routing docs if durable deployment/preview behavior changes.

# Acceptance criteria

- [ ] overview shows useful development/production state;
- [ ] live preview uses canonical platform preview path;
- [ ] no provider/runtime IDs are exposed;
- [ ] failure messaging is truthful and bounded;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when one project can be understood/opened safely; do not add deployments/settings UI.

# Non-goals

```text
- No embedded IDE.
- No deployment history/action UI.
- No lifecycle settings.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
