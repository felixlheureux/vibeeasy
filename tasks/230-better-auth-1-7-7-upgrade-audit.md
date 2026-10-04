# Task 230 — Upgrade Better Auth and Re-audit ChatGPT CIMD Behavior

**Priority:** P0  
**Parent:** [229](229-chatgpt-first-class-cimd-auth.md)  
**Successor:** [231](231-worker-safe-cimd-metadata-transport.md)

## Task-size gate

One outcome: move the complete Better Auth/MCP/CIMD package family to the current stable release and establish the exact remaining ChatGPT interoperability gap from pinned source/tests before writing custom compatibility code.

Do not implement the Worker transport or hosted ChatGPT fix here.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
apps/auth/src/options.ts
→ Better Auth mcp() + cimd() configuration
→ Better Auth OAuth discovery/client resolution
→ apps/auth/src/index.ts discovery/registration forwarders
→ PostgreSQL Better Auth schema
~~~

Dependency/schema owners:

~~~text
apps/auth/package.json
pnpm-lock.yaml
apps/auth/auth-schema.config.ts
packages/db/src/schema/auth.ts
~~~

## B. Known-good repository pattern

Reuse pnpm-managed dependency updates, `auth:generate`, focused Auth unit/integration lanes, and the full deterministic repository gate. Do not patch `node_modules` or vendor-copy Better Auth.

## C. State, race, and retry model

This task introduces no provider mutation protocol. `package.json` + `pnpm-lock.yaml` are dependency authority; `packages/db/src/schema/auth.ts` is generated schema authority; exact pinned source/types are runtime behavior authority. A mixed Better Auth version family or non-idempotent schema generation is a failed task state, not something to work around.

## D. Trust and data-boundary model

Public-safe evidence includes package versions, public OAuth metadata, public ChatGPT client metadata and issue/changelog references. Never record live authorization codes, cookies, PKCE verifier, state/signed continuation, access/refresh tokens, client assertions or credentials.

## E. External guarantees vs observations

Distinguish OpenAI's documented contract, the live public ChatGPT metadata document, Better Auth release notes, exact pinned Better Auth source/types, and VibeEasy's observed HTTP 400. Do not claim an upgrade fixes an issue until pinned source/tests prove it.

## F. Configuration and constant ownership

No new runtime configuration is expected. If the upgrade changes a security/operational default, identify its existing canonical owner before accepting it. Do not add CIMD/DCR feature flags for this audit.

## G. Applicable contract/developer rules

~~~text
Dependency ownership → apps/auth/package.json + pnpm-lock.yaml → one coherent Better Auth release family
Generated Auth schema → auth:generate → reviewed stable output
OAuth discovery → Better Auth + apps/auth/src/index.ts → focused integration assertions
External research → docs/external-dependency-research.md → exact pinned-source consequences
Testing → docs/testing.md → focused Auth lanes before full pnpm check
~~~

---

## Starting state

At authoring:

~~~text
apps/auth/package.json
better-auth                     ^1.7.5
@better-auth/cimd               ^1.7.5
@better-auth/mcp                ^1.7.5
@better-auth/drizzle-adapter    ^1.7.5
auth CLI/dev dependency         ^1.7.5
~~~

Current latest stable release reviewed: **1.7.7** (2026-09-30).

Current VibeEasy CIMD behavior:

~~~text
cimd({
  fetchClientMetadataResource: failClosedCimdFetch,
  metadataProfile: "mcp-2026-07-28"
})
~~~

so discovery advertises CIMD while the transport rejects every real metadata fetch.

## External research questions

Re-check:

~~~text
Better Auth latest stable release + changelog
@better-auth/cimd source for that exact release
@better-auth/mcp / oauth-provider source for that exact release
issue #10660 ChatGPT auth-method negotiation status
current ChatGPT client.json
current OpenAI plugin auth docs
~~~

Record explicitly:

~~~text
Pinned version after upgrade:
ChatGPT singular token_endpoint_auth_method:
ChatGPT plural token_endpoint_auth_methods_supported:
Does pinned CIMD preserve singular private_key_jwt?:
Does it negotiate the plural list?:
Does private_key_jwt token verification use discovery fetchClientMetadataResource for jwks_uri?:
Does Worker redirect:error incompatibility still matter when a custom transport is injected?:
Schema delta from auth:generate:
~~~

Do not copy an old issue conclusion if current pinned source has changed.

For each material fact record:

~~~text
Dependency/capability:
Pinned version/runtime:
Official source/spec checked:
Current supported mechanism:
Task assumption still valid?: yes / partially / no
Implementation consequence:
~~~

## Goal

Upgrade the auth dependency family coherently and leave a precise source-backed handoff for Tasks 231–232.

## Why now / dependency

VibeEasy still originates from the Better Auth 1.7.5 line while ChatGPT is launch-critical. Tasks 231–232 must not implement security-sensitive transport or compatibility behavior against stale dependencies or stale assumptions. This task blocks Task 231.

## Required context

~~~text
AGENTS.md
docs/external-dependency-research.md
docs/testing.md
docs/configuration.md
tasks/229-chatgpt-first-class-cimd-auth.md
apps/auth/package.json
apps/auth/src/options.ts
apps/auth/src/cimd.ts
apps/auth/src/index.ts
apps/auth/tests/cimd*.ts
apps/auth/tests/dcr.integration.test.ts
apps/auth/auth-schema.config.ts
packages/db/src/schema/auth.ts
pnpm-lock.yaml
~~~

## Current implementation / starting map

