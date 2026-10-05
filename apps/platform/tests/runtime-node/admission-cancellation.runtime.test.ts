import { readFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { URL } from "node:url";
import { build } from "esbuild";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { LeaseState } from "../../src/sandbox/coordinator-lease.js";

let mf: Miniflare;
let origin: string;
beforeAll(async () => {
  const config = JSON.parse(
    await readFile(new URL("../../wrangler.jsonc", import.meta.url), "utf8"),
  );
  const bundle = await build({
    entryPoints: [
      new URL("../runtime/admission-worker.ts", import.meta.url).pathname,
    ],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    conditions: ["workerd", "worker", "browser"],
    external: ["node:*", "cloudflare:*"],
  });
  const output = bundle.outputFiles[0];
  if (!output) throw new Error("Missing admission fixture bundle");
  mf = new Miniflare({
    workers: [
      {
        dev: {
          unsafeDirectSockets: [{ host: "127.0.0.1", port: 0, proxy: false }],
        },
        config: {
          name: "admission-fixture",
          compatibilityDate: config.compatibility_date,
          compatibilityFlags: config.compatibility_flags,
          exports: {
            ProjectCoordinator: { type: "durable-object", storage: "sqlite" },
            SettlementRunner: { type: "durable-object", storage: "sqlite" },
            SettlementReceiver: { type: "durable-object", storage: "sqlite" },
          },
          manifest: {
            mainModule: "index.js",
            modules: { "index.js": { type: "esm", contents: output.text } },
          },
          env: {
            PROJECT_COORDINATOR: {
              type: "durable-object",
              worker: "admission-fixture",
              exportName: "ProjectCoordinator",
            },
            SETTLEMENT_RUNNER: {
              type: "durable-object",
              worker: "admission-fixture",
              exportName: "SettlementRunner",
            },
            SETTLEMENT_RECEIVER: {
              type: "durable-object",
              worker: "admission-fixture",
              exportName: "SettlementReceiver",
            },
          },
        },
      },
    ],
  });
  try {
    await mf.ready;
    origin = (await mf.unsafeGetDirectURL("admission-fixture")).origin;
  } catch (error) {
    await mf.dispose();
    throw error;
  }
});
afterAll(async () => {
  await mf?.dispose();
});

async function json(path: string): Promise<unknown> {
  const response = await fetch(`${origin}${path}`);
  if (!response.ok) throw new Error(`Fixture HTTP ${response.status}`);
  return response.json();
}
async function state(id: string): Promise<LeaseState> {
  return (await json(`/__test/state?id=${id}`)) as LeaseState;
}

it.each(["http", "mcp"])(
  "removes a disconnected waiting %s request before it can execute",
  async (transport) => {
    const id = crypto.randomUUID();
    const holder = (await json(`/__test/holder?id=${id}`)) as {
      status: string;
      token: string;
    };
    expect(holder.status).toBe("acquired");
    const isMcp = transport === "mcp";
    const request = httpRequest(
      `${origin}/__test/admission?id=${id}&transport=${transport}`,
      {
        method: isMcp ? "POST" : "GET",
        ...(isMcp
          ? {
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream",
                "MCP-Protocol-Version": "2025-11-25",
              },
            }
          : {}),
      },
    );
    const closed = new Promise<void>((resolve) => {
      request.once("close", resolve);
    });
    request.on("error", () => {});
    request.on("response", (response) => response.resume());
    request.end(
      isMcp
        ? JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "fixture.wait", arguments: {} },
          })
        : undefined,
    );
    try {
      await vi.waitFor(async () => {
        expect((await state(id)).waiters).toHaveLength(1);
      });
      const queued = (await state(id)).waiters[0];
      if (!request.socket) throw new Error("Fixture socket missing");
      request.socket.resetAndDestroy();
      await closed;
      await vi.waitFor(async () => {
        const observed = await state(id);
        expect(observed.waiters).toHaveLength(0);
        expect(
          observed.cancelledTickets?.map((entry) => entry.ticket),
        ).toContain(queued?.ticket);
        expect(observed.active?.token).toBe(holder.token);
      });
      await json(`/__test/release?id=${id}&token=${holder.token}`);
      const later = await fetch(
        `${origin}/__test/admission?id=${id}&transport=http`,
      );
      expect(await later.text()).toBe("executed");
      const observed = await state(id);
      expect(observed.currentEpoch).toBe(2);
      expect(observed.active).toBeNull();
      expect(observed.waiters).toHaveLength(0);
    } finally {
      request.destroy();
      await closed;
      await json(`/__test/release?id=${id}&token=${holder.token}`);
    }
  },
);

it.each(["succeeded", "failed", "unknown"])(
  "preserves admitted DO RPC settlement after disconnect: %s",
  async (mode) => {
    const id = crypto.randomUUID();
    const request = httpRequest(
      `${origin}/__test/settlement?id=${id}&mode=${mode}`,
    );
    const closed = new Promise<void>((resolve) =>
      request.once("close", resolve),
    );
    request.on("error", () => {});
    request.on("response", (response) => response.resume());
    request.end();
    const inspect = () =>
      json(`/__test/settlement-state?id=${id}`) as Promise<{
        pending: boolean;
        outcome?: string;
        effects: Record<string, { token: string; kind: string }>;
      }>;
    try {
      await vi.waitFor(async () => {
        const observed = await inspect();
        expect(observed.pending).toBe(true);
        expect(Object.values(observed.effects)).toHaveLength(1);
      });
      const admitted = await state(id);
      expect(admitted.active).not.toBeNull();
      if (!request.socket) throw new Error("Fixture socket missing");
      request.socket.resetAndDestroy();
      await closed;
      expect(
        await json(
          `/__test/settlement-finish?id=${id}&unknown=${mode === "unknown"}`,
        ),
      ).toBe(true);
      await vi.waitFor(async () =>
        expect((await inspect()).outcome).toBe(mode),
      );
      const observed = await inspect();
      expect(observed.pending).toBe(false);
      const final = await state(id);
      if (mode === "unknown") {
        expect(final.active?.token).toBe(admitted.active?.token);
        expect(Object.values(observed.effects)).toEqual([
          { token: admitted.active?.token, kind: "durable" },
        ]);
        expect(
          await json(
            `/__test/release?id=${id}&token=${admitted.active?.token}`,
          ),
        ).toBe(false);
      } else {
        expect(final.active).toBeNull();
        expect(observed.effects).toEqual({});
        expect(final.needsRecycle).toBe(false);
      }
    } finally {
      request.destroy();
      await closed;
      await json(`/__test/settlement-finish?id=${id}&unknown=true`);
    }
  },
);
