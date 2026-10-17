import { DEFAULT_QUOTA_POLICY, type QuotaPolicy } from "@vibeeasy/config";
import { z } from "zod";
import {
  canonicalSourceManifest,
  encodeSourceManifest,
  type SourceManifest,
} from "../development-source/manifest.js";
import { execNative, waitForNative } from "./native-exec.js";
import { nativeFiles, readNativeFile } from "./native-files.js";
import { boundedBytes, executionEnvironment } from "./native-io.js";
import { withNativeDeadline } from "./native-process.js";

const HELPER = "/opt/vibeeasy-runtime/source-capture.mts";
const LOCK = "/workspace/.vibeeasy-runtime/source-capture.lock";
const uuid = z.uuid();
const receiptSchema = z.object({
  attempt: uuid,
  generation: uuid,
  stagedIndices: z.array(z.number().int().safe().nonnegative()),
  entries: z.array(
    z.object({
      path: z.string(),
      size: z.number().int().safe().nonnegative(),
      executable: z.boolean(),
      sha256: z.string(),
      type: z.literal("file"),
    }),
  ),
});
export type StagedSourceCapture = {
  attempt: string;
  generation: string;
  manifest: SourceManifest;
  revision: string;
  stagedIndices: number[];
};
type NativeContainer = Pick<Container, "exec">;
const stagePath = (generation: string, attempt: string, index: number) =>
  `/workspace/.vibeeasy-runtime/source-captures/${generation}/${attempt}/${index}`;

async function helper(
  container: NativeContainer,
  mode: "capture" | "inspect" | "release",
  attempt: string,
  generation: string,
  deadlineMs: number,
  baseline: SourceManifest | null,
  quota: QuotaPolicy["workspace"],
) {
  uuid.parse(attempt);
  uuid.parse(generation);
  const receiptLimit =
    quota.maxSourceManifestBytes + quota.maxSourceArchiveEntries * 6 + 256;
  const baselineBytes = baseline ? JSON.stringify(baseline) : "";
  if (
    new TextEncoder().encode(baselineBytes).length >
    quota.maxSourceManifestBytes
  )
    throw new Error("Native source baseline limit exceeded");
  return withNativeDeadline(deadlineMs, async (signal) => {
    const cleanup = new AbortController();
    const operation = AbortSignal.any([signal, cleanup.signal]);
    const process = await execNative(
      container,
      [
        "flock",
        "-F",
        "-n",
        "-E",
        "75",
        LOCK,
        "node",
        HELPER,
        mode,
        JSON.stringify({
          attempt,
          generation,
          maxEntries: quota.maxSourceArchiveEntries,
          maxFileBytes: quota.maxSourceArchiveEntryBytes,
          maxTreeBytes: quota.maxExpandedSourceArchiveBytes,
          maxPathBytes: quota.maxSourceArchivePathBytes,
          maxManifestBytes: quota.maxSourceManifestBytes,
          maxReceiptBytes: receiptLimit,
          maxStagedCaptures: quota.maxStagedSourceCaptures,
        }),
      ],
      {
        cwd: "/workspace",
        env: executionEnvironment(),
        stdin: "pipe",
        signal: operation,
      },
    );
    try {
      const writer = process.stdin?.getWriter();
      if (!writer) throw new Error("Native source capture stdin unavailable");
      const [, stdout, stderr, exit] = await Promise.all([
        waitForNative(
          (async () => {
            try {
              if (baselineBytes)
                await writer.write(new TextEncoder().encode(baselineBytes));
              await writer.close();
            } finally {
              writer.releaseLock();
            }
          })(),
          operation,
        ),
        boundedBytes(process.stdout, receiptLimit, operation),
        boundedBytes(process.stderr, 4096, operation),
        waitForNative(process.exitCode, operation),
      ]);
      if (exit !== 0) {
        const reason = new TextDecoder().decode(stderr).slice(0, 256);
        if (
          mode === "inspect" &&
          /^\{"category":"capture_receipt_absent","code":"UNKNOWN"\}$/.test(
            reason,
          )
        )
          return "null";
        const category = /"category":"(capture_[a-z_]+)"/.exec(reason)?.[1];
        const busy =
          exit === 75 ||
          category === "capture_file_busy" ||
          category === "capture_inventory_busy" ||
          category === "capture_stage_limit";
        throw Object.assign(
          new Error(
            busy
              ? "Native source capture busy"
              : "Native source capture failed",
            {
              cause: new Error(reason),
            },
          ),
          {
            phase: `native.source_capture.${mode}`,
            exit_code: exit,
            ...(busy ? { code: "source_capture_busy" } : {}),
          },
        );
      }
      return new TextDecoder().decode(stdout);
    } finally {
      cleanup.abort();
    }
  });
}

