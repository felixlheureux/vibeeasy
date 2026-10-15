import { formatProjectId, type ProjectInternalId } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";

export type ProductionDatabaseEnvironment = "dev" | "test" | "prd";

/** Internal control-plane port. Never supplied to IDE or public transports. */
export interface ProductionDatabaseProvider {
  readonly accountId: string;
  list(
    name: string,
    signal: AbortSignal,
  ): Promise<readonly { id: string; name: string }[]>;
  create(
    name: string,
    signal: AbortSignal,
  ): Promise<ProductionDatabaseObservation>;
  get(
    id: string,
    signal: AbortSignal,
  ): Promise<ProductionDatabaseObservation | null>;
}

export interface ProductionDatabaseObservation {
  id: string;
  name: string;
  jurisdiction: string;
  readReplication: string;
}

/** Provider-neutral reference for later migration/binding capabilities. */
export interface ProductionDatabase {
  projectId: ProjectInternalId;
}

const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";

/** First 100 SHA-256 bits, following the resource-naming contract. */
export async function providerProjectToken(
  projectId: ProjectInternalId,
): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(formatProjectId(projectId)),
    ),
  );
  let token = "";
  for (let bit = 0; bit < 100; bit += 5) {
    const offset = bit % 8;
    const word =
      ((digest[Math.floor(bit / 8)] ?? 0) << 8) |
      (digest[Math.floor(bit / 8) + 1] ?? 0);
    token += alphabet[(word >> (11 - offset)) & 31];
  }
  return token;
}

export async function productionD1Name(
  projectId: ProjectInternalId,
  environment: ProductionDatabaseEnvironment,
): Promise<string> {
  return `projdb-${await providerProjectToken(projectId)}-${environment}`;
}

export function productionDatabaseFailure(
  reason: string,
  cause?: unknown,
): VibeEasyError {
  return new VibeEasyError("deployment.failed", {
    cause: cause ?? new Error(`production_database_${reason}`),
    diagnostic: { phase: "production_database", provider_failure_kind: reason },
  });
}

type Claim = typeof schema.productionDatabases.$inferSelect;

function validate(
  claim: Claim,
  observation: ProductionDatabaseObservation | null,
): asserts observation is ProductionDatabaseObservation {
  if (!observation) throw productionDatabaseFailure("missing");
  if (
    observation.name !== claim.name ||
    observation.jurisdiction !== claim.jurisdiction ||
    observation.readReplication !== claim.readReplication ||
    (claim.providerId !== null && observation.id !== claim.providerId) ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(observation.id)
  )
    throw productionDatabaseFailure("identity_conflict");
}

/** Trusted deployment caller resolves/authorizes the internal Project before ensure. */
export class ProductionDatabaseService {
  constructor(
    private readonly db: Database,
    private readonly provider: ProductionDatabaseProvider,
    private readonly environment: ProductionDatabaseEnvironment,
    private readonly operationTimeoutMs: number,
  ) {}

  /** Inspect an admitted phase without inserting a claim or issuing create. */
  async inspect(
    projectId: ProjectInternalId,
  ): Promise<"succeeded" | "unknown"> {
    try {
      const signal = AbortSignal.timeout(this.operationTimeoutMs);
      const [claim] = await this.db
        .select()
        .from(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, projectId))
        .limit(1);
      // Absence is not an admission receipt: a prior continuation may still run.
      if (!claim) return "unknown";
      if (
        claim.accountId !== this.provider.accountId ||
        claim.name !== (await productionD1Name(projectId, this.environment)) ||
        claim.jurisdiction !== "none" ||
        claim.readReplication !== "disabled"
      )
        throw productionDatabaseFailure("claim_conflict");
      const observed = claim.providerId
        ? await this.provider.get(claim.providerId, signal)
        : await this.reconcile(claim, signal);
      if (!observed && !claim.providerId) return "unknown";
      validate(claim, observed);
      await this.persist(claim, observed);
      return "succeeded";
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw productionDatabaseFailure("persistence_unknown");
    }
  }

  async ensure(projectId: ProjectInternalId): Promise<ProductionDatabase> {
    try {
      return await this.ensureClaim(projectId);
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      // Drizzle errors embed SQL parameters, including private provider identity.
      // A lost database acknowledgement may already have committed: inspect first.
      throw productionDatabaseFailure("persistence_unknown");
    }
  }

  private async ensureClaim(
    projectId: ProjectInternalId,
  ): Promise<ProductionDatabase> {
    const signal = AbortSignal.timeout(this.operationTimeoutMs);
    const name = await productionD1Name(projectId, this.environment);
    // Autocommit finishes before any provider call, including concurrent inserts.
    await this.db
      .insert(schema.productionDatabases)
      .values({
        projectId,
        accountId: this.provider.accountId,
        name,
        jurisdiction: "none",
        readReplication: "disabled",
      })
      .onConflictDoNothing();
    const [claim] = await this.db
      .select()
      .from(schema.productionDatabases)
      .where(eq(schema.productionDatabases.projectId, projectId))
      .limit(1);
    if (
      !claim ||
      claim.accountId !== this.provider.accountId ||
      claim.name !== name ||
      claim.jurisdiction !== "none" ||
      claim.readReplication !== "disabled"
    )
      throw productionDatabaseFailure("claim_conflict");

    if (claim.providerId) {
      validate(claim, await this.provider.get(claim.providerId, signal));
      return { projectId };
    }

    let observed = await this.reconcile(claim, signal);
    if (!observed) {
      let created: ProductionDatabaseObservation;
      try {
        created = await this.provider.create(claim.name, signal);
      } catch (error) {
        // Includes duplicate-name rejection and a lost response.
        // Never repeat POST in this invocation or invent a new identity.
        observed = await this.reconcile(claim, signal);
        if (!observed) throw error;
        created = observed;
      }
      validate(claim, created);
      // GET supplies the complete configuration and exact identity.
      observed = await this.provider.get(created.id, signal);
      validate({ ...claim, providerId: created.id }, observed);
    }
    validate(claim, observed);
    await this.persist(claim, observed);
    return { projectId };
  }

  private async persist(claim: Claim, observed: ProductionDatabaseObservation) {
    const [ready] = await this.db
      .update(schema.productionDatabases)
      .set({
        providerId: observed.id,
        readyAt: sql`coalesce(${schema.productionDatabases.readyAt}, now())`,
      })
      .where(
        and(
          eq(schema.productionDatabases.projectId, claim.projectId),
          eq(schema.productionDatabases.accountId, claim.accountId),
          eq(schema.productionDatabases.name, claim.name),
          or(
            isNull(schema.productionDatabases.providerId),
            eq(schema.productionDatabases.providerId, observed.id),
          ),
        ),
      )
      .returning();
    if (!ready) throw productionDatabaseFailure("identity_conflict");
  }

  private async reconcile(
    claim: Claim,
    signal: AbortSignal,
  ): Promise<ProductionDatabaseObservation | null> {
    const matches = (await this.provider.list(claim.name, signal)).filter(
      (item) => item.name === claim.name,
    );
    if (matches.length > 1) throw productionDatabaseFailure("multiple_matches");
    const match = matches[0];
    if (!match) return null;
    const observation = await this.provider.get(match.id, signal);
    validate({ ...claim, providerId: match.id }, observation);
    return observation;
  }
}
