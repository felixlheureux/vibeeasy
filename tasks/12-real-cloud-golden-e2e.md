# Task 12 — Real Cloud Golden E2E

## Goal

Create the external acceptance test that proves the core VibeEasy development loop works against real deployed infrastructure.

This task is the definition of "the core product works."

## Scope

- real-cloud E2E test harness
- Playwright configuration/dependency if needed
- root `test:cloud` script
- narrow test helpers/fixtures

Do not refactor unrelated production code unless the real E2E discovers an actual production-path bug.

## Gating

Ordinary `pnpm check` must not contact real providers.

The cloud suite may use environment gating internally, but the explicit command:

```bash
corepack pnpm test:cloud
```

must fail immediately with a clear message if required configuration is missing.

At minimum validate the presence of the configured cloud-test flag, deployed platform URL, authentication/test-user material, and any fixture/provider configuration actually required by the test.

Never report a skipped cloud suite as a passing cloud acceptance.

## Test architecture

This must be an external test against the **deployed** platform Worker.

Do not import `apps/platform/src/index.ts` and call services directly.

The path should be:

```text
test client / Playwright
→ deployed platform Worker
→ real Neon/Hyperdrive
→ real GitHub
→ real Cloudflare Sandbox
```

## Golden development loop

Prove:

1. authenticate through the real supported platform flow
2. `POST /v1/apps` creates an app
3. real managed GitHub repository exists
4. `POST /v1/apps/:id/sandbox/ensure` creates/ensures a real Sandbox
5. read canonical starter source through the API
6. load preview in Playwright
7. record dev-process identity and page instance marker
8. write a visible source change
9. verify HMR updates rendered content without replacing the dev process and without full page reconstruction if the chosen marker can prove it
10. checkpoint the workspace
11. verify `vibeeasy/dev` advanced to the checkpoint SHA in real GitHub
12. physically destroy the Sandbox compute/state
13. call ensure again
14. verify the fresh Sandbox recovers the checkpoint from GitHub
15. verify preview renders the recovered version

## Destructive recovery invariant

Once the golden loop is stable, also prove:

```text
checkpoint baseline
→ make uncheckpointed visible edit
→ verify edit is visible
→ destroy Sandbox
→ ensure fresh Sandbox
→ verify uncheckpointed edit is gone
→ baseline checkpoint is restored
```

Use a stable dedicated fixture strategy where appropriate rather than creating/deleting excessive provider resources on every assertion.

## Provider assertions

The test should distinguish product failures from provider-setup failures and emit useful diagnostics without exposing secrets.

Do not weaken repository scoping, preview auth, or Sandbox credential isolation for E2E convenience.

## `test:cloud` script

Add a dedicated root script that performs configuration preflight, then runs only the cloud suite.

Example intent:

```text
node scripts/check-cloud-test-env.mjs && vitest run <cloud suite>
```

Exact implementation is flexible.

## Acceptance criteria

- explicit cloud command fails when credentials/config are absent
- ordinary PR CI does not run destructive cloud tests
- golden loop passes against deployed infrastructure when credentials are present
- HMR is proven rather than merely page reload
- checkpoint survives physical Sandbox destruction
- uncheckpointed changes do not survive destruction

## Verification

Local/CI-safe:

```bash
corepack pnpm check
```

Configured real environment:

```bash
corepack pnpm test:cloud
```

Record the exact tested platform deployment/environment and date in `docs/status.md` after the first real passing acceptance.

## Non-goals

- No production deployment Workflow in this task.
- No fake provider implementations.
- No claim of success when the suite was skipped.
