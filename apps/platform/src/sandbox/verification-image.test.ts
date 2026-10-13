import { deflateSync } from "node:zlib";
import {
  WORKSPACE_IMAGE_LIMITS,
  WorkspaceReadImageInputSchema,
} from "@vibeeasy/contracts";
import { encode as png } from "fast-png";
import { encode as jpeg } from "jpeg-js";
import { describe, expect, it } from "vitest";
import { verificationImage } from "./verification-image.js";

const pixels = new Uint8Array(4 * 8 * 4).fill(200);
const image = { width: 8, height: 4, data: pixels };
const pngBytes = png({ ...image, channels: 4, depth: 8 });
const jpegBytes = jpeg(image).data;
describe("bounded complete verification rasters", () => {
  it.each([
    [pngBytes, "image/png"],
    [jpegBytes, "image/jpeg"],
  ] as const)(
    "validates bytes independently of filename: %s",
    (bytes, mime_type) => {
      expect(verificationImage("run/observation", bytes)).toMatchObject({
        path: "run/observation",
        width: 8,
        height: 4,
        mime_type,
        bytes,
      });
    },
  );
  it("rejects wrong/traversing selectors before any runtime access", () => {
    for (const path of [
      "",
      "/etc/shadow",
      "../project/a",
      "a/../b",
      "a//b",
      "a/./b",
      "a\\b",
      "a\0b",
      "https://a/b",
    ]) {
      expect(
        WorkspaceReadImageInputSchema.safeParse({
          project_id: "prj_01m39z16jyecrtbqaa3803s7gj",
          path,
        }).success,
      ).toBe(false);
    }
  });
  it("refuses active, truncated, corrupt and oversized bytes with no private diagnostic", () => {
    const huge = new Uint8Array(WORKSPACE_IMAGE_LIMITS.maxBytes + 1);
    const corrupt = Uint8Array.from(pngBytes);
    corrupt[corrupt.length - 1] = (corrupt[corrupt.length - 1] ?? 0) ^ 1;
    const largeHeader = Buffer.from(pngBytes);
    largeHeader.writeUInt32BE(1281, 16);
    for (const bytes of [
      Buffer.from("<svg>private-customer-data</svg>"),
      pngBytes.subarray(0, pngBytes.length - 1),
      jpegBytes.subarray(0, jpegBytes.length - 2),
      corrupt,
      largeHeader,
      huge,
    ]) {
      expect(() => verificationImage("run/result", bytes)).toThrowError(
        expect.objectContaining({ code: "request.validation_failed" }),
      );
    }
  });
  it("bounds decompression before portable decoding, and refuses partial filtered rows", () => {
    // Synthetic IDAT with a valid tiny header but too much/too little inflated data.
    const prefix = Buffer.from(pngBytes.subarray(0, 33));
    for (const raw of [new Uint8Array(1024 * 1024), new Uint8Array(4)]) {
      const compressed = deflateSync(raw);
      const chunk = Buffer.alloc(compressed.length + 12);
      chunk.writeUInt32BE(compressed.length);
      chunk.write("IDAT", 4);
      compressed.copy(chunk, 8);
      const bytes = Buffer.concat([
        prefix,
        chunk,
        Buffer.from(pngBytes.subarray(pngBytes.length - 12)),
      ]);
      expect(() => verificationImage("result.png", bytes)).toThrowError(
        expect.objectContaining({ code: "request.validation_failed" }),
      );
    }
  });
});
