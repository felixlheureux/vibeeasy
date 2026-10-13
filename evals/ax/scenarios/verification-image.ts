import type { AxScenario } from "../types.js";

export const verificationImageScenario: AxScenario = {
  name: "ephemeral-verification-image",
  description:
    "Discover and read one existing verification image; missing output does not rerun execution or save source",
  async run(harness) {
    harness.reset();
    const { agent, runtime, projectId, metrics } = harness;
    const name = "ephemeral-verification-image";
    try {
      const discovered = (await agent.listTools()).tools.find(
        (tool) => tool.name === "workspace.read_image",
      );
      const missing = await agent.callTool("workspace.read_image", {
        project_id: projectId,
        path: "run/result.png",
      });
      // Synthetic capability result; actual raster/file safety belongs to native proof.
      runtime.verificationImage = {
        path: "run/result.png",
        mime_type: "image/png",
        width: 1,
        height: 1,
        bytes: new Uint8Array([1, 2, 3]),
      };
      const image = await agent.callTool("workspace.read_image", {
        project_id: projectId,
        path: "run/result.png",
      });
      const blocks = image.content.filter((item) => item.type === "image");
      const success =
        discovered?.annotations?.readOnlyHint === true &&
        missing.isError === true &&
        !image.isError &&
        blocks.length === 1 &&
        blocks[0]?.mimeType === "image/png" &&
        !JSON.stringify(image.structuredContent).includes("bytes") &&
        !image.content.some(
          (item) => item.type === "text" && item.text?.includes("AQID"),
        ) &&
        runtime.commandsRun.length === 0 &&
        runtime.checkpoints.length === 0;
      return metrics.finalizeScenario(name, success, {
        details: {
          missingHonest: missing.isError === true,
          imageBlocks: blocks.length,
          executionReplayed: runtime.commandsRun.length !== 0,
        },
      });
    } catch (error) {
      return metrics.finalizeScenario(name, false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
