import { z } from "zod";
import { productionDatabaseFailure } from "./production-database.js";
import {
  assertProductionDatabaseBinding,
  type ProductionDatabaseBinding,
} from "./production-database-binding.js";

// Application contract, not customer/environment configuration.
export const PRODUCTION_DATABASE_BINDING_NAME = "DB";
const artifactMetadata = z.strictObject({
  main_module: z.string().min(1),
  compatibility_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  compatibility_flags: z.array(z.string()).optional(),
});

function binding(capability: ProductionDatabaseBinding, accountId: string) {
  assertProductionDatabaseBinding(capability);
  if (
    capability.resourceScope !== accountId ||
    !z.uuid().safeParse(capability.resourceId).success
  )
    throw productionDatabaseFailure("binding_identity_mismatch");
  return {
    type: "d1" as const,
    name: PRODUCTION_DATABASE_BINDING_NAME,
    database_id: capability.resourceId,
  };
}

/** Artifact metadata only: customer bindings/keep_bindings/config are rejected, never merged. */
export function cloudflareProductionUploadMetadata(
  capability: ProductionDatabaseBinding | undefined,
  accountId: string,
  input: unknown,
) {
  const parsed = artifactMetadata.safeParse(input);
  if (!parsed.success)
    throw productionDatabaseFailure("binding_metadata_invalid");
  return {
    ...parsed.data,
    bindings: capability ? [binding(capability, accountId)] : [],
    keep_bindings: [] as string[],
  };
}

/** Fail closed after upload/inspection. A successful PUT alone does not prove env.DB. */
export function verifyCloudflareProductionDatabaseBinding(
  capability: ProductionDatabaseBinding | undefined,
  accountId: string,
  settings: unknown,
): void {
  const expected = capability ? binding(capability, accountId) : undefined;
  const parsed = z
    .object({
      bindings: z.array(
        z.object({
          name: z.string(),
          type: z.string(),
          database_id: z.string().optional(),
        }),
      ),
    })
    .safeParse(settings);
  if (!parsed.success)
    throw productionDatabaseFailure("binding_settings_invalid");
  const databases = parsed.data.bindings.filter(
    (item) =>
      item.name === PRODUCTION_DATABASE_BINDING_NAME || item.type === "d1",
  );
  if (
    expected
      ? databases.length !== 1 ||
        databases[0]?.name !== expected.name ||
        databases[0]?.type !== expected.type ||
        databases[0]?.database_id !== expected.database_id
      : databases.length !== 0
  )
    throw productionDatabaseFailure("binding_settings_mismatch");
}
