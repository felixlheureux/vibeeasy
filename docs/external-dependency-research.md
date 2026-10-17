# External dependency research contract

This document defines the required research workflow for implementing VibeEasy behavior that depends on external protocols, providers, SDKs, runtimes, frameworks, security mechanisms, or rapidly evolving APIs.

The goal is simple:

> **Do not implement external behavior from model memory alone.**

Repository code and task files define VibeEasy's product invariants and intended architecture. Current official upstream sources define the supported implementation mechanisms. Both must be reconciled before coding.

## Dependency and reuse decision

Before writing a manual implementation of a standard mechanism, inspect the actual call sites and choose the smallest suitable owner in this order:

1. Supported runtime/platform built-ins and an existing repository capability.
2. A supported public API of a dependency already declared for the affected package or immutable image.
3. A maintained focused dependency, only when it removes more implementation/maintenance obligations than it introduces.
4. Custom code for the concrete behavior those mechanisms cannot supply.

This applies to protocol framing, parsing/serialization, runtime validation, identifier/cryptographic algorithms, HTTP/provider clients, subprocess/stream plumbing and scheduling. It also applies before copying an existing manual pattern into another module. A small domain-specific helper does not require a package search campaign; a pure internal refactor may record why no dependency decision changed.

Inspect package manifests, lockfiles, runtime/image installation and the actual existing API usage before searching for a new package. Do not replace an existing suitable Zod, SDK, ORM, UI or archive capability with another implementation merely because the agent remembers that pattern. A transitive installation is not a declared dependency; image tooling must use platform-owned pinned dependencies, never customer node_modules for trusted control code.

For a material choice, record one concise decision in the task before implementation:

| Evidence | Task-specific answer |
| --- | --- |
| Current owner and installed capability | Exact paths, direct dependency/version or built-in, and public API inspected |
| Compatibility | Actual Worker/Node/browser/image runtime, compiler/bundle, wire format, validation and limits |
| Failure and effects | Retry/redirect defaults, deadlines/cancellation through body consumption, unknown effects, resource cleanup and credential/log behavior |
| Choice and removal | Reuse/adopt/retain custom; concrete reason, code removed, retained domain policy and verification owner |

Library types are not runtime validation. SDK convenience cannot replace authorization, exact revision/receipt ownership, source integrity or unknown-outcome reconciliation. Disable incompatible defaults through supported configuration and verify the resulting boundary. Do not adopt an SDK if preserving these requirements requires a fork, private APIs, a second transport or wrappers that recreate the removed implementation.

No extra human confirmation, standalone research deliverable, framework or redundant test is required by this decision. Reuse prior evidence only when the exact relevant version, runtime and behavior remain applicable. Recheck changed mechanisms; do not repeat unrelated research or upgrade dependencies incidentally. New task specifications and final design review name this decision; completed/in-flight tasks are not bulk rewritten.

## When research is mandatory

Research is required before implementation when a task materially touches any external dependency whose behavior, API, security guidance, limits, or product availability could have changed.

This includes, but is not limited to:

```text
Cloudflare Workers
Cloudflare Sandbox
Workers for Platforms
Browser Rendering / Browser Run
D1 / R2 / KV / Queues / Durable Objects / Workflows
Wrangler / Miniflare / Cloudflare Vite plugin
MCP specification / official MCP SDK
Better Auth / OAuth / CIMD / DCR
GitHub REST/GraphQL/App APIs and Octokit
Neon / Hyperdrive
OpenAI / ChatGPT MCP integration
Anthropic / Claude MCP integration
Google / Gemini MCP integration
OpenTofu/provider APIs
security-sensitive networking, SSRF, TLS, DNS, redirects, auth, token, or credential handling
```

Research is also mandatory when:

- the task text says a provider/framework can do something but the current code does not already prove it;
- the implementation depends on a specific provider API shape or runtime behavior;
- a package/runtime has been upgraded since the behavior was last implemented;
- the agent is unsure about a material fact;
- the task involves security, persistence, deployment, recovery, resource ownership, quotas, or provider failure semantics;
- an apparently simpler implementation would depend on undocumented behavior.

Pure internal refactors that do not depend on changing external behavior do not require artificial web research.

## Required pre-implementation sequence

Before changing code:

1. **Inspect the exact pinned versions/configuration in this repository.**
   - `package.json` / lockfile
   - Wrangler configuration and compatibility date/flags
   - Terraform/OpenTofu/provider versions
   - generated runtime types
   - existing adapters/tests

