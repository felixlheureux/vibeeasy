# Task 324 selected test-file inventory

Captured from the one passing uncached `corepack pnpm check --summarize` run on `6921350c0f7fda2c2fa6b4573a75bb8aa6f8cb68` (2026-10-16). Each row is an actual Vitest selected file and executed case count. Paths are relative to the owner directory. This is the ordinary gate only; explicit native/provider/cloud lanes are listed in the task record. Website uses Node test files and is listed separately.

## `@vibeeasy/contracts:test` — `packages/contracts`

8 files, 55 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/errors.test.ts` | 16 |
| `tests/manifest.test.ts` | 15 |
| `tests/ids.test.ts` | 3 |
| `tests/deployments.test.ts` | 3 |
| `tests/projects.test.ts` | 4 |
| `src/workspace.test.ts` | 6 |
| `src/auth.test.ts` | 4 |
| `tests/production.test.ts` | 4 |

## `//:test:starter` — `templates/app` / `client`

4 files, 17 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/client/notes.test.tsx` | 3 |
| `tests/client/auth.test.tsx` | 4 |
| `tests/client/api-client.test.ts` | 9 |
| `tests/client/signup-closed.test.tsx` | 1 |

## `//:test:starter` — `templates/app` / `worker`

4 files, 26 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/worker/notes.runtime.test.ts` | 4 |
| `tests/worker/auth.runtime.test.ts` | 11 |
| `tests/worker/signup-closed.runtime.test.ts` | 1 |
| `tests/worker/local-auth.runtime.test.ts` | 10 |

## `//:test:starter` — `templates/basic` / `node`

1 files, 1 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/node/config.unit.test.ts` | 1 |

## `//:test:starter` — `templates/basic` / `client`

1 files, 2 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/client/converter.test.tsx` | 2 |

## `//:test:starter` — `templates/basic` / `worker`

1 files, 12 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/worker/server.runtime.test.ts` | 12 |

## `//:test:starter` — `templates/game` / `node`

2 files, 6 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/node/config.unit.test.ts` | 1 |
| `tests/node/rules.unit.test.ts` | 5 |

## `//:test:starter` — `templates/game` / `worker`

1 files, 2 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/worker/server.runtime.test.ts` | 2 |

## `@vibeeasy/config:test` — `packages/config`

9 files, 38 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/contract.test.ts` | 3 |
| `tests/policy.test.ts` | 8 |
| `tests/projections.test.ts` | 12 |
| `tests/workflows.test.ts` | 2 |
| `tests/project-sandbox.test.ts` | 3 |
| `tests/environments.test.ts` | 5 |
| `tests/dashboard-development.test.ts` | 2 |
| `tests/dashboard-sentry.test.ts` | 2 |
| `tests/production-routing.test.ts` | 1 |

## `@vibeeasy/db:test` — `packages/db`

2 files, 5 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/client.test.ts` | 1 |
| `tests/owned-client.test.ts` | 4 |

## `@vibeeasy/dispatch:test` — `apps/dispatch`

1 files, 24 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/index.test.ts` | 24 |

## `@vibeeasy/control-panel:test` — `apps/control-panel` / `ui`

18 files, 244 cases.

| Selected file | Cases |
| --- | ---: |
| `src/features/projects/projects.test.tsx` | 15 |
| `src/features/project-creation/new-project-page.test.tsx` | 35 |
| `src/app/app.test.tsx` | 29 |
| `src/features/deployments/deployments.test.tsx` | 40 |
| `src/features/account/security-page.test.tsx` | 13 |
| `src/features/projects/overview.test.tsx` | 21 |
| `src/features/getting-started/guide.test.tsx` | 6 |
| `src/features/projects/settings.test.tsx` | 18 |
| `src/features/getting-started/new-project-agent-setup.test.tsx` | 4 |
| `src/features/projects/first-project-routing.test.tsx` | 14 |
| `src/features/getting-started/project-agent-setup.test.tsx` | 3 |
| `src/features/projects/code.test.tsx` | 3 |
| `src/features/projects/components/source-download.test.tsx` | 12 |
| `src/features/projects/components/read-error.test.tsx` | 7 |
| `src/lib/errors/report.test.tsx` | 8 |
| `src/components/ui/status-badge.test.tsx` | 5 |
| `src/features/deployments/queries.test.tsx` | 7 |
| `src/features/projects/queries.test.tsx` | 4 |

