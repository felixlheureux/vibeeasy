import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sourcePathDecision } from "../src/development-source/policy.ts";

const ROOT = "/workspace/project";
const STAGING = "/workspace/.vibeeasy-runtime/source-captures";
const GENERATION = "/workspace/.vibeeasy-runtime/generation";
const [mode, encoded] = process.argv.slice(2);
type Input = {
  attempt: string;
  generation: string;
  maxEntries: number;
  maxFileBytes: number;
  maxTreeBytes: number;
  maxPathBytes: number;
  maxManifestBytes: number;
  maxReceiptBytes: number;
  maxStagedCaptures: number;
};
const input = JSON.parse(encoded ?? "null") as Input;
if (
  !input ||
  !/^[0-9a-f-]{36}$/.test(input.attempt) ||
  !/^[0-9a-f-]{36}$/.test(input.generation)
)
  throw Error("capture_identity_invalid");
const stage = path.join(STAGING, input.generation, input.attempt);
function generation() {
  if (fs.readFileSync(GENERATION, "utf8").trim() !== input.generation)
    throw Error("capture_generation_changed");
}
function inventory(rootFd: number) {
  const entries: {
    path: string;
    size: number;
    executable: boolean;
    dev: number;
    ino: number;
    mtime: number;
    ctime: number;
  }[] = [];
  let total = 0;
  let scanned = 0;
  const visit = (directoryFd: number, prefix: string) => {
    const directory = fs.opendirSync(`/proc/self/fd/${directoryFd}`);
    try {
      for (let item = directory.readSync(); item; item = directory.readSync()) {
        if (++scanned > input.maxEntries * 2) throw Error("capture_scan_limit");
        const name = item.name;
        const relative = prefix ? `${prefix}/${name}` : name;
        const decision = sourcePathDecision(relative);
        if (!decision.include) continue;
        if (
          Buffer.byteLength(relative) > input.maxPathBytes ||
          relative.includes("\\") ||
          Array.from(relative).some((character) => {
            const code = character.codePointAt(0) ?? 0;
            return code < 32 || code === 127;
          })
        )
          throw Error("capture_unsafe_path");
        const full = `/proc/self/fd/${directoryFd}/${name}`;
        const stat = fs.lstatSync(full);
        if (stat.isSymbolicLink()) throw Error("capture_symlink_unsupported");
        if (stat.isDirectory()) {
          const childFd = fs.openSync(
            full,
            fs.constants.O_RDONLY |
              fs.constants.O_DIRECTORY |
              fs.constants.O_NOFOLLOW,
          );
          try {
            visit(childFd, relative);
          } finally {
            fs.closeSync(childFd);
          }
          continue;
        }
        if (!stat.isFile()) throw Error("capture_special_file_unsupported");
        if (++total > input.maxEntries || stat.size > input.maxFileBytes)
          throw Error("capture_entry_limit");
        entries.push({
          path: relative,
          size: stat.size,
          executable: !!(stat.mode & 0o111),
          dev: stat.dev,
          ino: stat.ino,
          mtime: stat.mtimeMs,
          ctime: stat.ctimeMs,
        });
      }
    } finally {
      directory.closeSync();
    }
  };
  visit(rootFd, "");
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if (entries.reduce((n, entry) => n + entry.size, 0) > input.maxTreeBytes)
    throw Error("capture_tree_limit");
  return entries;
}
function same(
  a: ReturnType<typeof inventory>,
  b: ReturnType<typeof inventory>,
) {
  return JSON.stringify(a) === JSON.stringify(b);
}
type BaselineEntry = {
  path: string;
  sha256: string;
  size: number;
  executable: boolean;
};
function readBaseline(): Map<string, BaselineEntry> {
  const chunks: Buffer[] = [];
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let size = 0;
  for (;;) {
    const count = fs.readSync(0, buffer, 0, buffer.length, null);
    if (!count) break;
    size += count;
    if (size > input.maxManifestBytes) throw Error("capture_baseline_limit");
    chunks.push(Buffer.from(buffer.subarray(0, count)));
  }
  if (!size) return new Map();
  const parsed: unknown = JSON.parse(
    Buffer.concat(chunks, size).toString("utf8"),
  );
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("format" in parsed) ||
    parsed.format !== "vibeeasy-source/1" ||
    !("entries" in parsed) ||
    !Array.isArray(parsed.entries) ||
    parsed.entries.length > input.maxEntries
  )
    throw Error("capture_baseline_invalid");
  const entries = new Map<string, BaselineEntry>();
  for (const raw of parsed.entries) {
    if (
      !raw ||
      typeof raw !== "object" ||
      typeof raw.path !== "string" ||
      typeof raw.sha256 !== "string" ||
      !/^[0-9a-f]{64}$/.test(raw.sha256) ||
      !Number.isSafeInteger(raw.size) ||
      raw.size < 0 ||
      typeof raw.executable !== "boolean" ||
      entries.has(raw.path)
    )
      throw Error("capture_baseline_invalid");
    entries.set(raw.path, raw as BaselineEntry);
  }
  return entries;
}
function capture() {
  const baseline = readBaseline();
  generation();
  const rootFd = fs.openSync(
    ROOT,
    fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW,
  );
  const rootIdentity = fs.fstatSync(rootFd);
  let createdStage = false;
  let primary: unknown;
  try {
    const first = inventory(rootFd);
    fs.mkdirSync(path.dirname(stage), { recursive: true, mode: 0o700 });
    if (fs.readdirSync(path.dirname(stage)).length >= input.maxStagedCaptures)
      throw Error("capture_stage_limit");
    fs.mkdirSync(stage, { mode: 0o700 });
    createdStage = true;
    const output: {
      path: string;
      size: number;
      executable: boolean;
      sha256: string;
      type: "file";
    }[] = [];
    const stagedIndices: number[] = [];
    for (let index = 0; index < first.length; index++) {
      const entry = first[index];
      if (!entry) throw Error("capture_inventory_busy");
      let parentFd = rootFd;
      const parents: number[] = [];
      const parts = entry.path.split("/");
      let changed = true;
      try {
        for (const part of parts.slice(0, -1)) {
          parentFd = fs.openSync(
            `/proc/self/fd/${parentFd}/${part}`,
            fs.constants.O_RDONLY |
              fs.constants.O_DIRECTORY |
              fs.constants.O_NOFOLLOW,
          );
          parents.push(parentFd);
        }
        const source = `/proc/self/fd/${parentFd}/${parts.at(-1)}`;
        const fd = fs.openSync(
          source,
          fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW,
        );
        try {
          const target = fs.openSync(
            path.join(stage, String(index)),
            fs.constants.O_WRONLY |
              fs.constants.O_CREAT |
              fs.constants.O_EXCL |
              fs.constants.O_NOFOLLOW,
            0o400,
          );
          try {
            const before = fs.fstatSync(fd);
            if (
              !before.isFile() ||
              before.dev !== entry.dev ||
              before.ino !== entry.ino ||
              before.size !== entry.size ||
              before.mtimeMs !== entry.mtime ||
              before.ctimeMs !== entry.ctime
            )
              throw Error("capture_file_busy");
            const hash = createHash("sha256");
            const buffer = Buffer.allocUnsafe(64 * 1024);
            let bytes = 0;
            for (;;) {
              const count = fs.readSync(
                fd,
                buffer,
                0,
                Math.min(buffer.length, input.maxFileBytes + 1 - bytes),
                null,
              );
              if (!count) break;
              bytes += count;
              if (bytes > entry.size || bytes > input.maxFileBytes)
                throw Error("capture_file_busy");
              hash.update(buffer.subarray(0, count));
              let written = 0;
              while (written < count)
                written += fs.writeSync(
                  target,
                  buffer,
                  written,
                  count - written,
                );
            }
            const after = fs.fstatSync(fd);
            const live = fs.lstatSync(source);
            if (
              bytes !== entry.size ||
              after.size !== before.size ||
              after.mtimeMs !== before.mtimeMs ||
              after.ctimeMs !== before.ctimeMs ||
              live.dev !== before.dev ||
              live.ino !== before.ino ||
              live.mtimeMs !== before.mtimeMs ||
              live.ctimeMs !== before.ctimeMs
            )
              throw Error("capture_file_busy");
            const sha256 = hash.digest("hex");
            const previous = baseline.get(entry.path);
            changed =
              !previous ||
              previous.sha256 !== sha256 ||
              previous.size !== bytes ||
              previous.executable !== entry.executable;
            output.push({
              path: entry.path,
              size: bytes,
              executable: entry.executable,
              sha256,
              type: "file",
            });
          } finally {
            fs.closeSync(target);
          }
          if (changed) stagedIndices.push(index);
          else fs.unlinkSync(path.join(stage, String(index)));
        } finally {
          fs.closeSync(fd);
        }
      } finally {
        for (const parent of parents.reverse()) fs.closeSync(parent);
      }
    }
    generation();
    const currentRoot = fs.lstatSync(ROOT);
    if (
      currentRoot.dev !== rootIdentity.dev ||
      currentRoot.ino !== rootIdentity.ino ||
      !same(first, inventory(rootFd))
    )
      throw Error("capture_inventory_busy");
    const receipt = {
      attempt: input.attempt,
      generation: input.generation,
      entries: output,
      stagedIndices,
    };
    if (
      Buffer.byteLength(
        JSON.stringify({ format: "vibeeasy-source/1", entries: output }),
      ) > input.maxManifestBytes
    )
      throw Error("capture_manifest_limit");
    const serialized = JSON.stringify(receipt);
    if (Buffer.byteLength(serialized) > input.maxReceiptBytes)
      throw Error("capture_manifest_limit");
    fs.writeFileSync(path.join(stage, "receipt.json"), serialized, {
      flag: "wx",
      mode: 0o400,
    });
    process.stdout.write(serialized);
  } catch (error) {
    primary = error;
    if (createdStage)
      try {
        fs.rmSync(stage, { recursive: true, force: true });
      } catch (cleanup) {
        primary = new AggregateError(
          [error, cleanup],
          "capture_cleanup_failed",
          {
            cause: error,
          },
        );
      }
    throw primary;
  } finally {
    const failures: unknown[] = [];
    try {
      fs.closeSync(rootFd);
    } catch (error) {
      failures.push(error);
    }
    if (failures.length) {
      if (primary !== undefined)
        // biome-ignore lint/correctness/noUnsafeFinally: aggregate retains the primary as cause and branch.
        throw new AggregateError(
          [primary, ...failures],
          "capture_cleanup_failed",
          { cause: primary },
        );
      // biome-ignore lint/correctness/noUnsafeFinally: successful capture needs truthful cleanup failure.
      throw new AggregateError(failures, "capture_cleanup_failed");
    }
  }
}
try {
  if (mode === "capture") capture();
  else if (mode === "inspect") {
    generation();
    let fd: number;
    try {
      fd = fs.openSync(
        path.join(stage, "receipt.json"),
        fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW,
      );
    } catch (cause) {
      if (
        cause &&
        typeof cause === "object" &&
        "code" in cause &&
        cause.code === "ENOENT"
      ) {
        try {
          fs.lstatSync(stage);
          throw Error("capture_stage_incomplete", { cause });
        } catch (stageCause) {
          if (
            stageCause &&
            typeof stageCause === "object" &&
            "code" in stageCause &&
            stageCause.code === "ENOENT"
          )
            throw Error("capture_receipt_absent", { cause });
          throw stageCause;
        }
      }
      throw cause;
    }
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size > input.maxReceiptBytes)
        throw Error("capture_manifest_limit");
      const bytes = Buffer.alloc(stat.size + 1);
      let total = 0;
      for (;;) {
        const count = fs.readSync(
          fd,
          bytes,
          total,
          bytes.length - total,
          total,
        );
        if (!count || total === bytes.length) break;
        total += count;
      }
      if (total !== stat.size) throw Error("capture_receipt_changed");
      process.stdout.write(bytes.subarray(0, total));
    } finally {
      fs.closeSync(fd);
    }
  } else if (mode === "release") {
    generation();
    fs.rmSync(stage, { recursive: true, force: true });
    process.stdout.write("true");
  } else throw Error("capture_mode_invalid");
} catch (cause) {
  const message = cause instanceof Error ? cause.message : "";
  const category = /^capture_[a-z_]+$/.test(message)
    ? message
    : "capture_native_failure";
  const code =
    cause &&
    typeof cause === "object" &&
    "code" in cause &&
    typeof cause.code === "string" &&
    /^[A-Z]+$/.test(cause.code)
      ? cause.code
      : "UNKNOWN";
  process.stderr.write(JSON.stringify({ category, code }));
  process.exitCode = 1;
}
