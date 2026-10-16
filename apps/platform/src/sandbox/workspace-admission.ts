import { z } from "zod";

const ownerSchema = z.object({
  token: z.uuid(),
  operationId: z.uuid(),
  kind: z.enum(["exec", "other"]),
  epoch: z.number().int().safe().positive(),
  physicalGeneration: z.uuid().nullable(),
  executionId: z.uuid().nullable(),
  nativeActivity: z.enum(["none", "pending", "settled", "unknown"]),
  pendingNativeCount: z.number().int().safe().nonnegative(),
});
const stateSchema = z.object({
  epoch: z.number().int().safe().nonnegative(),
  sourceGeneration: z.number().int().safe().nonnegative(),
  owner: ownerSchema.nullable(),
  lastExecutionId: z.uuid().nullable().optional(),
  completion: z
    .object({ token: z.uuid(), epoch: z.number().int().safe() })
    .nullable(),
});

export type WorkspaceOwner = z.infer<typeof ownerSchema>;
export type WorkspaceCommandIntent = {
  executionId: string;
  projectId: string;
  ownerToken: string;
  effectId: string;
  generation: string;
  createdAt: number;
  deadlineMs: number;
  maxOutputBytes: number;
};
type State = z.infer<typeof stateSchema>;
const KEY = "workspace-admission";

const empty = (): State => ({
  epoch: 0,
  sourceGeneration: 0,
  owner: null,
  completion: null,
});

/** The ProjectSandbox's bounded foreground mutation control record. */
export class WorkspaceAdmission {
  constructor(private readonly storage: DurableObjectStorage) {}

  private async read(store: DurableObjectStorage | DurableObjectTransaction) {
    const raw = await store.get<unknown>(KEY);
    return raw === undefined ? empty() : stateSchema.parse(raw);
  }

  async inspect(): Promise<State> {
    return this.read(this.storage);
  }

  async claim(
    physicalGeneration: string | null,
    kind: "exec" | "other",
  ): Promise<
    | { status: "admitted"; owner: WorkspaceOwner }
    | { status: "busy"; owner: WorkspaceOwner }
  > {
    if (physicalGeneration !== null) z.uuid().parse(physicalGeneration);
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      if (state.owner) return { status: "busy", owner: state.owner };
      if (state.epoch === Number.MAX_SAFE_INTEGER)
        throw new Error("workspace_admission_epoch_exhausted");
      const owner: WorkspaceOwner = {
        token: crypto.randomUUID(),
        operationId: crypto.randomUUID(),
        kind,
        epoch: state.epoch + 1,
        physicalGeneration,
        executionId: null,
        nativeActivity: "none",
        pendingNativeCount: 0,
      };
      await tx.put(KEY, { ...state, epoch: owner.epoch, owner });
      return { status: "admitted", owner };
    });
  }

  async current(token: string): Promise<number | null> {
    const state = await this.read(this.storage);
    return state.owner?.token === token ? state.sourceGeneration : null;
  }

  async advance(token: string): Promise<number | null> {
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      if (state.owner?.token !== token) return null;
      if (state.sourceGeneration === Number.MAX_SAFE_INTEGER)
        throw new Error("source_generation_exhausted");
      state.sourceGeneration++;
      await tx.put(KEY, state);
      return state.sourceGeneration;
    });
  }

  async beginNative(
    token: string,
    generation: string | null,
  ): Promise<boolean> {
    if (generation !== null) z.uuid().parse(generation);
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      const owner = state.owner;
      if (
        !owner ||
        owner.token !== token ||
        owner.nativeActivity === "unknown" ||
        (owner.executionId !== null && owner.pendingNativeCount > 0)
      )
        return false;
      if (
        owner.physicalGeneration !== null &&
        generation !== null &&
        owner.physicalGeneration !== generation
      )
        return false;
      owner.physicalGeneration ??= generation;
      if (owner.pendingNativeCount === 0) owner.executionId = null;
      if (owner.pendingNativeCount === Number.MAX_SAFE_INTEGER)
        throw new Error("workspace_native_admission_exhausted");
      owner.pendingNativeCount++;
      owner.nativeActivity = "pending";
      await tx.put(KEY, state);
      return true;
    });
  }

  async command(intent: WorkspaceCommandIntent): Promise<boolean> {
    const { executionId, generation, ownerToken } = intent;
    z.uuid().parse(executionId);
    z.uuid().parse(generation);
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      const owner = state.owner;
      if (
        !owner ||
        owner.token !== ownerToken ||
        owner.nativeActivity !== "pending" ||
        (owner.physicalGeneration !== null &&
          owner.physicalGeneration !== generation) ||
        (await tx.get(`native-command:${executionId}`))
      )
        return false;
      owner.physicalGeneration = generation;
      owner.executionId = executionId;
      state.lastExecutionId = executionId;
      await tx.put(`native-command:${executionId}`, intent);
      await tx.put(KEY, state);
      return true;
    });
  }

  async pinGeneration(token: string, generation: string): Promise<boolean> {
    z.uuid().parse(generation);
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      const owner = state.owner;
      if (
        !owner ||
        owner.token !== token ||
        (owner.physicalGeneration !== null &&
          owner.physicalGeneration !== generation)
      )
        return false;
      owner.physicalGeneration = generation;
      await tx.put(KEY, state);
      return true;
    });
  }

  async settleNative(token: string, settled: boolean): Promise<boolean> {
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      const owner = state.owner;
      if (!owner || owner.token !== token) return false;
      if (
        owner.pendingNativeCount === 0 &&
        owner.nativeActivity === "unknown" &&
        owner.executionId &&
        settled
      ) {
        owner.nativeActivity = "settled";
        await tx.put(KEY, state);
        return true;
      }
      if (owner.pendingNativeCount < 1) return false;
      owner.pendingNativeCount--;
      owner.nativeActivity =
        !settled || owner.nativeActivity === "unknown"
          ? "unknown"
          : owner.pendingNativeCount > 0
            ? "pending"
            : "settled";
      await tx.put(KEY, state);
      return true;
    });
  }

  async release(token: string, epoch: number): Promise<boolean> {
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      const owner = state.owner;
      if (!owner || owner.token !== token || owner.epoch !== epoch)
        return false;
      if (owner.pendingNativeCount > 0 || owner.nativeActivity === "unknown")
        return false;
      state.owner = null;
      state.completion = { token, epoch };
      await tx.put(KEY, state);
      return true;
    });
  }

  async completion(token: string, epoch: number): Promise<boolean> {
    const state = await this.read(this.storage);
    return (
      state.completion?.token === token && state.completion.epoch === epoch
    );
  }

  /** Exact physical replacement settles only the old local writer identity. */
  async replacePhysical(
    token: string,
    epoch: number,
    previousGeneration: string,
    observedGeneration: string,
  ): Promise<boolean> {
    z.uuid().parse(previousGeneration);
    z.uuid().parse(observedGeneration);
    if (previousGeneration === observedGeneration) return false;
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      const owner = state.owner;
      if (
        !owner ||
        owner.token !== token ||
        owner.epoch !== epoch ||
        owner.physicalGeneration !== previousGeneration
      )
        return false;
      state.owner = null;
      state.completion = { token, epoch };
      await tx.put(KEY, state);
      return true;
    });
  }
}
