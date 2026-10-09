ALTER TABLE "project_template_versions" ADD COLUMN "database_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project_templates" ADD COLUMN "create_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project_template_versions" ADD CONSTRAINT "project_template_versions_database_policy_check" CHECK (NOT "project_template_versions"."database_required" OR "project_template_versions"."database_enabled");
--> statement-breakpoint
-- Ordinary migration transaction retains the ALTER TABLE locks until commit.
-- Backfill only new policy; immutable source/default/accounts bytes stay unchanged.
ALTER TABLE "project_template_versions" DISABLE TRIGGER "project_template_versions_immutable";
--> statement-breakpoint
UPDATE "project_template_versions" SET "database_required" = true WHERE "template_key" = 'app';
--> statement-breakpoint
ALTER TABLE "project_template_versions" ENABLE TRIGGER "project_template_versions_immutable";
--> statement-breakpoint
UPDATE "project_templates" SET "create_enabled" = true WHERE "key" IN ('app', 'basic', 'website', 'game');
