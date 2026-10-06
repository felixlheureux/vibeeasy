import { createHash } from "node:crypto";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { publicError } from "../errors.js";
import { CloudflareD1 } from "./cloudflare-d1.js";
import {
  productionD1Name,
  providerProjectToken,
} from "./production-database.js";

const accountId = "1".repeat(32);
const apiToken = "private-d1-token";
const id = "a82385d1-0c34-4f04-a7de-3838ae1d3b74";
const signal = () =>
  AbortSignal.timeout(
    DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
  );
const body = (result: unknown) => Response.json({ success: true, result });
const details = {
  uuid: id,
  name: "claimed",
  jurisdiction: null,
  read_replication: { mode: "disabled" },
  version: "production",
};

describe("D1 control-plane framing and error normalization", () => {
  it("encodes exactly the first 100 hash bits of the canonical Project ID", async () => {
    const project = parseProjectId(
      formatProjectId("01995b6f-0000-7000-8000-000000000001"),
    );
    const hash = createHash("sha256")
      .update(formatProjectId(project))
      .digest("hex");
    let value = BigInt(`0x${hash}`) >> 156n;
    let expected = "";
    const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
    for (let i = 0; i < 20; i++) {
      expected = alphabet[Number(value & 31n)] + expected;
      value >>= 5n;
    }
    expect(await providerProjectToken(project)).toBe(expected);
    expect(await productionD1Name(project, "prd")).toBe(
      `projdb-${expected}-prd`,
    );
  });

  it("filters search results exactly, paginates to exhaustion and validates GET configuration", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        body(
          Array.from({ length: 10 }, (_, index) => ({
            uuid: id,
            name: `claimed-${index}`,
          })),
        ),
      )
      .mockResolvedValueOnce(body([{ uuid: id, name: "claimed" }]))
      .mockResolvedValueOnce(body(details));
    const provider = new CloudflareD1({ accountId, apiToken }, fetcher);
    expect(await provider.list("claimed", signal())).toEqual([
      { id, name: "claimed" },
    ]);
    expect(
      new URL(String(fetcher.mock.calls[1]?.[0])).searchParams.get("page"),
    ).toBe("2");
    expect(await provider.get(id, signal())).toEqual({
      id,
      name: "claimed",
      jurisdiction: "none",
      readReplication: "disabled",
    });
  });

  it("refuses incomplete inventory, malformed configuration and legacy database versions", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        body(Array.from({ length: 10 }, () => ({ uuid: id, name: "similar" }))),
      );
    const provider = new CloudflareD1({ accountId, apiToken }, fetcher);
    await expect(provider.list("claimed", signal())).rejects.toThrow(
      "The deployment could not be completed.",
    );
    expect(fetcher).toHaveBeenCalledTimes(10);
    for (const result of [
      { ...details, read_replication: undefined },
      { ...details, version: "alpha" },
      { ...details, uuid: "invalid" },
    ]) {
      fetcher.mockResolvedValueOnce(body(result));
      await expect(provider.get(id, signal())).rejects.toMatchObject({
        code: "deployment.failed",
      });
    }
  });

  it("bounds bytes before parsing and cancels the response stream", async () => {
    const cancel = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(65 * 1024));
          },
          cancel,
        }),
      ),
    );
    await expect(
      new CloudflareD1({ accountId, apiToken }, fetcher).get(id, signal()),
    ).rejects.toMatchObject({ code: "deployment.failed" });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it.each([301, 302, 307, 308, 400, 401, 403, 429, 500])(
    "normalizes HTTP %s without storing provider bodies or retrying POST",
    async (status) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(`secret ${apiToken} ${id}`, { status }),
        );
      const provider = new CloudflareD1({ accountId, apiToken }, fetcher);
      const error = await provider
        .create("claimed", signal())
        .catch((error) => error);
      expect(error.code).toBe(
        status === 429 ? "provider.rate_limited" : "deployment.failed",
      );
      expect(JSON.stringify(publicError(error))).not.toMatch(
        /private-d1-token|a82385d1/,
      );
      expect(String(error.cause)).not.toContain(apiToken);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe("manual");
      expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({
        name: "claimed",
        read_replication: { mode: "disabled" },
      });
    },
  );

  it("distinguishes a missing exact UUID from a lost or rejected response", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockRejectedValueOnce(new Error(`private ${apiToken}`));
    const provider = new CloudflareD1({ accountId, apiToken }, fetcher);
    expect(await provider.get(id, signal())).toBeNull();
    const error = await provider
      .create("claimed", signal())
      .catch((error) => error);
    expect(error.code).toBe("deployment.failed");
    expect(String(error.cause)).not.toContain(apiToken);
    expect(publicError(error).retry).toBe("inspect_first");
  });
});
