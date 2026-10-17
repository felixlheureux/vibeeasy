/** One bridge owns one language-server process and serializes semantic calls. */
type Token = string | number;
type Attempt = {
  previousToken: Token | undefined;
  token: Token | undefined;
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export function createProjectLoadTracker() {
  let activeToken: Token | undefined;
  let attempt: Attempt | undefined;
  let stopped: Error | undefined;

  function settle(error?: Error) {
    if (!attempt) return;
    const pending = attempt;
    attempt = undefined;
    clearTimeout(pending.timer);
    if (error) pending.reject(error);
    else pending.resolve();
  }

  return {
    arm(deadline: number): Promise<void> {
      if (stopped) throw stopped;
      if (attempt) throw new Error("project_load_already_armed");
      const previousToken = activeToken;
      let resolve!: () => void;
      let reject!: (error: Error) => void;
      const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
      // The caller may still be awaiting reloadProjects when this deadline fires.
      void promise.catch(() => {});
      const timer = setTimeout(() => settle(new Error("project_load_timeout")), Math.max(1, deadline - Date.now()));
      attempt = { previousToken, token: undefined, resolve, reject, timer };
      return promise;
    },
    progress(params: unknown) {
      if (!params || typeof params !== "object" || !("token" in params) || !("value" in params)) return;
      const { token, value } = params;
      if ((typeof token !== "string" && typeof token !== "number") || !value || typeof value !== "object") return;
      if ("kind" in value && value.kind === "begin" && "title" in value && value.title === "Initializing JS/TS language features…") {
        activeToken = token;
        if (attempt && token !== attempt.previousToken) attempt.token = token;
      } else if ("kind" in value && value.kind === "end") {
        if (token !== activeToken) return;
        activeToken = undefined;
        if (attempt?.token === token) settle();
      }
    },
    fail(error: Error) {
      stopped = error;
      settle(error);
    },
  };
}

export function createSourceSynchronizer(
  reloadProjects: (deadline: number) => Promise<unknown>,
  projectInfo: (file: string, deadline: number) => Promise<unknown>,
  projectLoads: ReturnType<typeof createProjectLoadTracker>,
) {
  let synchronizedGeneration = -1;
  return {
    currentGeneration: () => synchronizedGeneration,
    async ensure(sourceGeneration: number, openedFile: string, openFile: () => void | Promise<void>, deadline: number) {
      if (!Number.isSafeInteger(sourceGeneration) || sourceGeneration < 0)
        throw new Error("invalid_source_generation");
      if (sourceGeneration < synchronizedGeneration)
        throw new Error("stale_source_generation");
      if (sourceGeneration > synchronizedGeneration) {
        const loaded = projectLoads.arm(deadline);
        try {
          await openFile();
          await Promise.all([reloadProjects(deadline), loaded]);
        } catch (error) {
          projectLoads.fail(error instanceof Error ? error : new Error("semantic_sync_failed", { cause: error }));
          throw error;
        }
      } else await openFile();
      const info = await projectInfo(openedFile, deadline);
      if (!info || typeof info !== "object" || !("configFileName" in info) || typeof info.configFileName !== "string" ||
          ("languageServiceDisabled" in info && info.languageServiceDisabled === true))
        throw new Error("project_not_ready");
      synchronizedGeneration = sourceGeneration;
    },
  };
}
