import { once } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  createMessageConnection,
  StreamMessageReader,
  StreamMessageWriter,
} from "vscode-jsonrpc/node";
import { BoundedFrameStream } from "../../semantic/byte-admission.mts";

const frame = (message: object) => {
  const body = Buffer.from(JSON.stringify(message));
  return Buffer.concat([
    Buffer.from(`Content-Length: ${body.length}\r\n\r\n`),
    body,
  ]);
};

function transport() {
  const input = new PassThrough();
  const output = new PassThrough();
  const admitted = new BoundedFrameStream();
  input.pipe(admitted);
  const connection = createMessageConnection(
    new StreamMessageReader(admitted),
    new StreamMessageWriter(output),
  );
  connection.listen();
  return { input, output, admitted, connection };
}

describe("semantic stdio byte admission", () => {
  it("passes fragmented and coalesced frames to library dispatch", async () => {
    const { input, connection } = transport();
    const seen: string[] = [];
    connection.onNotification("notice", (value: string) => {
      seen.push(value);
    });
    const bytes = Buffer.concat([
      frame({ jsonrpc: "2.0", method: "notice", params: "first" }),
      frame({ jsonrpc: "2.0", method: "notice", params: "second" }),
    ]);
    input.write(bytes.subarray(0, 3));
    input.write(bytes.subarray(3, 29));
    input.write(bytes.subarray(29));
    await expect.poll(() => seen).toEqual(["first", "second"]);
    connection.dispose();
  });

  it("uses library request dispatch for server configuration", async () => {
    const { input, output, connection } = transport();
    connection.onRequest("workspace/configuration", () => []);
    let reply = "";
    output.on("data", (chunk: Buffer) => {
      reply += chunk.toString();
    });
    input.write(
      frame({
        jsonrpc: "2.0",
        id: 7,
        method: "workspace/configuration",
        params: {},
      }),
    );
    await expect.poll(() => reply).toContain('"result":[]');
    expect(reply).toContain('"id":7');
    connection.dispose();
  });

  it("reports malformed JSON through the library reader", async () => {
    const { input, connection } = transport();
    const error = new Promise<Error>((resolve) =>
      connection.onError(([cause]) => resolve(cause)),
    );
    input.write(Buffer.from("Content-Length: 1\r\n\r\n{"));
    await expect(error).resolves.toBeInstanceOf(Error);
    connection.dispose();
  });

  it.each([
    [
      "oversized header",
      Buffer.from(`X: ${"x".repeat(8192)}\r\n`),
      "language_server_output_limit",
    ],
    [
      "oversized declared body",
      Buffer.from("Content-Length: 8388608\r\n\r\n"),
      "language_server_frame_invalid",
    ],
    [
      "invalid length",
      Buffer.from("Content-Length: nope\r\n\r\n"),
      "language_server_frame_invalid",
    ],
    [
      "duplicate lengths",
      Buffer.from("Content-Length: 1\r\nContent-Length: 8388608\r\n\r\n"),
      "language_server_frame_invalid",
    ],
  ])(
    "rejects %s before the reader buffers it",
    async (_name, bytes, reason) => {
      const { input, admitted, connection } = transport();
      const error = once(admitted, "error");
      input.write(bytes);
      await expect(error).resolves.toEqual([
        expect.objectContaining({ message: reason }),
      ]);
      connection.dispose();
    },
  );

  it("rejects an incomplete body on EOF", async () => {
    const { input, admitted, connection } = transport();
    const error = once(admitted, "error");
    input.end(Buffer.from("Content-Length: 100\r\n\r\n{"));
    await expect(error).resolves.toEqual([
      expect.objectContaining({ message: "language_server_frame_invalid" }),
    ]);
    connection.dispose();
  });
});
