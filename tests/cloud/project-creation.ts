import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  type ControlPanelCreateProjectInput,
  ProjectResourceSchema,
} from "@vibeeasy/contracts";

/** Human-session setup, deliberately separate from the bearer MCP developer client.
 * A lost response is not replayed; callers retain their existing owned cleanup/inspection.
 */
export async function createDashboardProject(
  platformUrl: string,
  sessionCookie: string,
  input: Pick<ControlPanelCreateProjectInput, "name"> &
    Partial<Omit<ControlPanelCreateProjectInput, "name">>,
) {
  const template = input.template ?? "app";
  const response = await fetch(
    new URL("/v1/control-panel/projects", platformUrl),
    {
      method: "POST",
      headers: {
        Cookie: sessionCookie,
        Origin: new URL(platformUrl).origin,
        "Sec-Fetch-Site": "same-origin",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: input.name,
        template,
        database_enabled: input.database_enabled ?? template === "app",
      }),
      redirect: "manual",
      signal: AbortSignal.timeout(
        DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
      ),
    },
  );
  if (response.status !== 201) {
    await response.body?.cancel();
    throw new Error(
      `PRODUCT: dashboard Project creation failed (HTTP ${response.status}); inspect before retry`,
    );
  }
  return ProjectResourceSchema.parse(await response.json());
}
