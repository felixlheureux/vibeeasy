# Task 146 — Code Intelligence Cloud Acceptance

**Priority:** P0 — final Phase G acceptance

## Task-size gate

One outcome: prove the already-implemented Phase G semantic surface and Task-83 result bounds through the deployed real Cloudflare Sandbox path.

```text
- one focused real-cloud test
- existing code.* tools + Browser inspect overflow only
- no runtime/provider redesign
- no duplicate exhaustive bound testing
```

## Goal

Prove that the deployed VibeEasy path preserves semantic freshness, bounded results, and provider/path isolation for the existing `code.*` tools and Browser observation under real Cloudflare runtime conditions.

## Why now / dependency

Run after:

```text
Task 145 — semantic generation synchronization hardening
Task 83  — Browser/code result bounds
```

Deterministic unit/runtime/integration tests remain the authoritative proof for exact byte arithmetic, UTF-8 boundaries, schema validation, manifest metadata, and REST/MCP parity. This task exists only to verify that the real deployed Sandbox/Browser/provider path behaves consistently with those guarantees.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/145-code-intelligence-generation-synchronization-hardening.md
tasks/83-browser-code-result-bounds.md
docs/testing.md
tests/cloud/browser-loop.cloud.test.ts
tests/cloud/golden.cloud.test.ts
tests/cloud/mcp.ts
tests/cloud/fixtures.ts
current code.* MCP contracts
```

## Scope

Add one small cloud acceptance test, preferably:

```text
tests/cloud/code-intelligence.cloud.test.ts
```

Extend `browser-loop.cloud.test.ts` only if the Browser overflow assertion fits naturally without duplicating setup.

Do not enlarge `golden.cloud.test.ts` into a semantic stress suite.

## Cloud proof obligations

Prove through the deployed MCP → Platform Worker → Sandbox path:

```text
1. code.outline, code.definition, code.references, and code.diagnostics are exposed and callable;
2. a cross-file source edit is immediately reflected by definition/references, proving Task-145 synchronization in a real Sandbox;
3. one intentionally large outline fixture returns within policy and reports truncated=true;
4. one intentionally large reference fixture returns within policy and reports truncated=true;
5. one intentionally large diagnostic fixture returns within policy and reports truncated=true;
6. returned semantic locations/diagnostics contain no absolute Sandbox/provider paths or provider identifiers;
7. Browser observation overflow stays within configured event bounds and a stale cursor preserves truthful gap semantics.
```

Use the smallest source fixtures that reliably exceed the configured beta limits.

## Explicitly leave deterministic-only

Do **not** try to prove these in cloud:

```text
- exact UTF-8 byte-bound edge cases;
- every caller-over-max schema rejection;
- exact message-byte truncation arithmetic;
- Worker heap/memory proportionality;
- REST/MCP parity;
- normalized manifest metadata;
- every external-location normalization case;
- every stale-generation race permutation.
```

Those belong to Task 83 / Task 145 deterministic tests.

## Implementation direction

Reuse the existing cloud fixture lifecycle:

```text
OAuth
→ create personal workspace
→ projects.create
→ workspace.ensure
→ exercise code.* through MCP
→ mutate source through workspace.write/edit
→ exercise bounded semantic fixtures
→ clean resources through CloudAcceptanceWorld
```

For synchronization:

```text
file A exports a symbol
file B imports/uses it
code.definition/reference establishes baseline
workspace.edit changes A
immediately call definition/references
assert result reflects the new source generation without sleep
```

For bounds, assert only public behavior:

```text
returned item count <= configured policy
truncated === true
paths are workspace-relative
no provider/internal fields
```

For Browser overflow, generate enough observable events through normal product interactions to exceed the retained/public event limit, then query from an old cursor and assert bounded results plus `gap: true`.

Do not use provider APIs to manufacture product results.

## Prohibited shortcuts

```text
- fixed sleeps to make TypeScript synchronization pass;
- direct Sandbox/LSP calls instead of MCP product tools;
- direct Browser Run APIs instead of browser.* tools;
- testing only that code.* names appear in listTools;
- giant stress fixtures that make the cloud test slow/flaky;
- duplicating Task-83 exact byte/encoding tests in cloud;
- accepting skipped/unconfigured cloud execution as a pass.
```

## Tests / verification

```bash
corepack pnpm test:cloud
```

Run the focused cloud file directly when supported during iteration, then the canonical cloud suite.

Cloud credentials/config unavailable:

```text
report acceptance as unrun
do not mark this task complete
```

## Acceptance criteria

- [ ] all four existing semantic tools succeed through the deployed real Sandbox path;
- [ ] immediate cross-file edit → definition/references proves Task-145 synchronization without sleeps;
- [ ] outline/references/diagnostics each demonstrate one real bounded+truncated case;
- [ ] semantic public output contains no absolute/provider paths;
- [ ] Browser overflow preserves configured bounds and stale-cursor gap semantics;
- [ ] existing cloud cleanup/diagnostic behavior remains intact;
- [ ] canonical cloud suite passes.

## Stop condition

Stop after this focused deployed-path proof.

Do not add new semantic tools, provider stress testing, performance benchmarking, or duplicate deterministic coverage.

## Non-goals

```text
- No semantic performance benchmark.
- No memory benchmark.
- No completion/hover/rename.
- No production D1/deployment acceptance.
- No generic cloud semantic test framework.
```

## Completion report

Report exactly:

```text
Implemented:
Cloud semantic proof:
Cloud bound/truncation proof:
Browser overflow/gap proof:
Provider/path isolation:
Tests:
Failure diagnostics:
Deviations:
Follow-ups intentionally not done:
```
