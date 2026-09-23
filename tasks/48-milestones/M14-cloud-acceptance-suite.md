# Milestone 14: Real-Cloud Acceptance Suite Execution

## Status
**Pending**

## Objective
Verify the end-to-end distributed system against real Cloudflare, Neon PostgreSQL, and GitHub services using the safe cloud acceptance harness.

## Prerequisites
- Milestones 00 through 13 must be completed.
- Target environment must have `destructiveTestsAllowed: true` (e.g. `preview` or `dev`).
- Preflight checks pass via `tests/cloud/preflight.ts`.

## Execution Commands
```bash
# 1. Run preflight check
corepack pnpm cloud:preflight --env=preview

# 2. Run cloud acceptance test suite
corepack pnpm test:cloud --env=preview
```

## Key Tests in Suite
- `tests/cloud/auth-boundary.cloud.test.ts`: Verifies `/ready`, OAuth rejection on platform, and session façade.
- `tests/cloud/lifecycle.cloud.test.ts`: Complete app lifecycle from creation through workspace editing and preview.
- `tests/cloud/mcp.cloud.test.ts`: MCP agent connection, tool calls, and execution within deadline limits.