The current code advertises CIMD through `cimd()` while `failClosedCimdFetch` rejects every real metadata fetch. Better Auth currently owns discovery, client representation and client assertion verification; VibeEasy owns the transport injection and surrounding policy.

## Locked decisions

~~~text
- CIMD stays installed and advertised
- ChatGPT remains the primary target
- do not force DCR as the fix
- do not force token_endpoint_auth_method=none
- no app-specific metadata rewrite unless Task 232 proves current stable still needs it
- all Better Auth companion packages stay on one compatible stable line
- schema changes, if any, are generated through the existing auth/db owner
~~~

## Implementation decisions still open

~~~text
- exact stable Better Auth version if newer than 1.7.7 when execution begins
- whether auth:generate changes the schema
- whether current stable already handles ChatGPT's singular/plural method metadata without a shim
- exact narrow regression additions needed to lock the pinned behavior
~~~

## Scope

This task includes the coherent Better Auth-family upgrade, lockfile/schema audit and pinned-source interoperability audit.

### Expected to change:

~~~text
apps/auth/package.json
root/package manifests if they own Better Auth tooling
pnpm-lock.yaml
generated auth schema only if current generator changes it
focused Auth tests affected by upstream behavior
task/docs notes needed to record pinned facts
~~~

### May change if required:

~~~text
root package.json if it owns a Better Auth tool version
docs/configuration.md only if a durable upstream config contract changes
~~~

### Do not change in this task:

~~~text
apps/auth/src/cimd.ts transport implementation
OAuth browser presentation
Platform MCP verifier
DCR policy except fixes strictly required by upstream upgrade compatibility
production/development deployment
~~~

# Engineering proof obligations

~~~text
Happy path
→ Auth starts/types/tests with one coherent current Better Auth version family

Protocol facts
→ CIMD discovery remains present
→ DCR registration_endpoint remains present
→ S256 remains advertised
→ private_key_jwt remains supported
→ ChatGPT-shaped CIMD metadata maps to the expected client representation
→ discovery-owned jwks_uri transport ownership is proven from pinned source/tests

Schema
→ auth:generate is stable and any delta is explained

No premature workaround
→ no Worker transport, hostname exception or auth-method rewrite is added
~~~

---

## Implementation playbook

### Milestone 1 — coherent dependency upgrade

Update the Better Auth family to the current reviewed stable release (1.7.7 at authoring), regenerate the lockfile through pnpm and run the repository's Auth schema generator.

Do not opportunistically upgrade unrelated dependencies.

### Milestone 2 — pinned-source behavior audit

Inspect the installed/pinned source, not only docs.

Add/update narrow tests that lock the facts Tasks 231–232 depend on, especially:

~~~text
CIMD discovery flag present
DCR registration_endpoint still present
S256 advertised
private_key_jwt supported by provider
CIMD singular private_key_jwt accepted/persisted in a synthetic document
discovery-owned jwks_uri uses the injected transport
~~~

If 1.7.7 already fixes plural negotiation, record it and Task 232 must not add a workaround.

### Milestone 3 — validation/handoff

Run focused Auth unit/integration tests and full deterministic check.

# Cross-cutting implementation rules

~~~text
- no node_modules/vendor patching
- no unrelated dependency upgrades
- no ChatGPT-specific bypass
- no transport implementation
- no hosted deployment
- current pinned source overrides stale task assumptions
~~~

# Failure / recovery cases to implement

~~~text
schema changes after upgrade
→ accept only explained current requirements; do not preserve obsolete compatibility fields blindly

DCR/CIMD discovery changes unexpectedly
→ diagnose pinned upstream behavior; do not hand-author metadata to mask it

issue #10660 remains open but singular private_key_jwt works
→ record that no negotiation shim is needed

issue #10660 blocks current ChatGPT metadata
→ record exact gap for Task 232; do not implement it here

auth:generate is non-idempotent
→ fail until generator/schema ownership is coherent
~~~

# Tests

Use the smallest existing Auth tests proving discovery, CIMD client resolution, DCR preservation and schema stability. Synthetic tests do not prove hosted ChatGPT interoperability.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm auth:generate
corepack pnpm check
~~~

A schema generator diff must be reviewed; do not accept unrelated schema churn blindly.

# Documentation impact

Update active docs only if the pinned upgrade changes a durable Auth/OAuth contract. Otherwise the completion report must state that no durable docs changed.

## Acceptance criteria

- [ ] Better Auth/MCP/CIMD/adapter/tooling packages use one current stable compatible line;
- [ ] lockfile contains the intended release;
- [ ] generated Auth schema is coherent and any delta is explained;
- [ ] exact current ChatGPT CIMD document is recorded safely;
- [ ] pinned-source behavior for singular/plural auth methods is known;
- [ ] pinned-source JWKS-fetch behavior is known;
- [ ] no custom transport/negotiation workaround is added prematurely;
- [ ] focused and full deterministic gates pass.

## Stop condition

Stop after the dependency family is upgraded and the remaining interoperability gap is proven from current pinned source.

Task 231 owns network transport. Task 232 owns actual ChatGPT token exchange/hosted acceptance.

# Non-goals

~~~text
- No Worker CIMD transport
- No hosted ChatGPT connection
- No private_key_jwt compatibility shim
- No Gemini certification
- No Auth UI redesign
- No deployment
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Pinned Better Auth family:
ChatGPT metadata observed:
Singular/plural auth-method behavior:
Metadata/JWKS transport ownership:
Auth schema generation result:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
