import { DEFAULT_QUOTA_POLICY, type QuotaPolicy } from "@vibeeasy/config";
import { z } from "zod";
import { sourcePathDecision } from "./policy.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const entrySchema = z.strictObject({
  path: z.string(),
  sha256: digest,
  size: z.number().int().safe().nonnegative(),
  executable: z.boolean(),
  type: z.literal("file"),
});
export type SourceManifestEntry = z.infer<typeof entrySchema>;
const manifestSchema = z.strictObject({
  format: z.literal("vibeeasy-source/1"),
  entries: z.array(entrySchema),
});
export type SourceManifest = z.infer<typeof manifestSchema>;

/** An internal admission failure; the category/path are bounded safe diagnostics. */
export class SourceManifestError extends Error {
  constructor(
    readonly category: string,
    readonly path?: string,
  ) {
    super(path ? `Source ${category}: ${path}` : `Source ${category}`);
  }
}

function reject(category: string, path?: string): never {
  const safePath = Array.from(path ?? "", (character) =>
    isControl(character) ? "?" : character,
  ).join("");
  throw new SourceManifestError(
    category,
    safePath && Array.from(safePath).slice(0, 80).join(""),
  );
}

function isControl(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return code < 32 || code === 127;
}

function validatePath(path: string, maxBytes: number): number {
  const bytes = encoder.encode(path);
  if (bytes.length > maxBytes) reject("path_limit", path);
  if (
    bytes.length === 0 ||
    decoder.decode(bytes) !== path ||
    path.startsWith("/") ||
    path.includes("\\") ||
    Array.from(path).some(isControl) ||
    /^[A-Za-z]:/u.test(path) ||
    path.split("/").some((part) => part === "" || part === "." || part === "..")
  )
    reject("unsafe_path", path);
  return bytes.length;
}

/** Reject before encoding a full manifest; the caller must bound file reads independently. */
export function canonicalSourceManifest(
  input: readonly unknown[],
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
): SourceManifest {
  if (input.length > quota.maxSourceArchiveEntries) reject("entry_limit");
  const entries: SourceManifestEntry[] = [];
  let total = 0;
  let manifestBytes = encoder.encode(
    '{"format":"vibeeasy-source/1","entries":[]}',
  ).length;
  for (const raw of input) {
    const result = entrySchema.safeParse(raw);
    if (!result.success)
      reject(
        "unsupported_entry",
        raw &&
          typeof raw === "object" &&
          "path" in raw &&
          typeof raw.path === "string"
          ? raw.path
          : undefined,
      );
    const entry = result.data;
    validatePath(entry.path, quota.maxSourceArchivePathBytes);
    const decision = sourcePathDecision(entry.path);
    if (!decision.include) reject(`excluded_${decision.category}`, entry.path);
    if (entry.size > quota.maxSourceArchiveEntryBytes)
      reject("file_limit", entry.path);
    total += entry.size;
    if (total > quota.maxExpandedSourceArchiveBytes)
      reject("tree_limit", entry.path);
    // JSON may escape user names. Bound per-entry serialization before full-tree allocation.
    manifestBytes += encoder.encode(JSON.stringify(entry)).length + 1;
    if (manifestBytes > quota.maxSourceManifestBytes)
      reject("manifest_limit", entry.path);
    entries.push(entry);
  }
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  for (let index = 1; index < entries.length; index++) {
    const previous = entries[index - 1]?.path;
    const current = entries[index]?.path;
    if (previous === undefined || current === undefined)
      reject("invalid_manifest");
    if (previous === current || current.startsWith(`${previous}/`))
      reject("path_collision", current);
  }
  return { format: "vibeeasy-source/1", entries };
}

export async function encodeSourceManifest(
  input: readonly unknown[],
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
): Promise<{ manifest: SourceManifest; bytes: Uint8Array; revision: string }> {
  const manifest = canonicalSourceManifest(input, quota);
  const bytes = encoder.encode(JSON.stringify(manifest));
  if (bytes.length > quota.maxSourceManifestBytes) reject("manifest_limit");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return {
    manifest,
    bytes,
    revision: Array.from(hash, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
  };
}

export async function parseSourceManifest(
  bytes: Uint8Array,
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
): Promise<{ manifest: SourceManifest; revision: string }> {
  if (bytes.byteLength > quota.maxSourceManifestBytes) reject("manifest_limit");
  let value: unknown;
  try {
    value = JSON.parse(decoder.decode(bytes));
  } catch {
    reject("invalid_manifest");
  }
  const parsed = manifestSchema.safeParse(value);
  if (!parsed.success) reject("invalid_manifest");
  const encoded = await encodeSourceManifest(parsed.data.entries, quota);
  if (
    encoded.bytes.length !== bytes.length ||
    encoded.bytes.some((byte, index) => byte !== bytes[index])
  )
    reject("noncanonical_manifest");
  return { manifest: encoded.manifest, revision: encoded.revision };
}
