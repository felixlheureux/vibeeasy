/** DO-owned sockets extend lifetime only while the authorized connection exists. */
export function bridgePreviewWebSocket(
  response: Response,
  release: () => void,
  maxFrameBytes: number,
): Response {
  const upstream = response.webSocket;
  if (response.status !== 101 || !upstream)
    throw new Error("Invalid preview upgrade");
  const pair = new WebSocketPair();
  const client = pair[0],
    server = pair[1];
  let closed = false;
  const removers: (() => void)[] = [];
  const finish = (code = 1000, reason = "") => {
    if (closed) return;
    closed = true;
    for (const remove of removers) remove();
    for (const socket of [server, upstream]) {
      try {
        socket.close(code, reason);
      } catch {
        /* Already closed. */
      }
    }
    release();
  };
  const relay = (from: WebSocket, to: WebSocket) => {
    const message = (event: MessageEvent) => {
      const data = event.data;
      if (typeof data === "string" && data.length > maxFrameBytes)
        return finish(1009);
      const bytes =
        typeof data === "string"
          ? new TextEncoder().encode(data).byteLength
          : data instanceof ArrayBuffer
            ? data.byteLength
            : Infinity;
      if (bytes > maxFrameBytes) return finish(1009);
      try {
        to.send(data);
      } catch {
        finish(1011);
      }
    };
    const close = (event: CloseEvent) => {
      const validCode =
        event.code === 1000 ||
        (event.code >= 1001 &&
          event.code <= 1014 &&
          ![1004, 1005, 1006].includes(event.code)) ||
        (event.code >= 3000 && event.code <= 4999);
      finish(
        validCode ? event.code : 1000,
        new TextEncoder().encode(event.reason ?? "").length <= 123
          ? event.reason
          : "",
      );
    };
    const error = () => finish(1011);
    from.addEventListener("message", message);
    from.addEventListener("close", close);
    from.addEventListener("error", error);
    removers.push(() => {
      from.removeEventListener("message", message);
      from.removeEventListener("close", close);
      from.removeEventListener("error", error);
    });
  };
  try {
    upstream.binaryType = server.binaryType = "arraybuffer";
    relay(server, upstream);
    relay(upstream, server);
    upstream.accept();
    server.accept();
    return new Response(null, {
      status: 101,
      headers: response.headers,
      webSocket: client,
    });
  } catch (error) {
    finish(1011);
    throw error;
  }
}
