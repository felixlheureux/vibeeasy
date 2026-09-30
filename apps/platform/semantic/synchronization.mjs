/** One bridge owns one language-server process and serializes semantic calls. */
export function createProjectLoadTracker() {
  let activeToken;
  let attempt;
  let stopped;

  function settle(error) {
    if (!attempt) return;
    const pending = attempt;
    attempt = undefined;
    clearTimeout(pending.timer);
    if (error) pending.reject(error);
    else pending.resolve();
  }

  return {
    arm(deadline) {
      if (stopped) throw stopped;
      if (attempt) throw new Error("project_load_already_armed");
      // A pre-existing progress cycle cannot prove that this attempt reloaded.
      const previousToken = activeToken;
      let resolve;
      let reject;
      const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
      // The caller may still be awaiting reloadProjects when this deadline fires.
      promise.catch(() => {});
      const timer = setTimeout(() => settle(new Error("project_load_timeout")), Math.max(1, deadline - Date.now()));
      attempt = { previousToken, token: undefined, resolve, reject, timer };
      return promise;
    },
    progress(params) {
      const { token, value } = params ?? {};
      if ((typeof token !== "string" && typeof token !== "number") || !value) return;
      if (value.kind === "begin" && value.title === "Initializing JS/TS language features…") {
        activeToken = token;
        if (attempt && token !== attempt.previousToken) attempt.token = token;
      } else if (value.kind === "end") {
        if (token !== activeToken) return;
        activeToken = undefined;
        if (attempt?.token === token) settle();
      }
    },
    fail(error) {
      stopped = error;
      settle(error);
    },
  };
}

export function createSourceSynchronizer(reloadProjects, projectInfo, projectLoads) {
  let synchronizedGeneration = -1;
  return {
    currentGeneration: () => synchronizedGeneration,
    async ensure(sourceGeneration, openedFile, openFile, deadline) {
      if (!Number.isSafeInteger(sourceGeneration) || sourceGeneration < 0)
        throw new Error("invalid_source_generation");
      if (sourceGeneration < synchronizedGeneration)
        throw new Error("stale_source_generation");
      if (sourceGeneration > synchronizedGeneration) {
        // Arm before didOpen and reloadProjects: both can start asynchronous loading.
        const loaded = projectLoads.arm(deadline);
        try {
          openFile();
          // Attach to both promises now, including when reload fails first.
          await Promise.all([reloadProjects(deadline), loaded]);
        } catch (error) {
          projectLoads.fail(error);
          throw error;
        }
      } else openFile();
      const info = await projectInfo(openedFile, deadline);
      if (!info || typeof info.configFileName !== "string" || info.languageServiceDisabled === true)
        throw new Error("project_not_ready");
      synchronizedGeneration = sourceGeneration;
    },
  };
}
