/** Acceptance-only transport fault: the SDK never receives the accepted result. */
export class ToolResponseLoss {
  private armed: string | null = null;
  private target: string | null = null;
  requests = 0;

  constructor(private readonly upstream: typeof fetch = fetch) {}

  arm(tool: string): void {
    if (this.armed) throw new Error("FIXTURE: response loss already armed");
    this.armed = tool;
    this.target = tool;
    this.requests = 0;
  }

  readonly fetch: typeof fetch = async (input, init) => {
    let tool: string | undefined;
    if (init?.method === "POST" && typeof init.body === "string") {
      const message = JSON.parse(init.body) as {
        method?: string;
        params?: { name?: string };
      };
      if (message.method === "tools/call") tool = message.params?.name;
    }
    if (tool && tool === this.target) this.requests++;
    const response = await this.upstream(input, init);
    if (!tool || this.armed !== tool || !response.ok) return response;
    this.armed = null;
    // Observe response completion at the fixture boundary, without parsing or
    // delivering its result. Bound the drain; no result/customer output is logged.
    const reader = response.body?.getReader();
    if (!reader) throw new Error("FIXTURE: accepted response missing body");
    let bytes = 0;
    try {
      for (;;) {
        const next = await reader.read();
        if (next.done) break;
        bytes += next.value.byteLength;
        if (bytes > 128 * 1024)
          throw new Error(
            "FIXTURE: accepted response exceeds fault drain bound",
          );
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    throw new Error("acceptance_response_lost");
  };
}