## `@vibeeasy/control-panel:test` — `apps/control-panel` / `worker`

6 files, 152 cases.

| Selected file | Cases |
| --- | ---: |
| `src/features/projects/source-download/archive.test.ts` | 18 |
| `test/source-download/converter.test.ts` | 34 |
| `src/lib/api/client.test.ts` | 9 |
| `src/worker.test.ts` | 84 |
| `src/features/projects/source-download/transport.test.ts` | 6 |
| `src/lib/query/isolation.test.ts` | 1 |

## `@vibeeasy/auth:test:worker` — `apps/auth`

2 files, 27 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/runtime/oauth.runtime.test.ts` | 26 |
| `tests/runtime/oauth-no-cimd.runtime.test.ts` | 1 |

## `@vibeeasy/auth:test:unit` — `apps/auth`

4 files, 30 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/sentry.test.ts` | 12 |
| `tests/auth.test.ts` | 7 |
| `tests/consent-presentation.test.ts` | 4 |
| `tests/auth-lifecycle.test.ts` | 7 |

## `@vibeeasy/platform:test:integration` — `apps/platform`

45 files, 524 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/integration/production-workflow.integration.test.ts` | 13 |
| `tests/integration/deployment-workflow.integration.test.ts` | 16 |
| `tests/integration/deployment-controls.integration.test.ts` | 32 |
| `tests/integration/mcp-contract-regression.integration.test.ts` | 27 |
| `tests/integration/git-checkpoint.integration.test.ts` | 76 |
| `tests/integration/deployment-activation.integration.test.ts` | 16 |
| `tests/integration/deployment-service.integration.test.ts` | 22 |
| `tests/integration/production-migrations.integration.test.ts` | 38 |
| `tests/integration/deployment-publisher.integration.test.ts` | 19 |
| `tests/integration/mcp-auth.integration.test.ts` | 8 |
| `tests/integration/llm-mcp-fixture.integration.test.ts` | 1 |
| `tests/integration/project-accounts-capability.integration.test.ts` | 2 |
| `tests/integration/ide-admission.integration.test.ts` | 22 |
| `tests/integration/project-entitlements.integration.test.ts` | 10 |
| `tests/integration/deployment-observation.integration.test.ts` | 8 |
| `tests/integration/production-database.integration.test.ts` | 19 |
| `tests/integration/project-admission.integration.test.ts` | 9 |
| `tests/integration/projects-naming.integration.test.ts` | 7 |
| `tests/integration/source-archive.integration.test.ts` | 8 |
| `tests/integration/production-database-binding.integration.test.ts` | 13 |
| `tests/integration/control-panel-project-creation.integration.test.ts` | 8 |
| `tests/integration/starter-retirement.integration.test.ts` | 1 |
| `tests/integration/project-creation-catalog.integration.test.ts` | 4 |
| `tests/integration/deployment-builder.integration.test.ts` | 9 |
| `tests/integration/sandbox-hydration.integration.test.ts` | 22 |
| `tests/integration/project-archival-removal.integration.test.ts` | 1 |
| `tests/integration/project-database-capability.integration.test.ts` | 1 |
| `tests/integration/project-development-state.integration.test.ts` | 1 |
| `tests/integration/cloudflare-publisher.integration.test.ts` | 5 |
| `tests/integration/projects-lifecycle.integration.test.ts` | 10 |
| `tests/integration/projects.integration.test.ts` | 9 |
| `tests/integration/cloud-fixture-cleanup.integration.test.ts` | 3 |
| `tests/integration/ide-state.integration.test.ts` | 11 |
| `tests/integration/projects-discovery.integration.test.ts` | 7 |
| `tests/integration/ide-edit.integration.test.ts` | 22 |
| `tests/integration/development-db-snapshots.integration.test.ts` | 6 |
| `tests/integration/deployments.integration.test.ts` | 1 |
| `tests/integration/mcp-instructions.integration.test.ts` | 4 |
| `tests/integration/admission-and-workspace.integration.test.ts` | 6 |
| `tests/integration/migrations.integration.test.ts` | 1 |
| `tests/integration/owned-database.integration.test.ts` | 2 |
| `tests/integration/http.integration.test.ts` | 4 |
| `tests/integration/ide-bounded-reads.integration.test.ts` | 10 |
| `tests/integration/development-source-backups.integration.test.ts` | 3 |
| `tests/integration/admission-cli.integration.test.ts` | 7 |

## `@vibeeasy/platform:test:worker` — `apps/platform`

17 files, 100 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/runtime/session-facade.runtime.test.ts` | 2 |
| `tests/runtime/http.runtime.test.ts` | 6 |
| `tests/runtime/workflow-control.runtime.test.ts` | 8 |
| `tests/runtime/project-maintenance.runtime.test.ts` | 33 |
| `tests/runtime/source-backup-receipts.runtime.test.ts` | 10 |
| `tests/runtime/source-archive.runtime.test.ts` | 3 |
| `tests/runtime/workspace-admission.runtime.test.ts` | 5 |
| `tests/runtime/source-continuity.runtime.test.ts` | 8 |
| `tests/runtime/retired-project-accounts.runtime.test.ts` | 1 |
| `tests/runtime/source-backup-gateway.runtime.test.ts` | 2 |
| `tests/runtime/retired-browser.runtime.test.ts` | 1 |
| `tests/runtime/production-routes.runtime.test.ts` | 1 |
| `tests/runtime/working-app-auth.runtime.test.ts` | 1 |
| `tests/runtime/development-db-snapshot-r2.runtime.test.ts` | 2 |
| `tests/runtime/generated-app-auth-secret.runtime.test.ts` | 2 |
| `tests/runtime/deployment-workflow-errors.runtime.test.ts` | 2 |
| `tests/app-auth/local-origin.runtime.test.ts` | 13 |

