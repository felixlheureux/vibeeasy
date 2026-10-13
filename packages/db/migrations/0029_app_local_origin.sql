-- Human-authorized App v1 local-origin artifact replacement. No Project deletion. The migrator holds one transaction; block
-- Project writers until both the zero-reference check and catalog update commit.
LOCK TABLE "projects" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "projects" WHERE "template_version_id" = '01995b6f-0000-7000-8000-000000000004') THEN
    RAISE EXCEPTION 'App v1 artifact cutover requires zero Project references';
  END IF;
  IF (SELECT "source_ref" FROM "project_template_versions" WHERE "id" = '01995b6f-0000-7000-8000-000000000004' AND "template_key" = 'app' AND "version" = '1') IS DISTINCT FROM 'app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0' THEN
    RAISE EXCEPTION 'App v1 artifact cutover requires the exact previous catalog descriptor';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "project_template_versions" DISABLE TRIGGER "project_template_versions_immutable";
--> statement-breakpoint
UPDATE "project_template_versions"
SET "source_ref" = 'app/1/sha256:3b02ebd05a03590e9a078101bea2aee77e1918e779fa6828aa94318c96d3142e'
WHERE "id" = '01995b6f-0000-7000-8000-000000000004' AND "template_key" = 'app' AND "version" = '1';
--> statement-breakpoint
ALTER TABLE "project_template_versions" ENABLE TRIGGER "project_template_versions_immutable";
