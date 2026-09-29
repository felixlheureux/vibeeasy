export function createSourceSynchronizer(
  reloadProjects: (deadline: number) => Promise<unknown>,
  projectInfo: (file: string, deadline: number) => Promise<unknown>,
): {
  currentGeneration(): number;
  ensure(sourceGeneration: number, openedFile: string, deadline: number): Promise<void>;
};
