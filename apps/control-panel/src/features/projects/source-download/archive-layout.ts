import { sourceArchivePolicy as limits } from "@vibeeasy/config/browser";
import { fail, SourceDownloadError } from "./errors.js";

const text = new TextDecoder("utf-8", { fatal: true });
const BLOCK = 512;
function decode(bytes: Uint8Array) {
  try {
    return text.decode(bytes);
  } catch (cause) {
    if (cause instanceof TypeError)
      throw new SourceDownloadError("invalid_archive", { cause });
    throw cause;
  }
}
function byte(bytes: Uint8Array, offset: number): number {
  const value = bytes[offset];
  if (value === undefined) return fail("invalid_archive");
  return value;
}

/** Validate one frame before fzstd allocates its header-controlled window.
 * This is framing/admission, not a decompression codec. No dictionaries,
 * skippable/concatenated frames or oversized 64-bit allocations are admitted.
 */
export function validateZstdFrame(bytes: Uint8Array) {
  if (
    bytes.length < 6 ||
    new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true) !==
      0xfd2fb528
  )
    fail("invalid_archive");
  const descriptor = byte(bytes, 4);
  if (descriptor & 0x18) fail("invalid_archive");
  if (descriptor & 3) fail("unsupported_archive");
  const single = !!(descriptor & 0x20);
  let offset = single ? 5 : 6;
  if (!single) {
    const window = byte(bytes, 5);
    const base = 2 ** (10 + (window >> 3));
    if (base + (base / 8) * (window & 7) > limits.maxExpandedSourceArchiveBytes)
      fail("limit");
  }
  const flag = descriptor >> 6;
  const sizeBytes = flag ? 2 ** flag : single ? 1 : 0;
  if (offset + sizeBytes > bytes.length) fail("invalid_archive");
  let contentSize = 0n;
  for (let i = 0; i < sizeBytes; i++)
    contentSize += BigInt(byte(bytes, offset + i)) << BigInt(8 * i);
  if (flag === 1) contentSize += 256n;
  if (contentSize > BigInt(limits.maxExpandedSourceArchiveBytes)) fail("limit");
  offset += sizeBytes;
  let last = false;
  while (!last) {
    if (offset + 3 > bytes.length) fail("invalid_archive");
    const header =
      byte(bytes, offset) |
      (byte(bytes, offset + 1) << 8) |
      (byte(bytes, offset + 2) << 16);
    last = !!(header & 1);
    const type = (header >> 1) & 3;
    const size = header >> 3;
    if (type === 3 || size > 131072) fail("invalid_archive");
    offset += 3 + (type === 1 ? 1 : size);
    if (offset > bytes.length) fail("invalid_archive");
  }
  offset += descriptor & 4 ? 4 : 0;
  if (offset !== bytes.length) fail("invalid_archive");
  return sizeBytes ? Number(contentSize) : undefined;
}

function octal(bytes: Uint8Array): number {
  // Policy rejects base-256 headers explicitly; bounded checkpoint sizes use octal.
  if (byte(bytes, 0) & 0x80) fail("unsupported_archive");
  const value = decode(bytes).replace(/\0.*$/s, "").trim();
  if (!/^[0-7]*$/.test(value)) fail("invalid_archive");
  const number = value ? Number.parseInt(value, 8) : 0;
  if (!Number.isSafeInteger(number)) fail("invalid_archive");
  return number;
}

/** it-tar tolerates EOF/zero blocks and loose PAX lengths. Admit a complete
 * structurally bounded layout first so those behaviours cannot return partial
 * source or loop on malformed PAX. The library owns actual entry decoding.
 */
