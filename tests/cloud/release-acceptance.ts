import { ErrorCodeSchema, formatDeploymentId } from "@vibeeasy/contracts";
import { expect } from "vitest";
import type { CloudAcceptanceWorld } from "./fixtures.js";
import type { OptionalDatabaseFixture } from "./providers/optional-database.js";
import type { ProductionReleaseFixture } from "./providers/production-release.js";

const releaseMs = 600_000;
export function failureEvidence(error: unknown) {
  if (!(error instanceof Error)) return { kind: "unknown" };
  const code = (error.message.match(/[a-z]+\.[a-z_.]+/g) ?? []).find(
    (value) => ErrorCodeSchema.safeParse(value).success,
  );
  const location = error.stack?.match(
    /(?:optional-database|app-authentication|basic-template|website-template|game-template|source-integrity)\.cloud\.test\.ts:\d+:\d+/,
  )?.[0];
  const providerRead =
    /^PROVIDER_ASSERTION: GET (transport outcome unknown|HTTP [0-9]{3})$/.test(
      error.message,
    )
      ? error.message
      : undefined;
  const cause = error.cause as { code?: unknown } | undefined;
  const transport = [
    "EADDRNOTAVAIL",
    "ECONNRESET",
    "ETIMEDOUT",
    "ENOTFOUND",
  ].find((value) => cause?.code === value);
  const errorId = error.message.match(
    /error_id[^a-f0-9]+([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/,
  )?.[1];
  return {
    kind: error.name,
    code,
    location,
    providerRead,
    transport,
    errorId,
  };
}

export async function cleanupAcceptance(
  world: CloudAcceptanceWorld,
  release: ProductionReleaseFixture,
  projects: { id: string; internalId: string }[],
  creationUnknown: boolean,
  catalog?: OptionalDatabaseFixture,
): Promise<unknown[]> {
  const failures: unknown[] = [];
  const attempt = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch {
      failures.push(
        new Error("CLEANUP: release acceptance ownership unresolved"),
      );
    }
  };
  await attempt(() => world.browser.close());
  for (const project of projects)
    await attempt(async () => {
      const inventory = await release.inventory(project.internalId);
      for (const deployment of inventory.releases) {
        await expect
          .poll(
            async () =>
              (await release.execution(deployment.id))?.status ?? "absent",
            { timeout: releaseMs, interval: 1000 },
          )
          .toMatch(/^(complete|errored|terminated|absent)$/);
        // A terminal Workflow can leave an unknown provider outcome. Keep the
        // authenticated fixture client alive for canonical inspect-first
        // cancellation; never rewrite status or replay the failed phase.
        if (
          world.client &&
          ["building", "deploying", "reconciling"].includes(deployment.status)
        )
          await world.client.callTool("deployments.cancel", {
            project_id: project.id,
            deployment_id: formatDeploymentId(deployment.id),
          });
      }
      await world.cloudflare.cleanup(project.internalId);
      await world.postgres.cleanup({ projectId: project.internalId });
    });
  await attempt(async () => {
    await world.client?.close();
  });
  if (creationUnknown)
    failures.push(
      new Error("CLEANUP: Project creation unknown; owner retained"),
    );
  if (!failures.length) {
    if (catalog) await attempt(() => catalog.cleanup());
    await attempt(() =>
      world.postgres.cleanup({
        workspaceId: world.workspaceId,
        userEmail: world.userEmail,
      }),
    );
  }
  await attempt(() => world.postgres.close());
  await attempt(() => release.close());
  console.info(
    "RELEASE_ACCEPTANCE_CLEANUP",
    JSON.stringify({
      runId: world.runId,
      verified: !failures.length,
      failures: failures.length,
    }),
  );
  return failures;
}
