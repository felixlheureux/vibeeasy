import type { McpServer } from "@modelcontextprotocol/server";
import {
  type DeploymentResource,
  DeploymentResourceSchema,
  DeploymentsListResultSchema,
  InspectDeploymentInputSchema,
  InspectProductionInputSchema,
  ListDeploymentsInputSchema,
  ProductionResourceSchema,
} from "@vibeeasy/contracts";
import { modelRows } from "../mcp/model-text.js";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { DeploymentApplicationService } from "./scoped-service.js";

function releaseText(deployment: DeploymentResource): string {
  return `deployment_id: ${deployment.id}; status: ${deployment.status}; current: ${deployment.current}; desired: ${deployment.desired}; created_at: ${deployment.created_at}; error: ${deployment.error?.code ?? "none"}; retry: ${deployment.error?.retry ?? "none"}; steps: ${deployment.steps.map((step) => `${step.key}=${step.status}${step.error ? `(${step.error.code},retry=${step.error.retry})` : ""}`).join(", ")}`;
}
export function registerDeploymentsMcpTools(
  server: McpServer,
  service: DeploymentApplicationService,
  actor: Principal,
  run: McpToolRunner,
) {
  for (const action of ["retry", "cancel"] as const) {
    registerVibeEasyTool(
      server,
      run,
      {
        name: `deployments.${action}`,
        description:
          action === "retry"
            ? "Retry this release from its server-selected safe step. Unknown effects require exact inspection; superseded releases cannot retry."
            : "Request stopping future release work. In-flight effects require inspection; cancellation does not roll back production or migrations.",
        scope: "projects:write",
        consequence: "PRODUCTION_WRITE",
        retry: "durable_intent",
        bounded: true,
        inputSchema: InspectDeploymentInputSchema,
        outputSchema: DeploymentResourceSchema,
      },
      ({ project_id, deployment_id }) =>
        service[action](actor, project_id, deployment_id),
      {
        summary: (result) =>
          modelRows(
            `project_id: ${result.project_id}; ${releaseText(result)}`,
            [
              "Inspect this deployment for subsequent progress; cancellation never means rollback.",
            ],
            "Inspect this deployment for subsequent progress; cancellation never means rollback.",
          ),
      },
    );
  }
  const read = {
    scope: "projects:read",
    consequence: "READ",
    retry: "safe",
    bounded: true,
  } as const;
  registerVibeEasyTool(
    server,
    run,
    {
      ...read,
      name: "production.inspect",
      description:
        "Observe confirmed current, desired and latest releases. Queued is unpublished; no live health lookup.",
      inputSchema: InspectProductionInputSchema,
      outputSchema: ProductionResourceSchema,
    },
    ({ project_id }) => service.production(actor, project_id),
    {
      summary: (result) =>
        modelRows(
          `project_id: ${result.project_id}; production_url: ${result.production_url ?? "none"}`,
          [
            `current: ${result.current ? releaseText(result.current) : "none"}`,
            `desired: ${result.desired ? releaseText(result.desired) : "none"}`,
            `latest: ${result.latest ? releaseText(result.latest) : "none"}`,
          ],
          "Use deployments.inspect for a specific release.",
        ),
    },
  );
  registerVibeEasyTool(
    server,
    run,
    {
      ...read,
      name: "deployments.inspect",
      description:
        "Checkpoint release progress/failure and fixed steps; inspect unknown effects before retry.",
      inputSchema: InspectDeploymentInputSchema,
      outputSchema: DeploymentResourceSchema,
    },
    ({ project_id, deployment_id }) =>
      service.inspect(actor, project_id, deployment_id),
    {
      summary: (result) =>
        modelRows(
          `project_id: ${result.project_id}; ${releaseText(result)}`,
          [
            "Use production.inspect to confirm current/live production; saved/queued is not live.",
          ],
          "Use production.inspect to confirm current/live production.",
        ),
    },
  );
  registerVibeEasyTool(
    server,
    run,
    {
      ...read,
      name: "deployments.list",
      description:
        "List bounded Project release history, newest first. Keep Project unchanged when following next_cursor.",
      inputSchema: ListDeploymentsInputSchema,
      outputSchema: DeploymentsListResultSchema,
    },
    (input) => service.history(actor, input),
    {
      summary: (result) =>
        modelRows(
          `Found ${result.deployments.length} deployment(s). More results available: ${result.has_more ? "yes" : "no"}\nnext_cursor: ${result.next_cursor ?? "none"}`,
          result.deployments.map(releaseText),
          "Request a smaller limit to inspect omitted releases; next_cursor advances beyond this page.",
        ),
    },
  );
}
