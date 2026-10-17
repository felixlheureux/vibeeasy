import { expect, it } from "vitest";
import type { CloudMcpClient } from "./mcp.js";
import { verifyNativeScript } from "./native-verification.js";

it("preserves the verification failure when exact owned cleanup also fails without replay", async () => {
  const primary = new Error("checkpoint inspection failed");
  const cleanup = new Error("workspace.recovery_required");
  const calls: string[][] = [];
  const client = {
    async callTool(_name: string, args: { argv: string[] }) {
      calls.push(args.argv);
      if (args.argv[0] === "rm") throw cleanup;
      return {
        execution_outcome: "completed",
        exit_code: 0,
        command_status: "exited",
        truncated: false,
        stdout: "run-fixture/result.png",
        stderr: "",
      };
    },
    async callToolResult() {
      return {
        structuredContent: {
          path: "run-fixture/result.png",
          mime_type: "image/png",
          width: 640,
          height: 480,
        },
        content: [
          {
            type: "image",
            mimeType: "image/png",
            data: Buffer.from("89504e470d0a1a0a", "hex").toString("base64"),
          },
        ],
      };
    },
  } as unknown as CloudMcpClient;
  const failed = verifyNativeScript(
    client,
    "owned-selector",
    "owned-script",
    async () => {
      throw primary;
    },
  );
  await expect(failed).rejects.toMatchObject({
    cause: primary,
    errors: [primary, cleanup],
  });
  expect(calls.map((argv) => argv[0])).toEqual(["node", "rm"]);
  expect(calls[1]).toEqual([
    "rm",
    "-rf",
    "/workspace/.vibeeasy/verification/run-fixture",
  ]);
});
