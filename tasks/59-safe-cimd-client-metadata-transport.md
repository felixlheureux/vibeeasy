# Task 59 — Safe CIMD Client Metadata Transport

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: implement CIMD metadata retrieval only if the current Cloudflare Worker runtime can satisfy VibeEasy's SSRF/TLS pinning invariant.

```text
- one auth/networking boundary
- <=3 milestones
- one security failure model
- fail-closed is an acceptable final outcome if runtime primitives are insufficient
```

## Goal

Replace the current fail-closed unknown-client CIMD path only with a bounded metadata transport that cannot be used to reach private/special-use infrastructure and preserves TLS hostname validation.

## Why now / dependency

Depends on Task 57. DCR from Task 58 remains the compatibility fallback when safe CIMD transport is unavailable.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/57-two-origin-oauth-protected-resource-contract.md
docs/external-dependency-research.md
apps/auth/** CIMD/client metadata code
current Cloudflare Worker networking APIs/types
```

## Current implementation / starting map

Inspect the existing fail-closed CIMD metadata transport and current Worker networking capabilities before coding.

## Locked decisions / invariants

```text
- unknown-client CIMD retrieval remains fail-closed unless safe transport is proven;
- HTTPS only;
- private/loopback/link-local/metadata/multicast/special-use targets rejected;
- resolution/rebinding cannot silently change the connected address after validation;
- TLS validates the original hostname;
- redirects/time/bytes are bounded;
- response bodies/secrets are never logged;
- no generic global-fetch fallback.
```

## Implementation decisions still open

```text
- whether pinned Cloudflare primitives can satisfy address pinning + TLS hostname verification;
- exact resolver/transport helper location;
- exact redirect/response bounds.
```

## Scope

### Expected to change

```text
apps/auth CIMD transport/validation
focused malicious-network fixture tests
small config/types if required
```

### Do not change in this task

```text
DCR
OAuth resource-server semantics
project APIs
vendor-specific behavior
```

## External research questions

Verify current Cloudflare Worker APIs/source for:

```text
DNS resolution/control
outbound connect semantics
TLS SNI/hostname validation
redirect handling
connect/read timeouts
response-size control
```

If these cannot satisfy the invariant, document the evidence and keep CIMD retrieval disabled.

# Implementation playbook

## Milestone 1 — security capability decision

Write focused research conclusions against pinned runtime capabilities. Decide `supported safely` or `remain fail-closed`.

**Gate:** do not implement an unsafe approximation.

## Milestone 2 — bounded transport when supported

Validate URL, resolve/pin allowed address, connect with original-host TLS validation, bound redirects/time/bytes, parse expected metadata only.

## Milestone 3 — malicious fixture coverage

Prove private targets, rebinding/unsafe redirects, oversized responses, invalid metadata, and timeouts fail closed; prove a valid public fixture only if the runtime can support it.

# Failure / recovery cases to implement

```text
private/special-use resolution
DNS rebinding/redirect to private target
invalid TLS/hostname semantics
oversized response
timeout
invalid metadata
```

# Tests

Use deterministic fixtures; do not depend on arbitrary public internet hosts in normal CI.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm check
```

# Documentation impact

Document either the supported safe CIMD path or the intentional fail-closed decision + DCR fallback.

# Acceptance criteria

- [ ] CIMD network capability is researched against pinned Cloudflare behavior;
- [ ] unsafe/private targets fail closed;
- [ ] address validation cannot be bypassed by redirects/rebinding under the chosen mechanism;
- [ ] TLS hostname verification is preserved;
- [ ] metadata retrieval is bounded and redacted;
- [ ] if safe transport is impossible, fail-closed behavior remains and is explicitly documented;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when VibeEasy has either a proven safe CIMD transport or a proven reason to remain fail-closed.

# Non-goals

```text
- No custom general HTTP proxy.
- No DCR changes.
- No vendor-specific auth fork.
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
