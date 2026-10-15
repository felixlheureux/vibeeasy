import { sourceArchivePolicy as limits } from "@vibeeasy/config/browser";
import {
  BlobWriter,
  Uint8ArrayReader,
  ZipWriter,
} from "@zip.js/zip.js/lib/zip-core.js";
import { Decompress } from "fzstd";
import { extract } from "it-tar";
import { validateTarLayout, validateZstdFrame } from "./archive-layout.js";
import {
  type ConversionPhase,
  SourceConversionFailure,
} from "./diagnostics.js";
import {
  fail,
  type SourceArchiveMetadata,
  SourceDownloadError,
  validateArchiveMetadata,
} from "./errors.js";

const encode = new TextEncoder();
type Entry = {
  name: string;
  kind: "file" | "directory" | "symlink";
  mode: number;
  data: Uint8Array;
  target?: string;
};

function hasUnsafeCharacters(value: string) {
  for (const char of value)
    if (
      char === "\\" ||
      char === ":" ||
      '<>"|?*'.includes(char) ||
      char.charCodeAt(0) < 32 ||
      char.charCodeAt(0) === 127
    )
      return true;
  return false;
}
function segments(path: string): string[] {
  if (!path || path.startsWith("/") || hasUnsafeCharacters(path))
    fail("unsafe_archive");
  const parts = path.split("/");
  for (const part of parts) {
    if (
      !part ||
      /[. ]$/.test(part) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)
    )
      fail("unsafe_archive");
  }
  return parts;
}
function sourcePath(name: string, directory: boolean): string {
  if (encode.encode(name).length > limits.maxSourceArchivePathBytes)
    fail("limit");
  while (name.startsWith("./")) name = name.slice(2);
  if (directory && (name === "" || name === ".")) return "";
  if (directory && name.endsWith("/")) name = name.slice(0, -1);
  const parts = segments(name);
  if (parts.some((part) => part === "." || part === ".."))
    fail("unsafe_archive");
  return parts.join("/");
}
function excluded(name: string) {
  return name.split("/").some((part) => part.toLowerCase() === ".git");
}
function linkTarget(name: string, link: string): string {
  if (encode.encode(link).length > limits.maxSourceArchivePathBytes)
    fail("limit");
  if (!link || link.startsWith("/") || hasUnsafeCharacters(link))
    fail("unsafe_archive");
  const result = name.split("/").slice(0, -1);
  for (const part of link.split("/")) {
    if (part === ".") continue;
    if (part === "..") {
      if (!result.length) fail("unsafe_archive");
      result.pop();
    } else {
      segments(part);
      result.push(part);
    }
  }
  const target = result.join("/");
  if (excluded(target)) fail("unsafe_archive");
  return target;
}

function validateTree(entries: Entry[]) {
  type Node = { spelling: string; children: Map<string, Node>; entry?: Entry };
  const root: Node = { spelling: "", children: new Map() };
  let nodes = 0;
  // A bounded trie avoids retaining every path prefix (quadratic memory for
  // deeply nested names). Implicit directories share the archive entry budget.
  for (const entry of entries) {
    let current = root;
    for (const part of entry.name.split("/")) {
      if (current.entry && current.entry.kind !== "directory")
        fail("unsafe_archive");
      const key = part.normalize("NFC").toLowerCase();
      let child = current.children.get(key);
      if (child && child.spelling !== part) fail("unsafe_archive");
      if (!child) {
        if (++nodes > limits.maxSourceArchiveEntries) fail("limit");
        child = { spelling: part, children: new Map() };
        current.children.set(key, child);
      }
      current = child;
    }
    if (current.entry || (current.children.size && entry.kind !== "directory"))
      fail("unsafe_archive");
    current.entry = entry;
  }
  for (const entry of entries) {
    if (entry.kind !== "symlink") continue;
    const target = entry.target ?? fail("invalid_archive");
    // Preserve direct contained links; chains and dangling links fail explicitly.
    let current = root;
    if (!target) continue;
    const parts = target.split("/");
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i] ?? fail("invalid_archive");
      const child = current.children.get(part.normalize("NFC").toLowerCase());
      if (!child || child.spelling !== part) fail("unsupported_archive");
      if (child.entry?.kind === "symlink") fail("unsupported_archive");
      if (child.entry?.kind === "file" && i < parts.length - 1)
        fail("unsafe_archive");
      current = child;
    }
  }
}

