-- Template bootstrap and invariants not represented by Drizzle's schema snapshot.
INSERT INTO "project_templates" ("key") VALUES ('starter');
--> statement-breakpoint
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref")
VALUES ('01995b6f-0000-7000-8000-000000000001', 'starter', '1', 'starter/1/sha256:a753c8c903138da3a04fbbe83ccf379dc496856207e987b1de8489491568babd');
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000001' WHERE "key" = 'starter';
--> statement-breakpoint
CREATE FUNCTION prevent_template_version_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Template versions are immutable'; END $$;
--> statement-breakpoint
CREATE TRIGGER project_template_versions_immutable BEFORE UPDATE ON "project_template_versions" FOR EACH ROW EXECUTE FUNCTION prevent_template_version_mutation();
--> statement-breakpoint
CREATE FUNCTION prevent_project_template_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.template_version_id IS DISTINCT FROM OLD.template_version_id THEN RAISE EXCEPTION 'Project template version is immutable'; END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER projects_template_version_immutable BEFORE UPDATE OF "template_version_id" ON "projects" FOR EACH ROW EXECUTE FUNCTION prevent_project_template_change();
--> statement-breakpoint
CREATE FUNCTION require_same_template_activation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.active_version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_template_versions v WHERE v.id = NEW.active_version_id AND v.template_key = NEW.key) THEN RAISE EXCEPTION 'Active template version must belong to this template'; END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER project_templates_same_template_activation BEFORE INSERT OR UPDATE OF "active_version_id", "key" ON "project_templates" FOR EACH ROW EXECUTE FUNCTION require_same_template_activation();
