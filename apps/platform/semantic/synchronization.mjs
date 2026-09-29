/** The bridge serializes calls; this state belongs to one language-server process. */
export function createSourceSynchronizer(reloadProjects, projectInfo) {
  let synchronizedGeneration = -1;
  return {
    currentGeneration: () => synchronizedGeneration,
    async ensure(sourceGeneration, openedFile, deadline) {
      if (!Number.isSafeInteger(sourceGeneration) || sourceGeneration < 0)
        throw new Error("invalid_source_generation");
      if (sourceGeneration < synchronizedGeneration)
        throw new Error("stale_source_generation");
      if (sourceGeneration > synchronizedGeneration)
        await reloadProjects(deadline);
      // A request/response for the open file is the barrier. Progress may begin
      // after reloadProjects returns, so its current boolean state proves nothing.
      const info = await projectInfo(openedFile, deadline);
      if (!info || typeof info.configFileName !== "string" || info.languageServiceDisabled === true)
        throw new Error("project_not_ready");
      synchronizedGeneration = sourceGeneration;
    },
  };
}
