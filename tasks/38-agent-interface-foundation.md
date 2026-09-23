# Task 38 — Agent Interface Foundation Hardening

**Priority:** P0

## Goal

Harden the existing VibeEasy MCP/REST agent-facing boundary before browser, code intelligence, deployment, and additional beta tools make the surface materially larger.

When complete:

```text
shared public schemas have one semantic source of truth
structured MCP tools advertise/validate output schemas
MCP results do not duplicate full JSON into text by default
existing large agent-facing reads are bounded
the deployed MCP transport matches the current Better Auth/MCP profile intentionally
platform protected-resource metadata/token validation remains consistent with the separate auth Worker from Task 46
tool/schema/context shape is inspectable in deterministic tests
```

This is a public-contract foundation pass, not a broad internal refactor. Task 40 owns deeper structural enforcement afterward.

## Why now / dependency

Task 46 must already be complete. Task 38 must harden the **platform resource-server surface** without pulling Better Auth authorization-server ownership back into `apps/platform`.

Current risks include schema drift, duplicated MCP result content, unbounded reads, and stale assumptions that auth configuration lives beside platform MCP code.

## Required context

Read:

```text
- AGENTS.md
- docs/agent-interface.md
- docs/code-architecture.md
- docs/testing.md
- docs/external-dependency-research.md
- tasks/46-separate-auth-worker.md + completion report
- current post-Task-46 auth/platform MCP implementation
```

## Current implementation / starting map

Inspect the post-Task-46 tree, expected around:

```text
- apps/platform/src/mcp/runner.ts
- apps/platform/src/mcp/server.ts
- apps/platform/src/apps/mcp.ts
- apps/platform/src/apps/http.ts
- apps/platform/src/apps/service.ts
- apps/platform/src/ide/mcp.ts
- apps/platform/src/ide/http.ts
- apps/platform/src/ide/service.ts
- packages/protocol/src/**
- platform MCP/tool tests
- apps/auth/** only when verifying the external OAuth/profile contract, not for moving code back
```

Do not assume `apps/platform/src/auth/**` still exists or should exist.

## Locked decisions / invariants

```text
- auth Worker owns Better Auth/OAuth authorization-server behavior.
- platform Worker owns /mcp protected-resource/resource-server behavior and product tools.
- OAuth resource/audience remains canonical platform /mcp.
- platform protected-resource metadata points to the canonical auth authorization server.
- platform token verification uses Task 46's issuer/JWKS/resource contract.
- Task 38 may change public MCP/REST schemas/results but must not re-unify auth/platform deployment roles.
- REST and MCP share application services; preserve that architecture.
- packages/protocol owns canonical public schemas/types where reuse is real.
- provider/internal IDs remain server-side.
- safe bounded defaults beat caller boilerplate.
- legacy MCP transport is not enabled merely because the SDK supports it.
```

## Implementation decisions still open

```text
- exact shared schema module split inside @vibeeasy/protocol
- exact compact text fallback for MCP clients that do not render structuredContent well
- exact default source-read bounds/cursor representation
- exact deterministic contract-manifest format
```

## Scope

This task includes:

```text
- canonical public schemas for existing Apps/IDE surfaces
- MCP output schemas
- compact structured results without full JSON duplication
- bounded existing large reads
- deliberate modern MCP transport compatibility verification
- protected-resource metadata/resource-server contract regression tests under Task 46 topology
- deterministic public contract/context-cost inventory
```

### Expected to change

```text
- packages/protocol/src/**
- apps/platform/src/mcp/**
- apps/platform/src/apps/{mcp,http}.ts
- apps/platform/src/ide/{mcp,http}.ts
- platform focused tests
```

### May change if required

```text
- apps/auth/** tests/config only to verify the declared OAuth profile; not to relocate platform concerns
```

### Do not change in this task

```text
- auth Worker ownership
- beta admission/personal-workspace behavior
- project lifecycle semantics
- browser/code/deployment features
- broad architecture restructuring owned by Task 40
```

## External research questions

Verify current pinned MCP/Better Auth behavior:

