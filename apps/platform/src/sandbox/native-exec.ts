import { nativeAdmissions } from "./native-admission.js";
import { SUPERVISOR } from "./native-io.js";

/** Cancellation belongs to one native process, not to its output pipes. */
export async function execNative(
  container: Pick<Container, "exec">,
  argv: string[],
  options: ContainerExecOptions = {},
): Promise<ExecProcess> {
  const parent = options.signal;
  parent?.throwIfAborted();
  const controller = new AbortController();
  let observable = true;
  let signalled = false;
  const detach = () => {
    observable = false;
    parent?.removeEventListener("abort", abort);
  };
  const abort = () => {
    if (!observable || signalled) return;
    signalled = true;
    controller.abort(parent?.reason);
    parent?.removeEventListener("abort", abort);
  };
  parent?.addEventListener("abort", abort, { once: true });
  try {
    const active = nativeAdmissions.getStore()?.active;
    active?.assertRunning();
    const guardedArgv = !active
      ? argv
      : argv[1] === SUPERVISOR
        ? [
            argv[0] ?? "node",
            SUPERVISOR,
            argv[2] ?? "",
            JSON.stringify({
              ...JSON.parse(argv[3] ?? "{}"),
              expectedGeneration: active.generation,
            }),
          ]
        : [
            "node",
            SUPERVISOR,
            "active-exec",
            JSON.stringify({
              generation: active.generation,
              argv,
            }),
          ];
    // Listen during launch too. Attach exit observation before exposing the
    // handle to Files or a caller that might start draining its pipes.
    const process = await container.exec(guardedArgv, {
      ...options,
      signal: controller.signal,
    });
    void process.exitCode.then(detach, detach);
    // A rejected exit observation preserves its cause, but no longer permits
    // signalling a process whose lifetime we cannot establish.
    return {
      stdin: process.stdin,
      stdout: process.stdout,
      stderr: process.stderr,
      pid: process.pid,
      isPty: process.isPty,
      exitCode: process.exitCode,
      output: () => process.output(),
      resize: (cols, rows) => process.resize(cols, rows),
      kill: (signal) => {
        if (!observable || signalled) return;
        signalled = true;
        parent?.removeEventListener("abort", abort);
        process.kill(signal);
      },
    };
  } catch (error) {
    detach();
    throw error;
  }
}

/** Bound a local wait without signalling the process that produced it. */
export async function waitForNative<T>(
  work: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  let abort = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([work, cancelled]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
