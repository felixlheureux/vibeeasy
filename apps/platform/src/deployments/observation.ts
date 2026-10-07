import {
  DEFAULT_DEPLOYMENT_HISTORY,
  type DeploymentResource,
  type DeploymentsListResult,
  decodeDeploymentsCursor,
  deploymentStepKeys,
  encodeDeploymentsCursor,
  formatDeploymentId,
  formatProjectId,
  InspectDeploymentInputSchema,
  InspectProductionInputSchema,
  type ListDeploymentsInput,
  ListDeploymentsInputSchema,
  type ProductionResource,
  parseDeploymentId,
  productionApplicationUrl,
} from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";
import { ProjectsService } from "../projects/service.js";
import { publicDeploymentStatus } from "./public-status.js";

type ProductionRead = { kind: "production"; project_id: string };
type InspectRead = {
  kind: "inspect";
  project_id: string;
  deployment_id: string;
};
type HistoryRead = { kind: "history" } & ListDeploymentsInput;
const deploymentColumns = {
  id: schema.deployments.id,
  projectId: schema.deployments.projectId,
  status: schema.deployments.status,
  createdAt: schema.deployments.createdAt,
  startedAt: schema.deployments.startedAt,
  finishedAt: schema.deployments.finishedAt,
  cancelRequestedAt: schema.deployments.cancelRequestedAt,
};
const stepColumns = {
  deploymentId: schema.deploymentSteps.deploymentId,
  key: schema.deploymentSteps.key,
  status: schema.deploymentSteps.status,
  retrySafe: schema.deploymentSteps.retrySafe,
  restartRequestedAt: schema.deploymentSteps.restartRequestedAt,
  startedAt: schema.deploymentSteps.startedAt,
  finishedAt: schema.deploymentSteps.finishedAt,
};
type DeploymentRow = Pick<
  typeof schema.deployments.$inferSelect,
  keyof typeof deploymentColumns
>;
type ProjectRow = typeof schema.projects.$inferSelect;
type StepRow = Pick<
  typeof schema.deploymentSteps.$inferSelect,
  keyof typeof stepColumns
>;

function publicDeployment(
  row: DeploymentRow,
  project: ProjectRow,
  steps: StepRow[],
): DeploymentResource {
  const status = publicDeploymentStatus(row);
  const mapped = deploymentStepKeys.map((key) => {
    const step = steps.find((item) => item.key === key);
    const stepStatus = step?.status ?? "pending";
    return {
      key,
      status: stepStatus,
      started_at: step?.startedAt?.toISOString() ?? null,
      finished_at: step?.finishedAt?.toISOString() ?? null,
      // Never copy arbitrary stored error strings; the phase ledger owns retry safety.
      error:
        stepStatus === "failed" || stepStatus === "reconciling"
          ? {
              code: "deployment.failed" as const,
              retry:
                stepStatus === "reconciling" || step?.restartRequestedAt
                  ? ("inspect_first" as const)
                  : step?.retrySafe
                    ? ("safe" as const)
                    : ("never" as const),
            }
          : null,
    };
  });
  const uncertain =
    status === "reconciling" ||
    mapped.some(
      (step) => step.status === "running" || step.status === "reconciling",
    );
  const firstIncomplete = mapped.find(
    (step) => step.status !== "succeeded" && step.status !== "skipped",
  );
  const retryAvailable =
    status === "failed" &&
    row.id === project.desiredDeploymentId &&
    !row.cancelRequestedAt &&
    !project.archivedAt &&
    firstIncomplete?.status === "failed" &&
    firstIncomplete.error?.retry === "safe" &&
    !steps.find((step) => step.key === firstIncomplete.key)?.restartRequestedAt;
  return {
    id: formatDeploymentId(row.id),
    object: "deployment",
    project_id: formatProjectId(row.projectId),
    status,
    current: row.id === project.activeDeploymentId,
    desired: row.id === project.desiredDeploymentId,
    created_at: row.createdAt.toISOString(),
    started_at: row.startedAt?.toISOString() ?? null,
    finished_at: row.finishedAt?.toISOString() ?? null,
    cancel_requested_at: row.cancelRequestedAt?.toISOString() ?? null,
    error:
      status === "failed" || status === "reconciling"
        ? {
            code: "deployment.failed",
            retry: uncertain
              ? "inspect_first"
              : retryAvailable
                ? "safe"
                : "never",
          }
        : null,
    steps: mapped,
  };
}

