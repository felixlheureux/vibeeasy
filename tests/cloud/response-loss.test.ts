import { describe, expect, it, vi } from "vitest";
import { ToolResponseLoss } from "./response-loss.js";

const call = (name: string) => ({
  method: "POST",
  body: JSON.stringify({ method: "tools/call", params: { name } }),
});

describe("cloud response-loss fault boundary", () => {
  it("finishes the actual side effect but withholds its HTTP result from the SDK without replay", async () => {
    let effects = 0;
    const upstream = vi.fn<typeof fetch>(async () => {
      effects++;
      return Response.json({
        jsonrpc: "2.0",
        id: 1,
        result: { checkpointed: true },
      });
    });
    const fault = new ToolResponseLoss(upstream);
    fault.arm("workspace.checkpoint");
    await expect(
      fault.fetch("https://fixture.invalid/mcp", call("workspace.checkpoint")),
    ).rejects.toThrow("acceptance_response_lost");
    expect(effects).toBe(1);
    expect(fault.requests).toBe(1);
    expect(upstream).toHaveBeenCalledOnce();
    expect(
      (
        await fault.fetch(
          "https://fixture.invalid/mcp",
          call("production.inspect"),
        )
      ).ok,
    ).toBe(true);
    expect(fault.requests).toBe(1);
  });

  it("leaves initialization and unauthorized responses intact and faults only the accepted targeted result", async () => {
    const upstream = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: {} }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ result: {} }));
    const fault = new ToolResponseLoss(upstream);
    fault.arm("deployments.retry");
    expect(
      (
        await fault.fetch("https://fixture.invalid/mcp", {
          method: "POST",
          body: JSON.stringify({ method: "initialize" }),
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await fault.fetch(
          "https://fixture.invalid/mcp",
          call("deployments.retry"),
        )
      ).status,
    ).toBe(401);
    await expect(
      fault.fetch("https://fixture.invalid/mcp", call("deployments.retry")),
    ).rejects.toThrow("acceptance_response_lost");
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it("bounds response draining and cancels an oversized response", async () => {
    const cancel = vi.fn();
    const fault = new ToolResponseLoss(
      vi.fn<typeof fetch>(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new Uint8Array(128 * 1024 + 1));
              },
              cancel,
            }),
          ),
      ),
    );
    fault.arm("workspace.checkpoint");
    await expect(
      fault.fetch("https://fixture.invalid/mcp", call("workspace.checkpoint")),
    ).rejects.toThrow("drain bound");
    expect(cancel).toHaveBeenCalledOnce();
  });
});