/** Pure codec owner, executed in the dedicated browser Worker. No network or URLs. */
export async function convertVerifiedSourceArchive(
  compressed: Uint8Array<ArrayBuffer>,
  metadata: SourceArchiveMetadata,
): Promise<Blob> {
  let phase: ConversionPhase = "verify";
  try {
    validateArchiveMetadata(metadata);
    if (compressed.length !== metadata.size) fail("integrity");
    const hash = new Uint8Array(
      await crypto.subtle.digest("SHA-256", compressed),
    );
    const digest = Array.from(hash, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (digest !== metadata.sha256) fail("integrity");
    const expectedExpanded = validateZstdFrame(compressed);
    // One bounded output allocation avoids retaining a chunk collection and a
    // second complete TAR. Worker termination owns mid-codec cancellation.
    phase = "zstd";
    const expanded = new Uint8Array(
      expectedExpanded ?? limits.maxExpandedSourceArchiveBytes,
    );
    let size = 0;
    phase = "zstd";
    const decoder = new Decompress((chunk) => {
      if (size + chunk.length > expanded.length) fail("limit");
      expanded.set(chunk, size);
      size += chunk.length;
    });
    // Bounded pushes also limit the decoder's compressed staging allocation.
    const chunkSize = 64 * 1024;
    for (let position = 0; position < compressed.length; position += chunkSize)
      decoder.push(
        compressed.subarray(position, position + chunkSize),
        position + chunkSize >= compressed.length,
      );
    if (expectedExpanded !== undefined && size !== expectedExpanded)
      fail("invalid_archive");
    const tar = expanded.subarray(0, size);
    phase = "tar";
    validateTarLayout(tar);
    const entries: Entry[] = [];
    for await (const { header, body } of extract()([tar])) {
      const name = sourcePath(header.name, header.type === "directory");
      if (!Number.isSafeInteger(header.size) || header.size < 0)
        fail("invalid_archive");
      if (header.size > limits.maxSourceArchiveEntryBytes) fail("limit");
      if (
        !Number.isSafeInteger(header.mode) ||
        header.mode < 0 ||
        header.mode > 0o777
      )
        fail("unsupported_archive");
      const kind = header.type;
      if (kind !== "file" && kind !== "directory" && kind !== "symlink")
        fail("unsupported_archive");
      if (!name || excluded(name)) {
        for await (const _ of body) {
          /* Drain ignored recovery content. */
        }
        continue;
      }
      let data = new Uint8Array(header.size);
      let read = 0;
      for await (const chunk of body) {
        if (read + chunk.length > data.length) fail("invalid_archive");
        data.set(chunk, read);
        read += chunk.length;
      }
      if (read !== header.size) fail("invalid_archive");
      if (kind === "symlink") {
        const link = header.linkname ?? "";
        const target = linkTarget(name, link);
        data = encode.encode(link);
        entries.push({ name, kind, mode: header.mode, data, target });
      } else entries.push({ name, kind, mode: header.mode, data });
    }
    validateTree(entries);
    phase = "zip.add";
    const writer = new ZipWriter(new BlobWriter("application/zip"), {
      level: 0,
      useWebWorkers: false,
      useCompressionStream: false,
      zip64: false,
      extendedTimestamp: false,
    });
    for (const entry of entries) {
      phase = "zip.add";
      await writer.add(
        entry.kind === "directory" ? `${entry.name}/` : entry.name,
        new Uint8ArrayReader(entry.data),
        {
          directory: entry.kind === "directory",
          unixMode:
            (entry.kind === "symlink"
              ? 0o120000
              : entry.kind === "directory"
                ? 0o040000
                : 0o100000) | entry.mode,
        },
      );
      // Release each entry's source allocation once the ZIP owns its bytes.
      entry.data = new Uint8Array();
    }
    phase = "zip.close";
    return await writer.close();
  } catch (error) {
    if (error instanceof SourceDownloadError) throw error;
    const nativeCode =
      error instanceof Error
        ? Object.getOwnPropertyDescriptor(error, "code")?.value
        : undefined;
    // Pinned fzstd codes describe rejected compressed input, not platform defects.
    if (
      phase === "zstd" &&
      error instanceof Error &&
      typeof nativeCode === "number" &&
      [0, 1, 2, 3, 4, 5].includes(nativeCode)
    )
      throw new SourceDownloadError("invalid_archive", { cause: error });
    if (
      phase === "tar" &&
      error instanceof Error &&
      [
        "Invalid tar header. Maybe the tar is corrupted or it needs to be gunzipped?",
        "Invalid tar header: unknown format.",
      ].includes(error.message)
    )
      throw new SourceDownloadError("invalid_archive", { cause: error });
    throw new SourceConversionFailure(phase, error);
  }
}
