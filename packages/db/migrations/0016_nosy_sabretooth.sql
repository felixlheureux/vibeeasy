ALTER TABLE "projects" ADD COLUMN "accounts_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project_template_versions" ADD COLUMN "accounts_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Schema upgrade only: historical Projects stay false, including any App rows.
-- ALTER TABLE holds the catalog lock through the migrator's transaction, so no
-- concurrent runtime writer can enter while this trigger is disabled.
ALTER TABLE "project_template_versions" DISABLE TRIGGER "project_template_versions_immutable";
--> statement-breakpoint
UPDATE "project_template_versions" SET "accounts_enabled" = true
WHERE "id" = '01995b6f-0000-7000-8000-000000000004' AND "template_key" = 'app' AND "version" = '1';
--> statement-breakpoint
ALTER TABLE "project_template_versions" ENABLE TRIGGER "project_template_versions_immutable";