## `@vibeeasy/auth:test:integration` — `apps/auth`

2 files, 36 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/admission-lifecycle.integration.test.ts` | 28 |
| `tests/oauth-pages.integration.test.ts` | 8 |

## `@vibeeasy/platform:test:worker:cli` — `apps/platform`

1 files, 3 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/runtime-node/local-d1-export.runtime.test.ts` | 3 |

## `@vibeeasy/platform:test:unit` — `apps/platform`

57 files, 660 cases.

| Selected file | Cases |
| --- | ---: |
| `src/sandbox/local-d1.test.ts` | 5 |
| `src/mcp/tools.test.ts` | 36 |
| `src/deployments/cloudflare-health.test.ts` | 19 |
| `src/sandbox/project-sandbox.test.ts` | 36 |
| `src/projects/templates/registry.test.ts` | 9 |
| `src/deployments/cloudflare-d1.test.ts` | 28 |
| `src/observability.test.ts` | 28 |
| `src/sentry.test.ts` | 13 |
| `src/sandbox/workspace.test.ts` | 62 |
| `src/http/db-lifecycle.test.ts` | 15 |
| `src/ide/http.test.ts` | 25 |
| `src/sandbox/code-intelligence.test.ts` | 17 |
| `src/http/session-facade.test.ts` | 16 |
| `src/mcp/resource-server.test.ts` | 10 |
| `src/errors.test.ts` | 26 |
| `src/sandbox/runtime.test.ts` | 28 |
| `src/routing.test.ts` | 18 |
| `src/http/control-panel-account.test.ts` | 10 |
| `src/sandbox/source-archive.test.ts` | 12 |
| `src/sandbox/native-exec.test.ts` | 20 |
| `src/sandbox/processes-bounds.test.ts` | 19 |
| `src/mcp/model-text.test.ts` | 4 |
| `src/sandbox/semantic-diagnostics.test.ts` | 3 |
| `src/http/session-verifier.test.ts` | 8 |
| `src/development-db-snapshots/stream.test.ts` | 2 |
| `src/sandbox/native-files.test.ts` | 11 |
| `src/sandbox/native-http-response.test.ts` | 3 |
| `src/sandbox/files.test.ts` | 21 |
| `src/sandbox/development-db-snapshots.test.ts` | 11 |
| `src/sandbox/verification-image.test.ts` | 5 |
| `src/http/control-panel-identity.test.ts` | 1 |
| `src/deployments/publication-artifact.test.ts` | 5 |
| `src/ide/workspace-admission-client.test.ts` | 8 |
| `src/deployments/build-artifact.test.ts` | 15 |
| `src/sandbox/native-error.test.ts` | 4 |
| `src/sandbox/build-diagnostic.test.ts` | 4 |
| `src/sandbox/development-db-import.test.ts` | 4 |
| `src/deployments/publication.test.ts` | 3 |
| `src/env.test.ts` | 5 |
| `src/deployments/account-verifier-bindings.test.ts` | 1 |
| `src/workflows/control.test.ts` | 2 |
| `src/sandbox/semantic-synchronization.test.ts` | 3 |
| `src/sandbox/process-identity.test.ts` | 14 |
| `src/deployments/build-composition.test.ts` | 6 |
| `src/sandbox/git.test.ts` | 3 |
| `src/projects/name.test.ts` | 14 |
| `src/sandbox/native-admission.test.ts` | 1 |
| `src/deployments/migration-bundle.test.ts` | 5 |
| `src/sandbox/checkpoint-quiescence.test.ts` | 7 |
| `src/sandbox/source-hydration.test.ts` | 4 |
| `src/development-source-backups/record.test.ts` | 1 |
| `src/ide/exact-edit.test.ts` | 17 |
| `src/sandbox/semantic-locations.test.ts` | 4 |
| `src/sandbox/deadlines.test.ts` | 3 |
| `src/sandbox/semantic-outline.test.ts` | 1 |
| `src/sandbox/workspace-path.test.ts` | 2 |
| `src/sandbox/errors.test.ts` | 3 |

