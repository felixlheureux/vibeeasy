import { inflateSync } from "node:zlib";
import {
  WORKSPACE_IMAGE_LIMITS,
  WorkspaceImageResultSchema,
} from "@vibeeasy/contracts";
import { decode as decodePng } from "fast-png";
import { decode as decodeJpeg } from "jpeg-js";
import { VibeEasyError } from "../errors.js";

function dimensions(width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > WORKSPACE_IMAGE_LIMITS.maxWidth ||
    height > WORKSPACE_IMAGE_LIMITS.maxHeight ||
    width * height > WORKSPACE_IMAGE_LIMITS.maxPixels
  )
    throw Error("image_dimensions");
  return { width, height };
}

/** Validate bounded complete raster bytes before transport; extensions are irrelevant. */
export function verificationImage(path: string, bytes: Uint8Array) {
  try {
    if (bytes.byteLength > WORKSPACE_IMAGE_LIMITS.maxBytes)
      throw Error("image_bytes");
    const buffer = Buffer.from(bytes);
    let size: { width: number; height: number };
    let mime_type: "image/png" | "image/jpeg";
    if (
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ) {
      mime_type = "image/png";
      if (
        buffer.length < 33 ||
        buffer.readUInt32BE(8) !== 13 ||
        buffer.toString("ascii", 12, 16) !== "IHDR"
      )
        throw Error("image_header");
      size = dimensions(buffer.readUInt32BE(16), buffer.readUInt32BE(20));
      // Only static raster chunks. Exclude compressed profiles/text and animation
      // so metadata cannot trigger an independent, unbounded decompression.
      const allowed = new Set([
        "IHDR",
        "PLTE",
        "tRNS",
        "IDAT",
        "IEND",
        "sRGB",
        "gAMA",
        "pHYs",
      ]);
      const compressed: Buffer[] = [];
      let offset = 8;
      let ended = false;
      while (offset < buffer.length) {
        if (offset + 12 > buffer.length) throw Error("image_partial");
        const length = buffer.readUInt32BE(offset);
        const kind = buffer.toString("ascii", offset + 4, offset + 8);
        if (
          !allowed.has(kind) ||
          offset + length + 12 > buffer.length ||
          (kind === "IHDR" && offset !== 8)
        )
          throw Error("image_chunk");
        if (kind === "IDAT")
          compressed.push(buffer.subarray(offset + 8, offset + 8 + length));
        offset += length + 12;
        if (kind === "IEND") {
          if (length !== 0 || offset !== buffer.length)
            throw Error("image_end");
          ended = true;
          break;
        }
      }
      if (!ended || compressed.length === 0) throw Error("image_partial");
      // Calculate the exact filtered raster size, including Adam7 passes,
      // before the portable decoder allocates or decompresses.
      const depth = buffer.readUInt8(24);
      const color = buffer.readUInt8(25);
      const channels = (
        { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>
      )[color];
      if (
        !channels ||
        ![1, 2, 4, 8, 16].includes(depth) ||
        (color !== 0 && color !== 3 && depth < 8) ||
        (color === 3 && depth === 16) ||
        buffer[26] !== 0 ||
        buffer[27] !== 0 ||
        buffer.readUInt8(28) > 1
      )
        throw Error("image_header");
      let rasterBytes = 0;
      const passes: [number, number, number, number][] =
        buffer[28] === 0
          ? [[0, 0, 1, 1]]
          : [
              [0, 0, 8, 8],
              [4, 0, 8, 8],
              [0, 4, 4, 8],
              [2, 0, 4, 4],
              [0, 2, 2, 4],
              [1, 0, 2, 2],
              [0, 1, 1, 2],
            ];
      for (const [x, y, dx, dy] of passes) {
        const w = Math.max(0, Math.ceil((size.width - x) / dx));
        const h = Math.max(0, Math.ceil((size.height - y) / dy));
        if (w && h)
          rasterBytes += h * (1 + Math.ceil((w * channels * depth) / 8));
      }
      const inflated = inflateSync(Buffer.concat(compressed), {
        maxOutputLength: rasterBytes,
      });
      if (inflated.length !== rasterBytes) throw Error("image_partial");
      const decoded = decodePng(buffer, { checkCrc: true });
      if (decoded.width !== size.width || decoded.height !== size.height)
        throw Error("image_decode");
    } else {
      mime_type = "image/jpeg";
      if (
        buffer.length < 4 ||
        buffer.readUInt16BE(0) !== 0xffd8 ||
        buffer.readUInt16BE(buffer.length - 2) !== 0xffd9
      )
        throw Error("image_type");
      let offset = 2;
      let header: { width: number; height: number } | undefined;
      while (offset < buffer.length - 2) {
        if (buffer[offset++] !== 0xff) throw Error("image_marker");
        while (buffer[offset] === 0xff) offset++;
        const marker = buffer[offset++];
        if (marker === 0xda) break;
        const length = buffer.readUInt16BE(offset);
        if (length < 2 || offset + length > buffer.length)
          throw Error("image_partial");
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          if (header || length < 8) throw Error("image_frame");
          header = dimensions(
            buffer.readUInt16BE(offset + 5),
            buffer.readUInt16BE(offset + 3),
          );
        }
        offset += length;
      }
      if (!header) throw Error("image_header");
      size = header;
      const decoded = decodeJpeg(buffer, {
        useTArray: true,
        tolerantDecoding: false,
        maxResolutionInMP: WORKSPACE_IMAGE_LIMITS.maxPixels / 1_000_000,
        // Decoder's allocation guard includes coefficient tables and output.
        maxMemoryUsageInMB: 32,
      });
      if (
        decoded.width !== size.width ||
        decoded.height !== size.height ||
        decoded.data.length !== size.width * size.height * 4
      )
        throw Error("image_decode");
    }
    return {
      ...WorkspaceImageResultSchema.parse({ path, mime_type, ...size }),
      bytes,
    };
  } catch {
    // Never retain decoder diagnostics or customer bytes in telemetry/errors.
    throw new VibeEasyError("request.validation_failed");
  }
}
