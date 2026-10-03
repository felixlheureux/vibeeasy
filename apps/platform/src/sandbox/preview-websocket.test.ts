import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bridgePreviewWebSocket } from "./preview-websocket.js";

class Socket extends EventTarget {
  binaryType = "";
  accept = vi.fn();
  send = vi.fn();
  close = vi.fn();
}
function fixture() {
  const upstream = new Socket(),
    server = new Socket(),
    client = new Socket();
  vi.stubGlobal(
    "WebSocketPair",
    class {
      0 = client;
      1 = server;
    },
  );
  vi.stubGlobal(
    "Response",
    class {
      constructor(
        _body: unknown,
        readonly init: unknown,
      ) {}
    },
  );
  const release = vi.fn();
  const response = bridgePreviewWebSocket(
    {
      status: 101,
      webSocket: upstream,
      headers: new Headers({ "sec-websocket-protocol": "vite-hmr" }),
    } as never,
    release,
    DEFAULT_QUOTA_POLICY.workspace.maxPreviewFrameBytes,
  );
  return { upstream, server, client, release, response };
}
afterEach(() => vi.unstubAllGlobals());
describe("preview WebSocket bridge cleanup", () => {
  it("relays text and binary once in both directions, preserves handshake headers, and releases on closure", () => {
    const f = fixture();
    expect(f.response).toMatchObject({
      init: { status: 101, webSocket: f.client },
    });
    f.server.dispatchEvent(
      new MessageEvent("message", { data: "from visitor" }),
    );
    const bytes = new Uint8Array([1, 2]).buffer;
    f.upstream.dispatchEvent(new MessageEvent("message", { data: bytes }));
    expect(f.upstream.send).toHaveBeenCalledExactlyOnceWith("from visitor");
    expect(f.server.send).toHaveBeenCalledExactlyOnceWith(bytes);
    f.server.dispatchEvent(new Event("close"));
    f.upstream.dispatchEvent(new Event("error"));
    expect(f.server.close).toHaveBeenCalledOnce();
    expect(f.upstream.close).toHaveBeenCalledOnce();
    expect(f.release).toHaveBeenCalledOnce();
    f.server.dispatchEvent(
      new MessageEvent("message", { data: "after close" }),
    );
    expect(f.upstream.send).toHaveBeenCalledOnce();
  });
  it.each(["send", "error", "oversized", "accept"])(
    "closes both ends and releases on %s failure",
    (kind) => {
      const f = fixture();
      if (kind === "send") {
        f.upstream.send.mockImplementationOnce(() => {
          throw new Error("closed");
        });
        f.server.dispatchEvent(
          new MessageEvent("message", { data: "message" }),
        );
      } else if (kind === "error") f.upstream.dispatchEvent(new Event("error"));
      else if (kind === "oversized")
        f.server.dispatchEvent(
          new MessageEvent("message", {
            data: "x".repeat(
              DEFAULT_QUOTA_POLICY.workspace.maxPreviewFrameBytes + 1,
            ),
          }),
        );
      else {
        f.upstream.accept.mockImplementationOnce(() => {
          throw new Error("accept failed");
        });
        expect(() =>
          bridgePreviewWebSocket(
            { status: 101, webSocket: f.upstream } as never,
            f.release,
            DEFAULT_QUOTA_POLICY.workspace.maxPreviewFrameBytes,
          ),
        ).toThrow("accept failed");
      }
      expect(f.upstream.close).toHaveBeenCalledOnce();
      expect(f.server.close).toHaveBeenCalledOnce();
      expect(f.release).toHaveBeenCalledOnce();
    },
  );
});
