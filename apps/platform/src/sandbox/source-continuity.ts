import { z } from "zod";
import { VibeEasyError } from "../errors.js";

const identity = z.object({
  checkpointId: z.uuid(),
  backupId: z.uuid(),
  commitSha: z.string().regex(/^[a-f0-9]{40}$/),
  archiveSha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type CheckpointCoverage = z.infer<typeof identity>;
export type ContinuityPosition = { generation: string; activity: number };
const stateSchema = z.object({
  generation: z.uuid().nullable(),
  activity: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  risk: z.boolean(),
  baselineRequired: z.boolean(),
  established: z.boolean(),
  resolvedColdRecoveryId: z.uuid().nullable(),
  coverage: identity
    .extend({
      generation: z.uuid(),
      activity: z.number().int().nonnegative(),
    })
    .nullable(),
});
export const SOURCE_CONTINUITY_KEY = "source-continuity";
export function continuityUnknown(reason: string) {
  return new VibeEasyError("workspace.source_continuity_unknown", {
    cause: new Error(reason),
  });
}

/** One bounded native-owner record. Missing/corrupt evidence never means covered. */
export class SourceContinuity {
  constructor(private readonly storage: DurableObjectStorage) {}

  private async read(store: DurableObjectStorage | DurableObjectTransaction) {
    const value = await store.get<unknown>(SOURCE_CONTINUITY_KEY);
    if (value === undefined) return null;
    const parsed = stateSchema.safeParse(value);
    if (!parsed.success) throw continuityUnknown("continuity_record_invalid");
    return parsed.data;
  }

  async admit(
    generation: string | null,
    bootstrap: boolean,
    baseline: {
      id: string;
      sha256: string;
      commitSha: string;
      checkpointId: string | undefined;
    } | null,
    externalRisk: boolean,
    coldRecoveryId?: string,
    sourceAbsent = false,
  ): Promise<void> {
    if (
      coldRecoveryId !== undefined &&
      !z.uuid().safeParse(coldRecoveryId).success
    )
      throw continuityUnknown("cold_recovery_identity_invalid");
    const risk = await this.storage.transaction(async (tx) => {
      let state = await this.read(tx);
      if (!state) {
        if (!bootstrap || baseline || externalRisk)
          throw continuityUnknown("continuity_evidence_missing");
        state = {
          generation,
          activity: 0,
          risk: false,
          baselineRequired: false,
          established: false,
          resolvedColdRecoveryId: null,
          coverage: null,
        };
      }
      const changed = state.generation !== generation;
      const coldRecovery =
        coldRecoveryId !== undefined &&
        state.resolvedColdRecoveryId !== coldRecoveryId;
      const initialBootstrap =
        bootstrap &&
        baseline === null &&
        !state.established &&
        state.coverage === null;
      if (
        externalRisk ||
        ((changed || coldRecovery || sourceAbsent) &&
          !initialBootstrap &&
          state.activity !== state.coverage?.activity)
      )
        state.risk = true;
      // A covered cold tree may recover only the exact selected immutable source.
      if (
        (changed || state.baselineRequired || coldRecovery || sourceAbsent) &&
        !initialBootstrap &&
        !state.risk &&
        (!baseline ||
          state.coverage?.checkpointId !== baseline.checkpointId ||
          state.coverage?.backupId !== baseline.id ||
          state.coverage.archiveSha256 !== baseline.sha256 ||
          state.coverage.commitSha !== baseline.commitSha)
      )
        state.risk = true;
      if ((changed || sourceAbsent) && !initialBootstrap)
        state.baselineRequired = true;
      // A modern no-native cold bookkeeping observation is not proof of loss.
      // The exact existing ready coverage can establish no uncovered work;
      // consume its identity once so later warm activity remains legitimate.
      if (coldRecovery && !state.risk)
        state.resolvedColdRecoveryId = coldRecoveryId;
      await tx.put(SOURCE_CONTINUITY_KEY, state);
      return state.risk;
    });
    if (risk) throw continuityUnknown("working_source_continuity_unverified");
  }

  /** Observe replacement even when another source operation wakes compute first. */
  async observe(generation: string): Promise<void> {
    await this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      if (!state) return; // Legacy state stays absent, not implicitly initialized.
      if (
        state.established &&
        state.generation !== null &&
        state.generation !== generation
      ) {
        if (state.activity !== state.coverage?.activity) state.risk = true;
        state.baselineRequired = true;
      }
      state.generation = generation;
      await tx.put(SOURCE_CONTINUITY_KEY, state);
    });
  }

  /** Warm prepared source does not depend on complete cold checkpoint history. */
  async requiresBaseline(
    generation: string | null,
    coldRecoveryId?: string,
  ): Promise<boolean> {
    const state = await this.read(this.storage);
    if (state?.risk)
      throw continuityUnknown("working_source_continuity_unverified");
    return (
      !state?.established ||
      state.baselineRequired ||
      state.generation !== generation ||
      (coldRecoveryId !== undefined &&
        state.resolvedColdRecoveryId !== coldRecoveryId)
    );
  }

  /** Passive readiness evidence; never resolves risk or advances a generation. */
  async prepared(generation: string): Promise<boolean> {
    const state = await this.read(this.storage);
    return (
      !!state &&
      state.established &&
      !state.risk &&
      state.generation === generation
    );
  }

  /** Persist before a potential writer, including failed/unknown commands. */
  async dirty(): Promise<void> {
    await this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      if (!state) return;
      if (state.activity === Number.MAX_SAFE_INTEGER)
        throw continuityUnknown("continuity_activity_exhausted");
      state.activity++;
      await tx.put(SOURCE_CONTINUITY_KEY, state);
    });
  }

  async position(generation: string): Promise<ContinuityPosition> {
    const state = await this.read(this.storage);
    if (!state || state.risk || state.generation !== generation)
      throw continuityUnknown("continuity_position_unverified");
    return { generation, activity: state.activity };
  }

  /** Complete preparation precedes every ordinary source acknowledgement/writer. */
  async establish(generation: string): Promise<void> {
    await this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      if (!state || state.risk || state.generation !== generation)
        throw continuityUnknown("prepared_source_continuity_unverified");
      state.established = true;
      await tx.put(SOURCE_CONTINUITY_KEY, state);
    });
  }

  /** Called only by the checkpoint owner after exact PostgreSQL finalization. */
  async cover(
    position: ContinuityPosition,
    checkpoint: CheckpointCoverage,
  ): Promise<boolean> {
    const verified = identity.parse(checkpoint);
    return this.storage.transaction(async (tx) => {
      const state = await this.read(tx);
      if (
        !state ||
        state.risk ||
        state.generation !== position.generation ||
        state.activity !== position.activity
      )
        return false;
      state.coverage = { ...verified, ...position };
      state.established = true;
      state.baselineRequired = false;
      await tx.put(SOURCE_CONTINUITY_KEY, state);
      return true;
    });
  }

  async covered(
    position: ContinuityPosition,
    checkpoint: CheckpointCoverage,
  ): Promise<boolean> {
    const state = await this.read(this.storage);
    const coverage = state?.coverage;
    return (
      !!coverage &&
      coverage.generation === position.generation &&
      coverage.activity === position.activity &&
      coverage.checkpointId === checkpoint.checkpointId &&
      coverage.backupId === checkpoint.backupId &&
      coverage.commitSha === checkpoint.commitSha &&
      coverage.archiveSha256 === checkpoint.archiveSha256
    );
  }
}