export function readDeploymentObservation(
  db: Database,
  actor: Principal,
  input: ProductionRead,
  appsDomain?: string,
): Promise<ProductionResource>;
export function readDeploymentObservation(
  db: Database,
  actor: Principal,
  input: InspectRead,
  appsDomain?: string,
): Promise<DeploymentResource>;
export function readDeploymentObservation(
  db: Database,
  actor: Principal,
  input: HistoryRead,
  appsDomain?: string,
): Promise<DeploymentsListResult>;
export async function readDeploymentObservation(
  db: Database,
  actor: Principal,
  input: ProductionRead | InspectRead | HistoryRead,
  appsDomain?: string,
): Promise<ProductionResource | DeploymentResource | DeploymentsListResult> {
  const validator =
    input.kind === "history"
      ? ListDeploymentsInputSchema
      : input.kind === "inspect"
        ? InspectDeploymentInputSchema
        : InspectProductionInputSchema;
  const { kind: _kind, ...selectors } = input;
  if (!validator.safeParse(selectors).success)
    throw new VibeEasyError("request.validation_failed");
  // One read-only snapshot: authorization, pointers, rows and steps cannot describe different commits.
  return db.transaction(
    async (tx) => {
      const authorized = await new ProjectsService(tx).getAuthorizedProject(
        actor,
        input.project_id,
      );
      const [project] = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, authorized.id));
      if (!project) throw new VibeEasyError("project.not_found");
      const projectCondition = eq(schema.deployments.projectId, authorized.id);
      const createdCursor = sql<string>`to_char(${schema.deployments.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
      const columns = { ...deploymentColumns, createdCursor };
      const order = [
        desc(schema.deployments.createdAt),
        desc(schema.deployments.id),
      ];
      let rows: (DeploymentRow & { createdCursor: string })[];
      let hasMore = false;
      if (input.kind === "history") {
        const limit = input.limit ?? DEFAULT_DEPLOYMENT_HISTORY;
        const cursor = input.cursor
          ? decodeDeploymentsCursor(input.cursor)
          : null;
        if (input.cursor && (!cursor || cursor.project_id !== input.project_id))
          throw new VibeEasyError("request.validation_failed");
        const seek = cursor
          ? or(
              sql`${schema.deployments.createdAt} < ${cursor.created_at}::timestamptz`,
              and(
                sql`${schema.deployments.createdAt} = ${cursor.created_at}::timestamptz`,
                lt(schema.deployments.id, parseDeploymentId(cursor.id)),
              ),
            )
          : undefined;
        rows = await tx
          .select(columns)
          .from(schema.deployments)
          .where(and(projectCondition, seek))
          .orderBy(...order)
          .limit(limit + 1);
        hasMore = rows.length > limit;
        rows = rows.slice(0, limit);
      } else if (input.kind === "inspect") {
        rows = await tx
          .select(columns)
          .from(schema.deployments)
          .where(
            and(
              projectCondition,
              eq(schema.deployments.id, parseDeploymentId(input.deployment_id)),
            ),
          )
          .limit(1);
        if (!rows.length) throw new VibeEasyError("deployment.not_found");
      } else {
        const [latest] = await tx
          .select(columns)
          .from(schema.deployments)
          .where(projectCondition)
          .orderBy(...order)
          .limit(1);
        const ids = [
          project.activeDeploymentId,
          project.desiredDeploymentId,
          latest?.id,
        ].filter((id): id is string => !!id);
        rows = ids.length
          ? await tx
              .select(columns)
              .from(schema.deployments)
              .where(and(projectCondition, inArray(schema.deployments.id, ids)))
              .limit(3)
          : [];
        if (ids.some((id) => !rows.some((row) => row.id === id)))
          throw new VibeEasyError("deployment.failed", {
            cause: new Error("deployment_pointer_missing"),
          });
        const steps = ids.length
          ? await tx
              .select(stepColumns)
              .from(schema.deploymentSteps)
              .where(inArray(schema.deploymentSteps.deploymentId, ids))
              .limit(ids.length * deploymentStepKeys.length)
          : [];
        const find = (id: string | null | undefined) => {
          const row = rows.find((item) => item.id === id);
          return row
            ? publicDeployment(
                row,
                project,
                steps.filter((step) => step.deploymentId === row.id),
              )
            : null;
        };
        let url: string | null = null;
        if (project.activeDeploymentId) {
          try {
            url = productionApplicationUrl(
              authorized.publicId,
              appsDomain ?? "",
            );
          } catch (cause) {
            throw new VibeEasyError("deployment.failed", { cause });
          }
        }
        return {
          object: "production" as const,
          project_id: authorized.publicId,
          production_url: url,
          current: find(project.activeDeploymentId),
          desired: find(project.desiredDeploymentId),
          latest: find(latest?.id),
        };
      }
      const steps = rows.length
        ? await tx
            .select(stepColumns)
            .from(schema.deploymentSteps)
            .where(
              inArray(
                schema.deploymentSteps.deploymentId,
                rows.map((row) => row.id),
              ),
            )
            .limit(rows.length * deploymentStepKeys.length)
        : [];
      const deployments = rows.map((row) =>
        publicDeployment(
          row,
          project,
          steps.filter((step) => step.deploymentId === row.id),
        ),
      );
      if (input.kind === "inspect") {
        const deployment = deployments[0];
        if (!deployment) throw new VibeEasyError("deployment.not_found");
        return deployment;
      }
      const last = rows.at(-1);
      return {
        deployments,
        has_more: hasMore,
        next_cursor:
          hasMore && last
            ? encodeDeploymentsCursor({
                v: 1,
                project_id: authorized.publicId,
                id: formatDeploymentId(last.id),
                created_at: last.createdCursor,
              })
            : null,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
