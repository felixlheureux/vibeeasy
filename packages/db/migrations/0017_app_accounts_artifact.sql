-- Intentional pre-use App v1 cutover. The migrator holds one transaction; block
-- Project writers until both the zero-reference check and catalog update commit.
LOCK TABLE "projects" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "projects" WHERE "template_version_id" = '01995b6f-0000-7000-8000-000000000004') THEN
    RAISE EXCEPTION 'App v1 artifact cutover requires zero Project references';
  END IF;
  IF (SELECT "source_ref" FROM "project_template_versions" WHERE "id" = '01995b6f-0000-7000-8000-000000000004' AND "template_key" = 'app' AND "version" = '1') IS DISTINCT FROM 'app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76' THEN
    RAISE EXCEPTION 'App v1 artifact cutover requires the exact previous catalog descriptor';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "project_template_versions" DISABLE TRIGGER "project_template_versions_immutable";
--> statement-breakpoint
UPDATE "project_template_versions"
SET "source_ref" = 'app/1/sha256:003be03e22d64ab062e137d2310be0f4e0a04abfe1a9ace4d1791ead16c1228f', "accounts_enabled" = true
WHERE "id" = '01995b6f-0000-7000-8000-000000000004' AND "template_key" = 'app' AND "version" = '1';
--> statement-breakpoint
ALTER TABLE "project_template_versions" ENABLE TRIGGER "project_template_versions_immutable";
