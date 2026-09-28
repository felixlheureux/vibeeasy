DROP TRIGGER IF EXISTS project_templates_verified_activation ON "project_templates";--> statement-breakpoint
DROP FUNCTION IF EXISTS require_published_template_activation();--> statement-breakpoint
DROP TABLE IF EXISTS "project_workspace_snapshots";--> statement-breakpoint
DROP TABLE IF EXISTS "project_template_publications";--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN IF EXISTS "workspace_bootstrap_claimed_at";--> statement-breakpoint
CREATE FUNCTION require_same_template_activation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.active_version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_template_versions v WHERE v.id = NEW.active_version_id AND v.template_key = NEW.key) THEN RAISE EXCEPTION 'Active template version must belong to this template'; END IF; RETURN NEW; END $$;--> statement-breakpoint
CREATE TRIGGER project_templates_same_template_activation BEFORE INSERT OR UPDATE OF "active_version_id", "key" ON "project_templates" FOR EACH ROW EXECUTE FUNCTION require_same_template_activation();