## `//:test:root` — `.`

36 files, 381 cases.

| Selected file | Cases |
| --- | ---: |
| `tests/admission.test.ts` | 22 |
| `tests/config/auth-oauth-generation.test.ts` | 1 |
| `tests/server-sentry-artifact.test.ts` | 1 |
| `tests/cloud/native-browser.test.ts` | 2 |
| `tests/architecture.test.ts` | 48 |
| `tests/deployment-build-tooling.test.ts` | 23 |
| `tests/config/project-sandbox-generation.test.ts` | 1 |
| `tests/local-dev-tooling.test.ts` | 5 |
| `tests/mcp-oauth-host.test.ts` | 11 |
| `tests/ax.test.ts` | 26 |
| `tests/production-migration-tooling.test.ts` | 28 |
| `tests/llm-mcp-harness.test.ts` | 14 |
| `tests/platform-observability-config.test.ts` | 1 |
| `tests/test-conventions.test.ts` | 7 |
| `tests/cloud/operator-worker.test.ts` | 27 |
| `tests/diagnose.test.ts` | 41 |
| `tests/cloud/placement.test.ts` | 14 |
| `tests/cloud/native-target.test.ts` | 7 |
| `tests/diagnose-cloudflare-adapter.test.ts` | 4 |
| `tests/cloud/response-loss.test.ts` | 3 |
| `tests/native-container-events.test.ts` | 4 |
| `tests/ui-theme.test.ts` | 2 |
| `tests/test-lanes.test.ts` | 7 |
| `tests/task-contract.test.ts` | 19 |
| `tests/native-command-result.test.ts` | 12 |
| `tests/cloud/fixtures.test.ts` | 14 |
| `tests/sandbox-version.test.ts` | 14 |
| `tests/cloud/config.test.ts` | 6 |
| `tests/cloud/native-verification.test.ts` | 1 |
| `tests/cloud/preflight.test.ts` | 6 |
| `tests/worker-source-maps.test.ts` | 2 |
| `tests/cloud/oauth-ownership.test.ts` | 1 |
| `tests/dashboard-source-maps.test.ts` | 1 |
| `tests/cloud/release-acceptance.test.ts` | 3 |
| `tests/diagnose-target.test.ts` | 2 |
| `tests/cloud/providers/edge-analytics.test.ts` | 1 |

## `vibeeasy-website` — `templates/website`

The nested `node --test tests/node/*.test.mjs` command passed `tests/node/build.test.mjs` (one file, two cases: canonical Live/SEO/Worker health and no-public-coordinate indexing).
