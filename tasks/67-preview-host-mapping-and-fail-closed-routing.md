# Task 67 — Preview Host Mapping and Fail-Closed Routing

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: introduce canonical per-project preview host mapping and make platform host classification fail closed.

```text
- protocol ID/host helper + top-level platform routing
- <=3 milestones
- no cookie/bootstrap or DNS infrastructure work
- one routing/trust-boundary failure model
```

## Goal

Make each project map deterministically to `project-<public-id-payload>.<preview-base-host>` and make the platform Worker route only canonical control-plane and preview hosts while rejecting malformed, ambiguous, or unknown hosts.

## Why now / dependency

Depends on Tasks 64–66 only for current public-contract stability. Task 68 binds preview authorization to this canonical project host identity.

## Required context

Read:

```text
tasks/27-per-project-preview-origins.md
tasks/TEMPLATE.md engineering-quality gate
docs/architecture.md
docs/code-architecture.md
docs/testing.md
packages/protocol/src/ids.ts
apps/platform/src/index.ts
apps/platform/src/ide/preview-token.ts
current preview routing tests
```

## Current implementation / starting map

Inspect the current shared `SANDBOX_HOSTNAME` route and canonical public project-ID codec. Preserve existing preview proxy/token security until Task 68.

Known-good patterns:

```text
@vibeeasy/protocol owns canonical public ID parse/format
platform top-level Worker owns host classification
application/preview handlers receive already-parsed trusted project identity
```

## Locked decisions / invariants

```text
- hostname identity uses the canonical public project-ID payload, never internal UUID, display name, or mutable slug;
- preview host construction/parsing has one protocol-owned implementation;
- canonical DNS form is ASCII/lowercase and round-trippable;
- the project label and total hostname obey DNS length constraints;
- rename does not change preview origin;
- routing derives host from the Worker Request URL/canonical request host, not caller-supplied X-Forwarded-Host/X-Original-Host headers;
- API/control-plane hosts and preview hosts are classified explicitly;
- wrong base host, extra labels, trailing-dot aliases, malformed/unknown project payloads, and other noncanonical variants fail closed;
- no preview cookie/token can turn an unknown host into a valid preview route;
- local-development exceptions are explicit configuration, never deployed wildcard acceptance.
```

## Implementation decisions still open

```text
- exact helper names;
- exact trusted preview-base-host config name;
- narrow localhost/dev host classification strategy;
- exact public rejection status (404 preferred when avoiding host enumeration).
```

## Scope

### Expected to change

```text
packages/protocol/src/ids.ts or adjacent preview-host helper
apps/platform/src/index.ts
focused protocol/routing tests
small generated config/type projection if required
```

### Do not change in this task

```text
preview bootstrap cookies
preview token semantics
wildcard DNS/Worker Route
HMR/browser acceptance
Sandbox proxy behavior
```

## External research questions

No broad provider research is required for the core parser. If Worker request-host semantics are unclear, verify current Cloudflare Workers `Request.url`/routing behavior before choosing a header source. Do not treat proxy headers from the caller as trusted host identity.

## Engineering proof obligations

Prove:

```text
- build(parse(host)) and parse(build(project_id)) round-trip only for canonical supported hosts;
- malformed/forged forwarded-host headers cannot select another project;
- uppercase, trailing-dot, extra-label, wrong-base, invalid-ID, and overlength variants fail closed according to the chosen canonical rule;
- API/control-plane host can never fall through into preview dispatch;
- a valid preview host yields one trusted public/internal project identity through the canonical ID codec;
- local/dev exceptions are absent from deployed production classification.
```

# Implementation playbook

## Milestone 1 — canonical host build/parse helper

### Deliverable

One protocol-owned helper maps canonical public project IDs to preview hostnames and parses only exact canonical hostnames back.

### Implementation direction

Reuse the existing project-ID codec. Validate the configured base host at composition/config time rather than accepting arbitrary request-derived suffixes. Compare against the canonical re-formatted hostname so alternate textual spellings do not become aliases accidentally.

### Validate before continuing

Protocol unit/property-table tests cover round trips and the rejection matrix.

**Gate:** no routing changes until host mapping is deterministic.

## Milestone 2 — explicit top-level host classifier

### Deliverable

Platform entry routing classifies control-plane versus preview traffic before domain handlers run.

### Implementation direction

Use the canonical request URL hostname plus trusted environment config. Pass parsed project identity to preview handling; do not make downstream proxy/token code reparse arbitrary host headers independently.

### Validate before continuing

Runtime/whole-Worker tests prove API host, valid preview host, and unknown host behavior.

## Milestone 3 — routing trust-boundary regression

### Deliverable

A focused regression matrix proves spoofed forwarded headers and noncanonical host aliases cannot cross project/control-plane boundaries.

# Prohibited shortcuts specific to this task

```text
- `hostname.split(".")[0]` without canonical base-host/label-count validation;
- trusting `Host`/`X-Forwarded-Host` values passed through generated-app traffic after the routing boundary;
- parsing internal UUIDs directly from DNS labels;
- permissive suffix checks such as `.endsWith(baseHost)` without a label boundary/canonical equality check;
- treating malformed host as the API/control-plane default route.
```

# Failure / recovery cases to implement

```text
malformed project payload
wrong base host
uppercase/noncanonical/trailing-dot host
extra/missing DNS label
unknown platform host
forwarded-host spoof
local-dev host misclassification
```

# Tests

```text
canonical round-trip table
DNS label/hostname bounds
rename-independent origin
unknown/noncanonical host rejection
spoofed forwarding headers cannot change project selection
valid preview host selects exactly one project identity
control-plane host never dispatches preview
```

# Verification ladder

```bash
# focused protocol + routing tests
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

Update preview-origin architecture docs only for implemented canonical host/routing semantics.

# Acceptance criteria

- [ ] one canonical public project-ID ↔ preview-host implementation exists;
- [ ] internal UUID/display name never appears in host identity;
- [ ] malformed/unknown/alias hosts fail closed;
- [ ] control-plane and preview routing are explicitly separated;
- [ ] forwarded/untrusted headers cannot choose project identity;
- [ ] local behavior does not weaken deployed validation;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when host identity/routing is deterministic and fail-closed; do not implement bootstrap cookies or infrastructure.

# Non-goals

```text
- No wildcard DNS.
- No cookie/token redesign.
- No HMR acceptance.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- canonical host authority:
- spoof/alias rejection proof:
- local-vs-deployed host policy:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
