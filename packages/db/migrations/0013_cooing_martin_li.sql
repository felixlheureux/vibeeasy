-- Preserve historical capability without inventing an enablement timestamp.
-- A temporary constant default also avoids UPDATE on immutable template versions.
ALTER TABLE "projects" ADD COLUMN "database_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "database_enabled_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "project_template_versions" ADD COLUMN "database_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
-- New records must explicitly declare/copy capability; no permanent fallback.
ALTER TABLE "projects" ALTER COLUMN "database_enabled" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "project_template_versions" ALTER COLUMN "database_enabled" DROP DEFAULT;
