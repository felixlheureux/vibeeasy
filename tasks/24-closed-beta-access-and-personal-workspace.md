# Task 24 — Closed-Beta Access and Personal Workspace — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file to a coding agent as one implementation task.**
>
> The original Task 24 design mixed several independently mergeable outcomes across PostgreSQL ownership, Better Auth lifecycle, OAuth protected-resource behavior, DCR, CIMD security, operator tooling, and hosted-client acceptance. Under the current task-size contract these are separate executable tasks.

## Goal

Deliver the closed-beta identity/access foundation:

```text
admitted human
→ Better Auth account/session on auth Worker
→ exactly one personal workspace
→ standards-based OAuth authorization
→ platform /mcp protected resource
→ compatible client registration paths
→ ordinary product calls resolve personal ownership internally
```

No permanent account-wide agent API key is introduced.

## Locked product invariants

```text
- auth Worker owns Better Auth human identity + OAuth authorization server;
- platform Worker owns /mcp protected resource + product authorization;
- one admitted user has exactly one durable personal workspace;
- personal workspace identity is derived internally for ordinary product calls;
- OAuth resource/audience is canonical platform /mcp;
- no provider side effects occur during account/personal-workspace bootstrap;
- CIMD stays fail-closed unless a transport satisfying the SSRF/TLS invariant is proven;
- DCR is client registration compatibility, never an authorization bypass;
- no vendor-specific auth fork;
- no permanent VibeEasy personal API key.
```

## Executable child tasks

Run in this order unless current code/research proves a dependency can be safely parallelized:

1. [`55-beta-admission-and-personal-workspace-persistence.md`](55-beta-admission-and-personal-workspace-persistence.md) — durable admission + DB-enforced one personal workspace + resolver.
2. [`56-auth-worker-beta-admission-lifecycle.md`](56-auth-worker-beta-admission-lifecycle.md) — enforce admission and converge personal workspace through supported Better Auth lifecycle hooks.
3. [`57-two-origin-oauth-protected-resource-contract.md`](57-two-origin-oauth-protected-resource-contract.md) — prove auth-origin OAuth → platform-origin `/mcp` protected-resource flow with PKCE/resource binding/JWKS validation.
4. [`58-better-auth-dcr-compatibility.md`](58-better-auth-dcr-compatibility.md) — bounded Better Auth DCR compatibility.
5. [`59-safe-cimd-client-metadata-transport.md`](59-safe-cimd-client-metadata-transport.md) — safe CIMD metadata transport or explicit fail-closed decision if current Worker primitives cannot satisfy the invariant.
6. [`60-beta-admission-maintainer-tooling.md`](60-beta-admission-maintainer-tooling.md) — small auditable maintainer admission command.

## Hosted-client interoperability

Do **not** add another local automated model/client task. Real Claude/Gemini/ChatGPT hosted-client interoperability remains part of later deployed product acceptance in Task 35 when eligible accounts/environment are actually available.

A skipped hosted-client check is not evidence of interoperability.

## Parent completion condition

Task 24 is complete when Tasks 55–60 are complete and their combined implementation preserves the locked invariants above.

Do not implement from this parent file directly. If a child discovers independently mergeable follow-up work, create another small executable task instead of expanding the child.