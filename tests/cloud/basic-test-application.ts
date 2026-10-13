import { basicTestApplication } from "../../apps/platform/tests/support/basic-application.js";
import type { CloudMcpClient } from "./mcp.js";

/** Author a small observation/recovery test app through the real existing-Project API.
 * Published Basic's untouched baseline has its own dedicated acceptance journey.
 * Callers register Project ownership before invoking any mutation here.
 */
export async function prepareBasicTestApplication(
  client: CloudMcpClient,
  projectId: string,
) {
  await client.callTool("projects.database.enable", { project_id: projectId });
  const files = {
    "src/App.tsx": basicTestApplication["src/client/App.tsx"],
    "src/client/App.tsx": 'export { App } from "../App";\n',
    "src/server/index.ts": basicTestApplication["src/server/index.ts"],
    "wrangler.jsonc": basicTestApplication["wrangler.jsonc"],
    "migrations/0000_notes.sql":
      basicTestApplication["migrations/0000_notes.sql"],
  };
  for (const [path, content] of Object.entries(files)) {
    await client.callTool("workspace.write", {
      project_id: projectId,
      path,
      content,
    });
  }
  const result = await client.callTool("workspace.exec", {
    project_id: projectId,
    argv: [
      "sh",
      "-c",
      "git add . && git -c user.name=Fixture -c user.email=fixture@example.invalid commit -m 'Author recovery test application'",
    ],
  });
  if (result.exit_code !== 0 || result.execution_outcome !== "completed")
    throw new Error(
      "FIXTURE: test application commit did not complete; inspect before retry",
    );
  await client.callTool("workspace.ensure", {
    start_development_process: true,
    project_id: projectId,
  });
}
