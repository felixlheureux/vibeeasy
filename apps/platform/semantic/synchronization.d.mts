export function createProjectLoadTracker(): {
  arm(deadline: number): Promise<void>;
  progress(params: unknown): void;
  fail(error: Error): void;
};
export function createSourceSynchronizer(
  reloadProjects: (deadline: number) => Promise<unknown>,
  projectInfo: (file: string, deadline: number) => Promise<unknown>,
  projectLoads: ReturnType<typeof createProjectLoadTracker>,
): {
  currentGeneration(): number;
  ensure(sourceGeneration: number, openedFile: string, openFile: () => void, deadline: number): Promise<void>;
};