2. **Read the current official documentation for the capability being implemented.**
   - Prefer provider/spec/framework documentation over memory, blogs, or snippets.
   - Use documentation that matches the current API/runtime generation whenever versioned docs exist.

3. **Check current release notes/changelog/migration notes when the behavior may have changed.**
   - Especially for Cloudflare, MCP, Better Auth, Wrangler, OpenAI, Anthropic, Gemini, and other fast-moving dependencies.

4. **Inspect authoritative source/types when documentation is ambiguous.**
   - pinned package type definitions
   - upstream package source
   - generated Worker types
   - official examples maintained with the project

5. **Search for current implementation constraints or known failure modes when relevant.**
   Examples:
   - DNS rebinding / SSRF requirements
   - redirect/token-forwarding behavior
   - resource-binding syntax
   - persistence/lifecycle guarantees
   - provider retry/rate-limit behavior
   - local-vs-remote development behavior
   - unsupported combinations or account/region restrictions

6. **Reconcile research with the task's product invariant before coding.**

The task may correctly describe **what VibeEasy must guarantee** while naming an implementation mechanism that has since changed. In that case:

```text
preserve the product invariant
→ use the current supported upstream mechanism
→ update tests/docs/task completion evidence
→ explicitly report the discrepancy
```

Do not blindly implement stale task wording merely because it is detailed.

## Source priority

Use sources in roughly this order:

1. current official specification / provider documentation;
2. source and type definitions for the exact pinned dependency;
3. official changelog/release/migration documentation;
4. official maintained examples/reference implementations;
5. provider issue tracker/discussions when official docs are incomplete;
6. third-party material only as supporting evidence, not the sole basis for a critical contract.

For security-sensitive implementation details, prefer normative specs, official security guidance, and current runtime/source behavior over tutorials.

## Research output before coding

For a material external dependency, establish a concise implementation note before editing code. It does not need to become a permanent standalone document unless the repository's documentation contract calls for one.

At minimum know:

```text
Dependency/capability:
Pinned repo version/runtime:
Current official mechanism:
Important constraints/security rules:
Task assumption still valid?: yes/no/partially
Implementation consequence:
```

If several dependencies are involved, group them rather than producing verbose research prose.

The purpose is to make the implementation decision explicit, not to generate a research report for its own sake.

## Research is not permission for architecture drift

Current upstream documentation does **not** override VibeEasy's product/domain invariants automatically.

Do not respond to a provider convenience feature by introducing:

```text
a second business path
a generic provider framework
provider types in public contracts
new infrastructure without a product need
client-specific VibeEasy semantics
weaker authorization/security
```

If upstream capabilities genuinely invalidate a hard VibeEasy invariant, surface the conflict rather than silently redesigning the platform.

## Security-sensitive external behavior

For authentication, OAuth, MCP client metadata, URL fetching, credentials, provider callbacks, sandbox boundaries, and similar security-sensitive behavior, research is mandatory even if the agent believes it already knows the pattern.

Verify the current requirements for:

```text
URL validation
DNS resolution
special-use/private-address rejection
TLS hostname verification
redirect handling
PKCE / audience/resource binding
scope validation
secret storage
credential forwarding
expiry/revocation
provider permissions
```

Never weaken a fail-closed implementation merely because the safe mechanism is harder to implement.

## Provider and protocol tests

When the behavior depends on a real external system, research alone is insufficient.

Use current documentation to implement the expected contract, then verify the material provider/protocol assumption with the highest-fidelity safe test available.

Examples:

```text
Cloudflare API behavior → development Cloudflare contract test
MCP/OAuth interoperability → real protocol + named client test
GitHub permissions/token scope → real GitHub App fixture
D1 local/production behavior → real local runtime + provider fixture
```

A mocked implementation does not prove that current external behavior matches the researched contract.

## Completion report

For tasks that triggered this research requirement, the final implementation report must include a concise `Research:` section, for example:

```text
Research:
- Cloudflare Sandbox/D1 docs checked against pinned Wrangler/Vite versions.
- Confirmed local D1 remains local unless remote bindings are explicitly enabled.
- Confirmed current supported export/import mechanism.
- Task assumption changed: snapshot implementation uses current logical export API rather than the older internal-state path.
```

Also report:

```text
Docs impact: ...
Tests: passed / failed / skipped
Provider tests: executed / skipped + reason
```

Do not claim research or provider verification that was not actually performed.

