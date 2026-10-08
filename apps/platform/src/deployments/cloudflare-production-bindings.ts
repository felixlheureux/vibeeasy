import { z } from "zod";
import { productionDatabaseFailure } from "./production-database.js";
import {
  assertProductionDatabaseBinding,
  type ProductionDatabaseBinding,
} from "./production-database-binding.js";
import type { LiveAppAuth } from "./publication.js";
import { publicationFailure } from "./publication.js";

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
  auth?: LiveAppAuth,
) {
  const parsed = artifactMetadata.safeParse(input);
  if (!parsed.success)
    throw productionDatabaseFailure("binding_metadata_invalid");
  return {
    ...parsed.data,
    bindings: [
      ...(capability ? [binding(capability, accountId)] : []),
      ...(auth
        ? [
            {
              type: "secret_text" as const,
              name: "BETTER_AUTH_SECRET",
              text: auth.secret,
            },
            {
              type: "plain_text" as const,
              name: "VIBEEASY_APP_ORIGIN",
              text: auth.origin,
            },
            ...(auth.verifier
              ? [
                  {
                    type: "plain_text" as const,
                    name: "VIBEEASY_INTERNAL_ACCOUNTS",
                    text: auth.verifier,
                  },
                ]
              : []),
          ]
        : []),
    ],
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

/** Inspect secret identity/type only. Never access a secret value from provider settings. */
export function verifyCloudflareProductionAuthBindings(
  auth: LiveAppAuth | undefined,
  settings: { bindings: { name: string; type: string; text?: string }[] },
): void {
  const bindings = settings.bindings.filter(
    (b) =>
      b.name === "BETTER_AUTH_SECRET" ||
      b.name === "VIBEEASY_APP_ORIGIN" ||
      b.name === "VIBEEASY_INTERNAL_ACCOUNTS",
  );
  const secret = bindings.filter((b) => b.name === "BETTER_AUTH_SECRET");
  const origin = bindings.filter((b) => b.name === "VIBEEASY_APP_ORIGIN");
  const verifier = bindings.filter(
    (b) => b.name === "VIBEEASY_INTERNAL_ACCOUNTS",
  );
  if (
    auth
      ? bindings.length !== (auth.verifier ? 3 : 2) ||
        (auth.verifier
          ? verifier.length !== 1 ||
            verifier[0]?.type !== "plain_text" ||
            verifier[0]?.text !== auth.verifier
          : verifier.length !== 0) ||
        secret.length !== 1 ||
        secret[0]?.type !== "secret_text" ||
        origin.length !== 1 ||
        origin[0]?.type !== "plain_text" ||
        origin[0]?.text !== auth.origin
      : bindings.length !== 0
  )
    throw publicationFailure("publication_auth_settings_mismatch", "never");
}
