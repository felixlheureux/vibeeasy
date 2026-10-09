-- Refuse retirement while any active or archived Project still owns this source.
-- The migrator transaction holds these locks through catalog/default changes.
LOCK TABLE "projects", "project_templates", "project_template_versions" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM projects p JOIN project_template_versions v ON v.id = p.template_version_id
    WHERE v.template_key = 'starter'
  ) THEN RAISE EXCEPTION 'Starter retirement requires zero Project references'; END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "template_version_id" SET DEFAULT '01995b6f-0000-7000-8000-000000000004';
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = NULL WHERE "key" = 'starter';
--> statement-breakpoint
DELETE FROM "project_template_versions" WHERE "template_key" = 'starter';
--> statement-breakpoint
DELETE FROM "project_templates" WHERE "key" = 'starter';
