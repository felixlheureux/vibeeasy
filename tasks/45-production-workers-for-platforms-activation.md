# Task 45 — Production Workers for Platforms Activation

**Priority: P1 — deferred cost gate; execute only when VibeEasy is explicitly preparing for its first production deployment**

## Goal

Activate Cloudflare Workers for Platforms and provision the production dispatch infrastructure only when VibeEasy is actually ready to deploy customer applications to production.

This task exists to prevent the platform from incurring the Workers for Platforms fixed monthly cost during normal development.

Current Cloudflare pricing must be re-verified at execution time. As of September 2026, Cloudflare documents the Workers for Platforms Paid plan at **$25/month**.

---

# Hard cost gate

Until a human explicitly says VibeEasy is ready for production deployment:

```text
DO NOT purchase/activate the Workers for Platforms paid plan
DO NOT create the production dispatch namespace merely to satisfy infrastructure completeness
DO NOT run an OpenTofu apply that would implicitly require/activate paid Workers for Platforms resources
DO NOT create development/staging dispatch infrastructure just for symmetry
DO NOT treat the absence of the namespace as infrastructure drift that must be repaired immediately
```

The desired production names are defined by `docs/resource-naming.md`:

```text
dispatch Worker: dispatch-prd
dispatch namespace: apps-prd
```

The Cloudflare account already supplies VibeEasy ownership context. Do not prefix these resources with `vibeeasy-`.

Names are not permission to provision resources early.

---

# Execution trigger

Execute this task only when all of the following are true:

1. a human explicitly authorizes production deployment preparation;
2. the production deployment workflow is sufficiently implemented to use the namespace immediately;
3. Cloudflare account/billing ownership is confirmed;
4. production secrets/configuration from Task 43 are ready;
5. Task 44 naming normalization has established the final provider naming contract;
6. the expected recurring Workers for Platforms cost has been reviewed and accepted.

This task must not be pulled forward merely because another task references a dispatch namespace.

---

# Required context

Read before editing/applying:

- `AGENTS.md`
- `docs/platform-infrastructure.md`
- `docs/resource-naming.md`
- `docs/external-dependency-research.md`
- `tasks/43-centralized-secrets-and-configuration.md`
- `tasks/44-resource-naming-normalization.md`
- `tasks/32-production-deployment-workflow.md`

Inspect the current Cloudflare/OpenTofu implementation before changing anything:

```text
infra/modules/cloudflare-platform/**
infra/environments/production/**
apps/dispatch/**
apps/platform/**
```

---

# Mandatory current-provider research

Before activation, verify against current official Cloudflare documentation:

```text
Workers for Platforms current monthly pricing
included request/CPU/script quotas and overage pricing
account/billing prerequisites
current dispatch namespace API/provider support
current Cloudflare Terraform/OpenTofu provider resource behavior
namespace creation/deletion semantics
whether paid-plan activation is automatic or requires an explicit dashboard/account action
custom CPU limits / cost-control capabilities for User Workers
```

Do not rely on the $25/month figure or 2026 API behavior without re-checking it at execution time.

---

# Implementation

## 1. Confirm billing activation

Record the exact current Workers for Platforms subscription requirement and obtain explicit human approval before activating a paid plan.

Do not put payment details or billing credentials in the repository or Doppler.

## 2. Provision production dispatch infrastructure

Provision exactly the production resources required by the architecture:

```text
dispatch Worker: dispatch-prd
dispatch namespace: apps-prd
```

Prefer the existing OpenTofu/Worker deployment ownership model after verifying current provider capabilities.

Do not create:

```text
dispatch-dev
apps-dev
dispatch-stg
apps-stg
```

unless a later explicit architecture decision requires real paid dispatch infrastructure in those environments.

Do not introduce stale names such as:

```text
vibeeasy-dispatch-prd
vibeeasy-apps-prd
```

inside the dedicated VibeEasy Cloudflare account.

## 3. Wire production deployment configuration

Ensure the production dispatch Worker/deployment path resolves the namespace from infrastructure/configuration rather than hard-coding an untracked provider ID.

Provider IDs stay internal.

No public API/MCP parameter may require an agent to know Cloudflare namespace or Worker identifiers.

## 4. Add cost guardrails before customer workloads

Before the first customer User Worker is deployed, configure and test the practical Cloudflare limits available to prevent runaway spend, including per-invocation CPU limits where supported.

This must align with Task 30 closed-beta quotas and guardrails.

## 5. Validate with a minimal production smoke

After activation and provisioning, perform the smallest production smoke that proves:

```text
dispatch-prd can target apps-prd
one controlled User Worker can be uploaded
routing reaches that User Worker
provider identifiers are persisted/reconciled correctly
cleanup/retry behavior does not create duplicate resources
```

Do not use arbitrary customer code for the first smoke.

---

# Infrastructure behavior before this task executes

Infrastructure code must tolerate production WfP infrastructure being intentionally absent.

If OpenTofu currently enables the namespace unconditionally, refactor production configuration so planning/validating unrelated infrastructure does not require purchasing Workers for Platforms early.

Acceptable semantic intent:

```text
workers_for_platforms_enabled = false
```

The exact implementation should follow existing IaC conventions rather than introduce a generic feature-flag framework.

The default must remain disabled and difficult to enable accidentally.

---

# Interaction with tests

Tests that fundamentally require a real Workers for Platforms namespace remain explicit provider-gated tests until this task executes.

Do not:

```text
purchase WfP just to make ordinary CI green
make normal `pnpm check` depend on apps-prd
fake a passing real-provider test when the namespace is absent
```

Provider-gated tests must report the prerequisite as unavailable/skipped rather than pretending production WfP behavior was validated.

---

# Acceptance criteria

- Workers for Platforms is not activated before explicit production-readiness approval;
- current pricing and provider behavior are re-researched at execution time;
- recurring cost is explicitly accepted before activation;
- production dispatch Worker is `dispatch-prd`;
- production dispatch namespace is `apps-prd`;
- no redundant `vibeeasy-` prefix is introduced inside the dedicated Cloudflare account;
- no unnecessary dev/staging dispatch infrastructure is created;
- OpenTofu can validate/plan unrelated infrastructure while WfP remains intentionally disabled;
- production deployment consumes provider identifiers internally without leaking them to agents;
- cost/CPU guardrails are configured before customer code is deployed;
- a minimal real production smoke proves namespace + dispatch + User Worker routing;
- normal deterministic CI remains independent of this paid provider prerequisite;
- `corepack pnpm check` is green for repository changes made by this task.

---

# Non-goals

- No early purchase merely for architecture completeness.
- No development namespace just to mirror production.
- No staging environment unless separately authorized.
- No generic multi-provider deployment abstraction.
- No customer production deployment beyond the minimal controlled smoke required to prove the infrastructure.

---

# Completion report

Report:

```text
Research:
- current WfP pricing
- activation/account requirements
- namespace/provider behavior

Billing approval:
- explicitly approved by human: yes/no

Provisioned:
- dispatch-prd
- apps-prd
- dispatch wiring
- cost guardrails

Tests:
- OpenTofu validate/plan
- provider smoke
- deployment/provider tests
- pnpm check

Docs impact:
Recurring cost at activation time:
Follow-ups intentionally not done:
```
