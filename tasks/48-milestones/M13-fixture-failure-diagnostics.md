# Milestone 13: Fixture Failure Diagnostics & Secret Filtering

## Status
**Completed**

## Objective
When a cloud acceptance test fails, capture actionable diagnostics (metadata, failure reasons, secret-filtered tail of logs) BEFORE executing teardown of the ephemeral test resources.

## Architectural Context
- In `tests/cloud/fixtures.ts`, test fixtures clean up resources (Postgres database, GitHub repository, Cloudflare sandbox/KV) in `finally` blocks.
- If a test fails, immediate teardown destroys the evidence needed to diagnose the failure.
- Diagnostics must be safe-by-default: tokens, secrets, private keys, and passwords MUST be redacted before logging.

## Scope
1. Update `tests/cloud/fixtures.ts` cleanup / teardown logic:
   - If the test encountered an error or failed, capture:
     - Ephemeral resource IDs.
     - Final observed HTTP status or error.
     - Redacted/secret-filtered log tail from the sandbox or worker.
   - Output structured diagnostic block to stderr/stdout.
2. Only after dumping diagnostics, proceed with teardown (if `destructiveTestsAllowed === true` and cleanup is enabled).

## Target Files
- [`tests/cloud/fixtures.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/fixtures.ts)
- [`apps/platform/tests/cloud-fixtures.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/cloud-fixtures.test.ts)

## Next-Agent Instructions
1. Inspect `tests/cloud/fixtures.ts`.
2. Add secret redactor utility (filtering tokens like `ghp_*`, `cf_*`, `Bearer *`, etc.).
3. Hook diagnostics dump into failure cleanup handlers.
4. Run:
   ```bash
   corepack pnpm --filter @vibeeasy/platform test tests/cloud-fixtures.test.ts
   ```
