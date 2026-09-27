CREATE TABLE "project_template_publications" (
	"version_id" uuid PRIMARY KEY NOT NULL,
	"source_sha" text NOT NULL,
	"runtime_compatibility_version" integer NOT NULL,
	"backup_handle" jsonb NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_template_publications_sha_check" CHECK ("project_template_publications"."source_sha" ~ '^[0-9a-f]{40}$'),
	CONSTRAINT "project_template_publications_runtime_check" CHECK ("project_template_publications"."runtime_compatibility_version" > 0)
);
--> statement-breakpoint
ALTER TABLE "project_template_publications" ADD CONSTRAINT "project_template_publications_version_id_project_template_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."project_template_versions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER project_template_publications_immutable BEFORE UPDATE ON "project_template_publications" FOR EACH ROW EXECUTE FUNCTION prevent_template_version_mutation();
--> statement-breakpoint
CREATE FUNCTION require_published_template_activation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.active_version_id IS DISTINCT FROM OLD.active_version_id AND NEW.active_version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_template_publications p JOIN project_template_versions v ON v.id = p.version_id WHERE p.version_id = NEW.active_version_id AND v.template_key = NEW.key) THEN RAISE EXCEPTION 'Cannot activate an unverified template version'; END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER project_templates_verified_activation BEFORE UPDATE OF "active_version_id" ON "project_templates" FOR EACH ROW EXECUTE FUNCTION require_published_template_activation();
