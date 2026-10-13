import { expect } from "vitest";
import type { CloudMcpClient } from "./mcp.js";

/** One finite agent command, explicit image read, exact owned cleanup; never replay unknown exec. */
export async function verifyNativeScript(
  client: CloudMcpClient,
  projectId: string,
  script: string,
) {
  const selection = { project_id: projectId };
  const result = await client.callTool("workspace.exec", {
    ...selection,
    argv: ["node", "--input-type=module", "-e", script],
  });
  expect(result).toMatchObject({
    execution_outcome: "completed",
    exit_code: 0,
    timed_out: false,
    truncated: false,
  });
  const path = String(result.stdout).trim();
  expect(path).toMatch(/^run-[a-zA-Z0-9]+\/result\.png$/);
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
  } finally {
    const cleanup = await client.callTool("workspace.exec", {
      ...selection,
      argv: [
        "rm",
        "-rf",
        "/workspace/.vibeeasy/verification/" + path.split("/")[0],
      ],
    });
    expect(cleanup).toMatchObject({
      execution_outcome: "completed",
      exit_code: 0,
    });
  }
}
