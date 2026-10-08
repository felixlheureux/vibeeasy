import { createDatabaseScope } from "../database-scope.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { requestTelemetry } from "../observability.js";
import { getProjectSandbox } from "../sandbox/runtime.js";
import { CloudflareAccountRuntime } from "./cloudflare-runtime.js";
import { ProjectAccountsService } from "./service.js";
import { AuthorizedAccountTargets } from "./targets.js";

export function createProjectAccountsService(
  env: Env,
  signal: AbortSignal,
  retain: (pending: Promise<void>) => void,
) {
  const runtime = getRuntimeConfig(env);
  return new ProjectAccountsService(
    new AuthorizedAccountTargets(
      createDatabaseScope(env),
      getQuotaPolicy(env).projects,
      new CloudflareAccountRuntime(
        env.VIBEEASY_APP_AUTH_ROOT_SECRET ?? "",
        (id) => getProjectSandbox(env, id),
        env.DISPATCHER,
        {
          baseHost: env.PREVIEW_BASE_HOST ?? "",
          prefix: env.PREVIEW_HOST_PREFIX,
        },
        runtime.operations.defaultOperationTimeoutMs,
      ),
      {
        accountId: env.CLOUDFLARE_ACCOUNT_ID,
        namespace: env.VIBEEASY_DISPATCH_NAMESPACE ?? "",
        appsDomain: env.VIBEEASY_APPS_DOMAIN,
      },
    ),
    createWorkspaceCoordinator(
      env.PROJECT_COORDINATOR,
      runtime.coordinator,
      signal,
      retain,
    ),
    signal,
    (phase, error, projectId) => {
      const classified =
        error instanceof Error &&
        /^accounts_response_(?:http_[0-9]{3}|content_type|decode|schema)$/.test(
          error.message,
        )
          ? error.message
          : `accounts_${phase}_failed`;
      requestTelemetry(env)
        .child({ project_id: projectId })
        .capture(
          new VibeEasyError("workspace.unavailable", {
            cause: new Error(classified),
            diagnostic: { phase: `project_accounts.${phase}` },
          }),
        );
    },
  );
}
