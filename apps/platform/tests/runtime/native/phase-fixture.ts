import { FILE_PIN } from "../../../src/sandbox/native-io.js";

// Test-only attribution: fixed phase names and elapsed time, never argv, paths,
// source, native output or provider error bodies. Start receipts survive an
// outer Vitest timeout even when a native promise never settles.
export async function nativePhase<T>(
  name: string,
  work: () => Promise<T>,
): Promise<T> {
  const started = Date.now();
  console.info(`[native phase] ${name}: start`);
  try {
    const result = await work();
    console.info(
      `[native phase] ${name}: completed (${Date.now() - started}ms)`,
    );
    return result;
  } catch (error) {
    console.info(`[native phase] ${name}: failed (${Date.now() - started}ms)`);
    throw error;
  }
}

// Observe the real native seam without adding timers, consuming bytes early,
// transforming streams, changing signals or replacing the production path.
export function traceSourceExec(container: Pick<Container, "exec">) {
  const original = container.exec;
  container.exec = async (argv, options) => {
    const pin = argv[1] === FILE_PIN;
    const operation = pin
      ? "file-pin startup"
      : argv[1] === "read"
        ? "Files read"
        : argv[1] === "rename"
          ? "rename"
          : argv[1] === "remove"
            ? "temporary cleanup"
            : argv[1] === "write"
              ? "atomic write"
              : "source compute readiness";
    const process = await nativePhase(operation, () =>
      original.call(container, argv, options),
    );
    const tracedStream = (
      stream: ReadableStream<Uint8Array> | null,
      phase: string,
    ) =>
      stream &&
      new Proxy(stream, {
        get(target, property) {
          if (property === "getReader")
            return () => {
              const reader = target.getReader();
              return new Proxy(reader, {
                get(target, property) {
                  if (property === "read")
                    return () => nativePhase(phase, () => target.read());
                  const value = Reflect.get(target, property, target);
                  return typeof value === "function"
                    ? value.bind(target)
                    : value;
                },
              });
            };
          const value = Reflect.get(target, property, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    const tracedStdout = tracedStream(
      process.stdout,
      pin ? "file-pin handshake" : "stream drain",
    );
    const tracedStderr = tracedStream(process.stderr, "control drain");
    const exitCode = nativePhase(
      pin ? "pin temporary cleanup/exit" : "Files exit",
      () => process.exitCode,
    );
    void exitCode.catch(() => {});
    const stdin = process.stdin;
    const tracedStdin =
      pin && stdin
        ? new Proxy(stdin, {
            get(target, property) {
              if (property === "getWriter")
                return () => {
                  const writer = target.getWriter();
                  return new Proxy(writer, {
                    get(target, property) {
                      if (property === "close")
                        return () =>
                          nativePhase("pin cleanup request", () =>
                            target.close(),
                          );
                      const value = Reflect.get(target, property, target);
                      return typeof value === "function"
                        ? value.bind(target)
                        : value;
                    },
                  });
                };
              const value = Reflect.get(target, property, target);
              return typeof value === "function" ? value.bind(target) : value;
            },
          })
        : stdin;
    return {
      stdin: tracedStdin,
      stdout: tracedStdout,
      stderr: tracedStderr,
      pid: process.pid,
      isPty: process.isPty,
      exitCode,
      kill: (signal) => process.kill(signal),
      resize: (cols, rows) => process.resize(cols, rows),
      output: () => process.output(),
    };
  };
  return () => {
    container.exec = original;
  };
}
