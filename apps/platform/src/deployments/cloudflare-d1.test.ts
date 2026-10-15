import { createHash } from "node:crypto";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { projectPrivateError, publicError } from "../errors.js";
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
  it("redacts known opaque credentials before multibyte graph/stack truncation can split them", async () => {
    const apiToken = `opaque-credential-canary-${"x".repeat(80)}`;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(
        new Error(`owned multibyte transport ${"😺".repeat(4070)} ${apiToken}`),
      );
    const error = await new CloudflareD1({ accountId, apiToken }, fetcher)
      .create("claimed", signal())
      .catch((error) => error);
    const text = JSON.stringify(projectPrivateError(error).evidence);
    expect(text).toContain("owned multibyte transport");
    expect(text).not.toContain("opaque-credential");
    expect(text).toContain("diagnostic text truncated");
  });
  it("bounds selected provider explanations and marks omitted reasons truthfully", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          errors: Array.from({ length: 6 }, (_, index) => ({
            code: 7500 + index,
            message: `owned long provider reason ${apiToken} ${"x".repeat(5000)}`,
          })),
        },
        { status: 403 },
      ),
    );
    const error = await new CloudflareD1({ accountId, apiToken }, fetcher)
      .create("claimed", signal())
      .catch((error) => error);
    const evidence = projectPrivateError(error).evidence;
    expect(JSON.stringify(evidence)).toContain(
      "owned long provider reason [REDACTED]",
    );
    expect(JSON.stringify(evidence)).toContain("diagnostic text truncated");
    expect(JSON.stringify(evidence)).toContain(
      "Additional Cloudflare error reasons omitted",
    );
    expect(JSON.stringify(evidence)).not.toContain(apiToken);
    expect(
      evidence.nodes.filter((node) => typeof node.fields?.code === "number"),
    ).toHaveLength(4);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("retains HTTP 200 and an owned explanation for invalid success-envelope framing", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ success: false, result: "RESULT_CANARY" }),
      );
    const error = await new CloudflareD1({ accountId, apiToken }, fetcher)
      .create("claimed", signal())
      .catch((error) => error);
    const evidence = projectPrivateError(error).evidence;
    expect(evidence.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            "Cloudflare D1 response envelope does not confirm success",
          ),
          fields: expect.objectContaining({
            status: 200,
            phase: "d1.response_validation",
          }),
        }),
      ]),
    );
    expect(JSON.stringify(evidence)).not.toContain("RESULT_CANARY");
    expect(JSON.stringify(evidence)).toContain("partial diagnostic graph");
  });
  it("retains nested transport evidence and redacts a known bare token without replaying create", async () => {
    const cause = Object.assign(new Error(`owned TLS failure ${apiToken}`), {
      code: "ECONNRESET",
    });
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(
        new Error("owned fetch handshake failed", { cause }),
      );
    const error = await new CloudflareD1({ accountId, apiToken }, fetcher)
      .create("claimed", signal())
      .catch((error) => error);
    const evidence = projectPrivateError(error).evidence;
    expect(evidence.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: "owned fetch handshake failed" }),
        expect.objectContaining({
          message: "owned TLS failure [REDACTED]",
          fields: expect.objectContaining({ code: "ECONNRESET" }),
        }),
      ]),
    );
    expect(JSON.stringify(evidence)).not.toContain(apiToken);
    expect(publicError(error).retry).toBe("inspect_first");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403, 429, 503])(
    "retains selected HTTP %s reason/status/Ray identity without provider payloads",
    async (status) => {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
        Response.json(
          {
            success: false,
            errors: [
              {
                code: 7500,
                message: `owned D1 permission denied ${apiToken}`,
                source: { pointer: "SOURCE_CANARY" },
                documentation_url: "URL_CANARY",
              },
            ],
            result: { sql: "SQL_CANARY", token: "RESULT_CANARY" },
          },
          { status, headers: { "cf-ray": "abcdef0123456789-AMS" } },
        ),
      );
      const error = await new CloudflareD1({ accountId, apiToken }, fetcher)
        .create("claimed", signal())
        .catch((error) => error);
      const evidence = projectPrivateError(error).evidence;
      expect(evidence.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fields: expect.objectContaining({
              status,
              provider_request_id: "abcdef0123456789-AMS",
            }),
          }),
          expect.objectContaining({
            message: "owned D1 permission denied [REDACTED]",
            fields: expect.objectContaining({ code: 7500, status }),
          }),
        ]),
      );
      expect(JSON.stringify(evidence)).not.toMatch(
        /private-d1-token|SOURCE_CANARY|URL_CANARY|SQL_CANARY|RESULT_CANARY/,
      );
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["malformed", "truncated", "oversized", "read", "cleanup"])(
    "retains HTTP status and bounded partial %s response evidence",
    async (kind) => {
      const cancel = vi.fn(() => {
        if (kind === "cleanup") throw new Error("owned response cancel failed");
      });
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          if (kind === "read")
            controller.error(new Error("owned response stream failed"));
          else if (kind === "oversized" || kind === "cleanup")
            controller.enqueue(new Uint8Array(65 * 1024));
          else {
            controller.enqueue(
              new TextEncoder().encode(
                kind === "truncated"
                  ? '{"SQL_CANARY":'
                  : "SQL_CANARY malformed",
              ),
            );
            controller.close();
          }
        },
        cancel,
      });
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(stream, { status: 503 }));
      const error = await new CloudflareD1({ accountId, apiToken }, fetcher)
        .create("claimed", signal())
        .catch((error) => error);
      const evidence = projectPrivateError(error).evidence;
      expect(evidence.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            message:
              "Cloudflare API returned HTTP 503 (request identity absent)",
            fields: expect.objectContaining({ status: 503 }),
          }),
        ]),
      );
      expect(JSON.stringify(evidence)).toContain(
        kind === "read"
          ? "owned response stream failed"
          : kind === "oversized" || kind === "cleanup"
            ? "Cloudflare response byte limit exceeded"
            : "Cloudflare response JSON is malformed",
      );
      if (kind === "cleanup")
        expect(JSON.stringify(evidence)).toContain(
          "owned response cancel failed",
        );
      expect(JSON.stringify(evidence)).not.toContain("SQL_CANARY");
      expect(fetcher).toHaveBeenCalledTimes(1);
      if (kind === "oversized" || kind === "cleanup")
        expect(cancel).toHaveBeenCalledTimes(1);
    },
  );

  it("preserves exact read 404 absence and keeps create 404 failure without extra mutation", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(
        Response.json(
          { errors: [{ code: 7404, message: "owned account unavailable" }] },
          { status: 404 },
        ),
      );
    const provider = new CloudflareD1({ accountId, apiToken }, fetcher);
    expect(await provider.get(id, signal())).toBeNull();
    const error = await provider
      .create("claimed", signal())
      .catch((error) => error);
    expect(JSON.stringify(projectPrivateError(error).evidence)).toContain(
      "owned account unavailable",
    );
    expect(fetcher.mock.calls.map((call) => call[1]?.method)).toEqual([
      "GET",
      "POST",
    ]);
  });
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