```text
1. What modern MCP protocol profile does the pinned server SDK support and what legacy behavior is optional/default?
2. Under the separated Task 46 topology, which protected-resource metadata fields are owned by platform and which authorization-server/JWKS endpoints are owned by auth?
3. Does the pinned Better Auth MCP integration still require/recommend legacy:"reject" for VibeEasy's modern OAuth/CIMD profile?
4. What outputSchema/structuredContent behavior is current in the pinned MCP SDK?
```

# Implementation playbook

## Milestone 1 — Canonicalize existing public schemas

Move reusable public inputs/results/resources into `@vibeeasy/protocol` where they are truly shared.

REST and MCP adapters must consume the same semantic schemas instead of parallel inline definitions.

Do not move internal authorized/domain/provider state into protocol merely because it has fields in common.

## Milestone 2 — Add MCP output schemas + compact results

Every structured tool touched by this task advertises and returns the expected structured result.

Stop default duplication of entire JSON objects into both text and `structuredContent`. Keep only a compact useful text fallback where current client interoperability justifies it.

## Milestone 3 — Bound existing large reads

Make large source/file reads bounded by safe defaults and explicit continuation semantics.

Do not force callers to provide pagination parameters for ordinary small reads.

## Milestone 4 — Preserve deliberate MCP compatibility

Verify the platform MCP handler's modern protocol posture against current SDK/Better Auth guidance.

DCR/CIMD client registration identity belongs to auth Worker behavior (Task 24); it is not a reason to enable a legacy MCP wire era.

If implementation-time research requires a compatibility change, preserve resource binding and the Task 46 service boundary.

## Milestone 5 — Protect the Task 46 resource-server contract

Add deterministic tests proving:

```text
platform /.well-known protected-resource behavior is correct
platform metadata references canonical auth authorization server
OAuth resource is platform /mcp
platform does not expose auth-server/JWKS/sign-in/consent endpoints
wrong issuer/resource/audience token remains rejected through the current resource-server verifier
```

Do not instantiate Better Auth server inside platform tests merely for convenience; use the narrow test fixture/verifier seam established by Task 46.

## Milestone 6 — Contract/context inventory

Produce a deterministic normalized representation of the existing public agent contract sufficient for later Tasks 37/40/39 to measure drift, tool overlap, consequence metadata, and context cost.

# Cross-cutting implementation rules

```text
- application services own semantics; transports remain adapters
- auth Worker owns authorization-server semantics
- platform owns resource-server/tool semantics
- no provider IDs in public schemas
- no duplicated full structured JSON in text
- bounded defaults
- no generic framework/package
```

# Failure / recovery cases to implement

```text
- malformed public input
- oversized/bounded source read
- continuation/cursor misuse
- MCP client consuming structuredContent with compact text fallback
- invalid resource-server token metadata/issuer/resource configuration
```

# Tests

Required focused coverage:

```text
- canonical REST/MCP schema parity
- output schemas
- structured result shape + compact text
- bounded reads
- protected-resource metadata under Task 46 topology
- no platform auth-server route regression
- normalized contract manifest/context budget baseline
```

Follow `docs/testing.md`.

# Verification ladder

```bash
# focused protocol/tool tests
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

Run additional auth/profile tests only when the implementation touches the cross-service OAuth contract.

# Documentation impact

Update `docs/agent-interface.md` for durable public schema/result/bounding/compatibility rules. Update `docs/architecture.md` only if implemented resource-server behavior changes beyond Task 46's documented boundary.

# Acceptance criteria

- [ ] public schemas have one semantic source of truth where shared;
- [ ] MCP structured tools expose output schemas;
- [ ] full JSON is not duplicated into text by default;
- [ ] large existing reads are bounded safely;
- [ ] modern MCP compatibility posture is intentional and researched;
- [ ] platform protected-resource metadata matches Task 46 topology;
- [ ] platform does not regain Better Auth auth-server routes/config ownership;
- [ ] normalized public contract/context-cost inventory exists;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green;
- [ ] docs impact is handled;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop after hardening the current surface. Do not implement Task 24/25/39/40 product work opportunistically.

# Non-goals

```text
- No unified auth+platform Worker.
- No beta admission/personal-workspace work.
- No new browser/code/deployment tool families.
- No broad internal architecture refactor.
- No legacy MCP mode merely because the SDK supports it.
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