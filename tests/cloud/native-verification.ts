import { expect } from "vitest";
import type { CloudMcpClient } from "./mcp.js";

/** One finite agent command, explicit image read, exact owned cleanup; never replay unknown exec. */
export async function verifyNativeScript(
  client: CloudMcpClient,
  projectId: string,
  script: string,
  afterImage?: (path: string) => Promise<void>,
) {
  const selection = { project_id: projectId };
  const result = await client.callTool("workspace.exec", {
    ...selection,
    argv: ["node", "--input-type=module", "-e", script],
  });
  const phase = String(result.stderr).match(
    /phase=[a-z_]+ error=[A-Za-z]+ other=[a-z0-9_.-]+ cause="[^\n]{0,2048}"/,
  )?.[0];
  expect(result, phase).toMatchObject({
    execution_outcome: "completed",
    exit_code: 0,
    command_status: "exited",
    truncated: false,
  });
  const lines = String(result.stdout).trim().split("\n");
  const path = lines.pop() ?? "";
  expect(path).toMatch(/^run-[a-zA-Z0-9]+\/result\.png$/);
  let primary: unknown;
  try {
    const image = await client.callToolResult("workspace.read_image", {
      ...selection,
      path,
    });
    expect(image.structuredContent).toMatchObject({
      path,
      mime_type: "image/png",
      width: 640,
      height: 480,
    });
    const images = image.content.filter((item) => item.type === "image");
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ mimeType: "image/png" });
    const bytes = Buffer.from((images[0] as { data: string }).data, "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(image.structuredContent).not.toHaveProperty("bytes");
    // The finite command has already settled/closed Chromium. Keep its exact
    // ephemeral image for source/artifact exclusion proof before owned cleanup.
    await afterImage?.(path);
  } catch (error) {
    primary = error;
  }
  try {
    const cleanup = await client.callTool("workspace.exec", {
      ...selection,
      argv: [
        "rm",
        "-rf",
        `/workspace/.vibeeasy/verification/${path.split("/")[0]}`,
      ],
    });
    expect(cleanup).toMatchObject({
      execution_outcome: "completed",
      exit_code: 0,
    });
  } catch (cleanup) {
    if (primary)
      throw new AggregateError(
        [primary, cleanup],
        "Native verification and owned cleanup failed",
        { cause: primary },
      );
    throw cleanup;
  }
  if (primary) throw primary;
  return lines
    .find((line) => line.startsWith("NATIVE_RESULT:"))
    ?.slice("NATIVE_RESULT:".length);
}
