import { type FileContent, Files, SandboxFileError } from "@cloudflare/sandbox";
import { WORKSPACE_IMAGE_LIMITS } from "@vibeeasy/contracts";
import { z } from "zod";
import { trackNativeWork } from "./native-admission.js";
import { execNative, waitForNative } from "./native-exec.js";
import {
  boundedBytes,
  executionEnvironment,
  FILE_PIN,
  PROJECT_DIR,
  VERIFICATION_DIR,
} from "./native-io.js";
import { withNativeDeadline } from "./native-process.js";

export function nativeFiles(
  container: Pick<Container, "exec">,
  maxReadBytes?: number,
) {
  if (
    maxReadBytes !== undefined &&
    (!Number.isSafeInteger(maxReadBytes) || maxReadBytes < 1)
  )
    throw new TypeError("Invalid file bound");
  // Files launches its shim through this single explicit environment owner.
  return new Files({
    exec: async (argv, options) => {
      const process = await execNative(container, argv, {
        ...options,
        cwd: options?.cwd ?? "/workspace",
        env: executionEnvironment(),
      });
      if (maxReadBytes === undefined || argv[1] !== "read") return process;
      // The pinned local Docker demux serializes writes to both channels. The
      // SDK awaits opening stderr control before consuming stdout, which can
      // deadlock when Docker delivers stdout first. These reads already return
      // a byte-bounded buffer: drain it immediately under that same owner cap.
      // Streaming artifact reads do not opt into this finite-buffer path.
      const failed = new AbortController();
      const bytes = trackNativeWork(
        boundedBytes(process.stdout, maxReadBytes, options?.signal),
      );
      void bytes.catch((error) => {
        try {
          process.kill(9);
        } catch (cleanup) {
          failed.abort(
            new AggregateError(
              [error, cleanup],
              "File read and cleanup failed",
              { cause: error },
            ),
          );
          return;
        }
        failed.abort(error);
      });
      return {
        ...process,
        stdout: new ReadableStream<Uint8Array>({
          async start(control) {
            try {
              control.enqueue(await bytes);
              control.close();
            } catch (error) {
              control.error(error);
            }
          },
        }),
        stderr:
          process.stderr?.pipeThrough(
            new TransformStream<Uint8Array, Uint8Array>(),
            { signal: failed.signal },
          ) ?? null,
      };
    },
  });
}
export function missingFile(error: unknown): boolean {
  return SandboxFileError.is(error) && error.code === "ENOENT";
}
export function internalPath(path: string) {
  if (
    !path.startsWith("/workspace/") ||
    path.includes("\0") ||
    path.split("/").some((part) => part === ".." || part === ".")
  )
    throw new TypeError("Invalid internal file path");
}
const pinSchema = z.union([
  z.object({ error: z.enum(["ENOENT", "file_pin_failed"]) }),
  z.object({
    token: z.uuid(),
    pid: z.number().int().positive(),
    path: z.string(),
    parent: z.string(),
    name: z.string(),
    temporary: z.string().optional(),
  }),
]);
/** Pin every directory component and read FD with O_NOFOLLOW, like the list producer. */
export async function pinnedSource<T>(
  container: Pick<Container, "exec">,
  mode: "read" | "write" | "verification",
  path: string,
  deadlineMs: number,
  work: (
    files: Files,
    pin: { path: string; parent: string; name: string; temporary?: string },
    signal: AbortSignal,
  ) => Promise<T>,
  maxReadBytes?: number,
): Promise<T | null> {
  internalPath(path);
  const root = mode === "verification" ? VERIFICATION_DIR : PROJECT_DIR;
  if (!path.startsWith(`${root}/`)) throw new TypeError("Invalid source path");
  let failed = false;
  let failure: unknown;
  try {
    return await withNativeDeadline(deadlineMs, async (signal) => {
      const token = crypto.randomUUID();
      const cleanup = new AbortController();
      const process = await execNative(
        container,
        [
          "node",
          FILE_PIN,
          mode,
          path.slice(root.length + 1),
          String(deadlineMs),
          token,
          ...(mode === "verification"
            ? [String(WORKSPACE_IMAGE_LIMITS.maxBytes)]
            : []),
        ],
        {
          cwd: "/workspace",
          env: executionEnvironment(),
          stdin: "pipe",
          stderr: "ignore",
          signal: AbortSignal.any([signal, cleanup.signal]),
        },
      );
      const exit = process.exitCode;
      void exit.catch(() => {});
      if (!process.stdout || !process.stdin) {
        cleanup.abort();
        throw new Error("Native file pin pipes missing");
      }
      const reader = process.stdout.getReader();
      const writer = process.stdin.getWriter();
      let result: T | null = null;
      let exitFailure: unknown;
      let exitCode = -1;
      let closing = false;
      let usingPin = false;
      let observedExit = false;
      const early = new AbortController();
      const operation = AbortSignal.any([signal, early.signal]);
      void exit.then(
        () => {
          observedExit = true;
          if (usingPin && !closing)
            early.abort(
              new Error("Native file pin exited during source operation"),
            );
        },
        (error) => {
          if (!closing) early.abort(error);
        },
      );
      try {
        result = await (async () => {
          let line = "";
          const decoder = new TextDecoder();
          while (!line.includes("\n")) {
            const next = await waitForNative(reader.read(), operation);
            if (next.done) throw new Error("Native file pin interrupted");
            if (next.value.byteLength + line.length > 4096)
              throw new Error("Native file pin response too large");
            line += decoder.decode(next.value, { stream: true });
          }
          const pin = pinSchema.parse(JSON.parse(line));
          if ("error" in pin) {
            if (pin.error === "ENOENT" && mode !== "write") return null;
            throw new Error("Native source containment failed");
          }
          // Guest metadata is not authority for arbitrary filesystem selectors.
          // Native pid is host-side in local workerd; the helper reports its guest
          // namespace PID with this invocation nonce. Neither is Project identity.
          const prefix = `/proc/${pin.pid}/fd/`;
          if (
            pin.token !== token ||
            !pin.path.startsWith(prefix) ||
            !/^\d+$/.test(pin.path.slice(prefix.length)) ||
            !pin.parent.startsWith(prefix) ||
            !/^\d+$/.test(pin.parent.slice(prefix.length)) ||
            pin.name !== path.split("/").pop() ||
            (mode === "write" &&
              !/^\.vibeeasy-write-[0-9a-f-]{36}$/.test(pin.temporary ?? ""))
          )
            throw new Error("Native file pin identity invalid");
          usingPin = true;
          if (observedExit)
            throw new Error("Native file pin exited during source operation");
          return await waitForNative(
            trackNativeWork(
              work(nativeFiles(container, maxReadBytes), pin, operation),
            ),
            operation,
          );
        })();
      } catch (error) {
        failed = true;
        failure = error;
      } finally {
        // Helper unlinks only its own unfinished inode, never the source tree.
        closing = true;
        try {
          await waitForNative(writer.close(), signal);
        } catch (error) {
          exitFailure = error;
          void writer.abort(error).catch(() => {});
        }
        writer.releaseLock();
        void reader.cancel().catch(() => {});
        reader.releaseLock();
        try {
          exitCode = await waitForNative(exit, signal);
        } catch (error) {
          exitFailure = error;
        } finally {
          cleanup.abort();
        }
      }
      if (failed) throw failure;
      if (exitCode !== 0 || exitFailure !== undefined)
        throw new Error("Native file pin cleanup uncertain", {
          cause: exitFailure,
        });
      return result;
    });
  } catch (error) {
    // Deadline expiry while closing stdin must not replace an earlier source,
    // protocol or containment failure. Neither error authorizes a write replay.
    if (failed) throw failure;
    throw error;
  }
}
export async function readNativeFile(
  files: Files,
  path: string,
  maxBytes: number,
  signal: AbortSignal,
  allowMissing = true,
) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1)
    throw new TypeError("Invalid file bound");
  let response: Response;
  try {
    response = await files.readFile(path, { signal });
  } catch (error) {
    if (allowMissing && missingFile(error)) return null;
    throw error;
  }
  // A late stream error is an interrupted read, even when it carries ENOENT.
  return boundedBytes(response.body, maxBytes, signal);
}
export async function atomicNativeWrite(
  files: Files,
  path: string,
  content: FileContent,
  signal: AbortSignal,
) {
  internalPath(path);
  const parent = path.slice(0, path.lastIndexOf("/"));
  const temporary = `${parent}/.vibeeasy-write-${crypto.randomUUID()}`;
  await files.mkdir(parent, { recursive: true, signal });
  try {
    await files.writeFile(temporary, content, { signal });
    await files.rename(temporary, path, { signal });
  } finally {
    // Failure of rename/response is inspect-first. Never replay the replacement.
    await files.remove(temporary, { force: true, signal }).catch(() => {});
  }
}