async function decodeReceipt(
  raw: string,
  attempt: string,
  generation: string,
  quota: QuotaPolicy["workspace"],
): Promise<StagedSourceCapture> {
  const parsed = receiptSchema.parse(JSON.parse(raw));
  if (parsed.attempt !== attempt || parsed.generation !== generation)
    throw new Error("Native source capture identity mismatch");
  const { manifest, revision } = await encodeSourceManifest(
    parsed.entries,
    quota,
  );
  if (
    parsed.stagedIndices.some(
      (value, index) =>
        value >= manifest.entries.length ||
        (index > 0 && value <= (parsed.stagedIndices[index - 1] ?? -1)),
    )
  )
    throw new Error("Native source capture staged indices invalid");
  return {
    attempt,
    generation,
    manifest,
    revision,
    stagedIndices: parsed.stagedIndices,
  };
}

export async function captureSourceFiles(
  container: NativeContainer,
  attempt: string,
  generation: string,
  deadlineMs: number,
  baseline: SourceManifest | null = null,
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
) {
  const validatedBaseline = baseline
    ? canonicalSourceManifest(baseline.entries, quota)
    : null;
  return decodeReceipt(
    await helper(
      container,
      "capture",
      attempt,
      generation,
      deadlineMs,
      validatedBaseline,
      quota,
    ),
    attempt,
    generation,
    quota,
  );
}
export async function inspectSourceCapture(
  container: NativeContainer,
  attempt: string,
  generation: string,
  deadlineMs: number,
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
) {
  const raw = await helper(
    container,
    "inspect",
    attempt,
    generation,
    deadlineMs,
    null,
    quota,
  );
  if (raw === "null") throw new Error("Native source capture receipt missing");
  return decodeReceipt(raw, attempt, generation, quota);
}

/** Exact absent receipt after the native lock settles permits the same claim to capture. */
export async function inspectSourceCaptureIfPresent(
  container: NativeContainer,
  attempt: string,
  generation: string,
  deadlineMs: number,
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
): Promise<StagedSourceCapture | null> {
  const raw = await helper(
    container,
    "inspect",
    attempt,
    generation,
    deadlineMs,
    null,
    quota,
  );
  return raw === "null" ? null : decodeReceipt(raw, attempt, generation, quota);
}
export async function openCapturedFile(
  container: NativeContainer,
  capture: StagedSourceCapture,
  index: number,
  deadlineMs: number,
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
) {
  uuid.parse(capture.attempt);
  uuid.parse(capture.generation);
  if (!Number.isSafeInteger(index) || index < 0)
    throw new TypeError("Invalid captured file index");
  const verified = await inspectSourceCapture(
    container,
    capture.attempt,
    capture.generation,
    deadlineMs,
    quota,
  );
  if (verified.revision !== capture.revision)
    throw new Error("Native source capture receipt changed");
  const entry = verified.manifest.entries[index];
  if (!entry) throw new TypeError("Captured file index out of range");
  if (!verified.stagedIndices.includes(index))
    throw new TypeError("Captured file index was unchanged");
  const bytes = await withNativeDeadline(deadlineMs, (signal) =>
    readNativeFile(
      nativeFiles(container, entry.size + 1),
      stagePath(capture.generation, capture.attempt, index),
      entry.size + 1,
      signal,
      false,
    ),
  );
  if (!bytes || bytes.byteLength !== entry.size)
    throw new Error("Captured source byte count mismatch");
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)),
    ),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== entry.sha256)
    throw new Error("Captured source checksum mismatch");
  return bytes;
}
export async function releaseSourceCapture(
  container: NativeContainer,
  attempt: string,
  generation: string,
  deadlineMs: number,
  quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
) {
  const result = await helper(
    container,
    "release",
    attempt,
    generation,
    deadlineMs,
    null,
    quota,
  );
  if (result !== "true")
    throw new Error("Native source capture release uncertain");
}
