import { randomUUID } from "node:crypto";

export function createRunId(): string {
  return `cloud-${randomUUID().slice(0, 8)}`;
}

export async function runCleanup(actions: Array<() => Promise<void>>) {
  const errors: unknown[] = [];
  for (const action of actions.reverse()) {
    try {
      await action();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) {
    throw new AggregateError(
      errors,
      `CLEANUP: ${errors.length} cleanup action(s) failed`,
    );
  }
}