export function validateTarLayout(bytes: Uint8Array) {
  if (bytes.length % BLOCK) fail("invalid_archive");
  let offset = 0;
  let count = 0;
  let extended = false;
  let paxSize: number | undefined;
  let extendedName = false;
  let extendedLink = false;
  while (offset + BLOCK <= bytes.length) {
    const header = bytes.subarray(offset, offset + BLOCK);
    if (header.every((byte) => byte === 0)) {
      if (
        extended ||
        bytes.length - offset < 2 * BLOCK ||
        !bytes.subarray(offset).every((byte) => byte === 0)
      )
        fail("invalid_archive");
      return;
    }
    if (++count > limits.maxSourceArchiveEntries) fail("limit");
    let checksum = 8 * 32;
    for (let i = 0; i < BLOCK; i++)
      if (i < 148 || i >= 156) checksum += byte(header, i);
    if (octal(header.subarray(148, 156)) !== checksum) fail("invalid_archive");
    for (const [start, end] of [
      [0, 100],
      [157, 257],
      [345, 500],
    ] as const) {
      if ((start === 0 && extendedName) || (start === 157 && extendedLink))
        continue;
      const field = header.subarray(start, end);
      const nul = field.indexOf(0);
      decode(nul < 0 ? field : field.subarray(0, nul));
    }
    let size = octal(header.subarray(124, 136));
    const type = byte(header, 156);
    if (![0, 48, 49, 50, 53, 120, 76, 75].includes(type))
      fail("unsupported_archive");
    const metadata = type === 120 || type === 76 || type === 75;
    if (!metadata && paxSize !== undefined) size = paxSize;
    if (size > limits.maxSourceArchiveEntryBytes) fail("limit");
    if ((type === 49 || type === 50 || type === 53) && size !== 0)
      fail("invalid_archive");
    const end = offset + BLOCK + size;
    const next = offset + BLOCK + Math.ceil(size / BLOCK) * BLOCK;
    if (
      next > bytes.length ||
      !bytes.subarray(end, next).every((byte) => byte === 0)
    )
      fail("invalid_archive");
    if (type === 120) {
      if (extended) fail("unsupported_archive");
      const body = bytes.subarray(offset + BLOCK, end);
      let position = 0;
      const keys = new Set<string>();
      while (position < body.length) {
        const space = body.indexOf(32, position);
        if (space < 0 || space - position > 10) fail("invalid_archive");
        const digits = decode(body.subarray(position, space));
        if (!/^[1-9][0-9]*$/.test(digits)) fail("invalid_archive");
        const length = Number(digits);
        if (length > limits.maxSourceArchivePathBytes + 32) fail("limit");
        const recordEnd = position + length;
        if (
          recordEnd > body.length ||
          recordEnd <= space + 2 ||
          body[recordEnd - 1] !== 10
        )
          fail("invalid_archive");
        const record = decode(body.subarray(space + 1, recordEnd - 1));
        const equal = record.indexOf("=");
        if (equal < 1 || record.includes("\0")) fail("invalid_archive");
        const key = record.slice(0, equal);
        if (keys.has(key)) fail("invalid_archive");
        keys.add(key);
        if (key === "path") extendedName = true;
        if (key === "linkpath") extendedLink = true;
        // Sparse/unknown semantic extensions are never silently flattened.
        if (
          ![
            "path",
            "linkpath",
            "size",
            "mtime",
            "atime",
            "ctime",
            "uid",
            "gid",
            "uname",
            "gname",
          ].includes(key)
        )
          fail("unsupported_archive");
        if (key === "size") {
          const value = record.slice(equal + 1);
          if (!/^(0|[1-9][0-9]*)$/.test(value)) fail("invalid_archive");
          paxSize = Number(value);
          if (!Number.isSafeInteger(paxSize)) fail("invalid_archive");
        }
        position = recordEnd;
      }
    } else if (type === 76 || type === 75) {
      if (size > limits.maxSourceArchivePathBytes + 1) fail("limit");
      const body = bytes.subarray(offset + BLOCK, end);
      if (!size || body[size - 1] !== 0 || body.subarray(0, -1).includes(0))
        fail("invalid_archive");
      decode(body.subarray(0, -1));
      if (type === 76) extendedName = true;
      else extendedLink = true;
    }
    extended = metadata;
    if (!metadata) {
      paxSize = undefined;
      extendedName = false;
      extendedLink = false;
    }
    offset = next;
  }
  fail("invalid_archive");
}
