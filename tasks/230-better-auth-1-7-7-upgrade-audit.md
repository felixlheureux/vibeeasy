# Task 230 — Upgrade Better Auth and Re-audit ChatGPT CIMD Behavior

**Priority:** P0  
**Parent:** [229](229-chatgpt-first-class-cimd-auth.md)  
**Successor:** [231](231-worker-safe-cimd-metadata-transport.md)

## Task-size gate

One outcome: move the complete Better Auth/MCP/CIMD package family to the current stable release and establish the exact remaining ChatGPT interoperability gap from pinned source/tests before writing custom compatibility code.

Do not implement the Worker transport or hosted ChatGPT fix here.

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

## Required research before editing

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

## Goal

Upgrade the auth dependency family coherently and leave a precise source-backed handoff for Tasks 231–232.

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

## Scope

Expected:

~~~text
apps/auth/package.json
root/package manifests if they own Better Auth tooling
pnpm-lock.yaml
generated auth schema only if current generator changes it
focused Auth tests affected by upstream behavior
task/docs notes needed to record pinned facts
~~~

Do not change:

~~~text
apps/auth/src/cimd.ts transport implementation
OAuth browser presentation
Platform MCP verifier
DCR policy except fixes strictly required by upstream upgrade compatibility
production/development deployment
~~~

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

## Verification

~~~bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm auth:generate
corepack pnpm check
~~~

A schema generator diff must be reviewed; do not accept unrelated schema churn blindly.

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
