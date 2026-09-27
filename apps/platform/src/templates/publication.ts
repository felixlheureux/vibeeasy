import { newUuidV7 } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import type { WorkspaceBackupHandle } from "../sandbox/backups.js";

const SHA = /^[0-9a-f]{40}$/;

export interface TemplatePublicationRuntime {
  prepare(
    sourceRepository: string,
    sourceSha: string,
  ): Promise<{
    backupHandle: WorkspaceBackupHandle;
    runtimeCompatibilityVersion: number;
  }>;
}

export class TemplatePublicationService {
  constructor(
    private readonly db: Database,
    private readonly runtime: TemplatePublicationRuntime,
  ) {}

  async publish(
    templateKey: string,
    version: string,
    sourceSha: string,
  ): Promise<{ versionId: string; status: "published" | "already_published" }> {
    if (
      !/^[a-z][a-z0-9-]{0,62}$/.test(templateKey) ||
      !/^[A-Za-z0-9._-]{1,64}$/.test(version) ||
      !SHA.test(sourceSha)
    ) {
      throw new Error("Invalid template publication selector");
    }
    let [selected] = await this.db
      .select()
      .from(schema.projectTemplateVersions)
      .where(
        and(
          eq(schema.projectTemplateVersions.templateKey, templateKey),
          eq(schema.projectTemplateVersions.version, version),
        ),
      )
      .limit(1);
    if (!selected) {
      const [source] = await this.db
        .select({
          sourceRepository: schema.projectTemplateVersions.sourceRepository,
        })
        .from(schema.projectTemplates)
        .innerJoin(
          schema.projectTemplateVersions,
          eq(
            schema.projectTemplates.activeVersionId,
            schema.projectTemplateVersions.id,
          ),
        )
        .where(eq(schema.projectTemplates.key, templateKey))
        .limit(1);
      if (!source) throw new Error("Template has no source repository");
      await this.db
        .insert(schema.projectTemplateVersions)
        .values({
          id: newUuidV7(),
          templateKey,
          version,
          sourceRepository: source.sourceRepository,
        })
        .onConflictDoNothing({
          target: [
            schema.projectTemplateVersions.templateKey,
            schema.projectTemplateVersions.version,
          ],
        });
      [selected] = await this.db
        .select()
        .from(schema.projectTemplateVersions)
        .where(
          and(
            eq(schema.projectTemplateVersions.templateKey, templateKey),
            eq(schema.projectTemplateVersions.version, version),
          ),
        )
        .limit(1);
      if (!selected) throw new Error("Template version creation failed");
    }
    const [prior] = await this.db
      .select()
      .from(schema.projectTemplatePublications)
      .where(eq(schema.projectTemplatePublications.versionId, selected.id))
      .limit(1);
    if (prior) {
      if (prior.sourceSha !== sourceSha)
        throw new Error(
          "Template version already published from another revision",
        );
      return { versionId: selected.id, status: "already_published" };
    }

    const { backupHandle, runtimeCompatibilityVersion } =
      await this.runtime.prepare(selected.sourceRepository, sourceSha);
    return await this.db.transaction(async (tx) => {
      const [template] = await tx
        .select()
        .from(schema.projectTemplates)
        .where(eq(schema.projectTemplates.key, templateKey))
        .for("update")
        .limit(1);
      if (!template) throw new Error("Template disappeared during publication");
      const [existing] = await tx
        .select()
        .from(schema.projectTemplatePublications)
        .where(eq(schema.projectTemplatePublications.versionId, selected.id))
        .limit(1);
      if (existing) {
        if (existing.sourceSha !== sourceSha)
          throw new Error(
            "Template version already published from another revision",
          );
        return {
          versionId: selected.id,
          status: "already_published" as const,
        };
      }
      const inserted = await tx
        .insert(schema.projectTemplatePublications)
        .values({
          versionId: selected.id,
          sourceSha,
          runtimeCompatibilityVersion,
          backupHandle,
        })
        .onConflictDoNothing({
          target: schema.projectTemplatePublications.versionId,
        })
        .returning({
          versionId: schema.projectTemplatePublications.versionId,
        });
      if (!inserted.length) {
        const [winner] = await tx
          .select()
          .from(schema.projectTemplatePublications)
          .where(eq(schema.projectTemplatePublications.versionId, selected.id))
          .limit(1);
        if (!winner || winner.sourceSha !== sourceSha)
          throw new Error(
            "Template version already published from another revision",
          );
        return {
          versionId: selected.id,
          status: "already_published" as const,
        };
      }
      await tx
        .update(schema.projectTemplates)
        .set({ activeVersionId: selected.id })
        .where(eq(schema.projectTemplates.key, templateKey));
      return { versionId: selected.id, status: "published" as const };
    });
  }
}
