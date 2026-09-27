CREATE TABLE "project_template_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"template_key" text NOT NULL,
	"version" text NOT NULL,
	"source_repository" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_template_versions_key_version_unique" UNIQUE("template_key","version")
);
--> statement-breakpoint
CREATE TABLE "project_templates" (
	"key" text PRIMARY KEY NOT NULL,
	"active_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "project_templates" ("key") VALUES ('starter');--> statement-breakpoint
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_repository")
VALUES ('01995b6f-0000-7000-8000-000000000001', 'starter', '1', 'vibeeasy/starter');--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000001' WHERE "key" = 'starter';--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "template_version_id" uuid;--> statement-breakpoint
UPDATE "projects" SET "template_version_id" = '01995b6f-0000-7000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "template_version_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "template_version_id" SET DEFAULT '01995b6f-0000-7000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "project_template_versions" ADD CONSTRAINT "project_template_versions_template_key_project_templates_key_fk" FOREIGN KEY ("template_key") REFERENCES "public"."project_templates"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_template_version_id_project_template_versions_id_fk" FOREIGN KEY ("template_version_id") REFERENCES "public"."project_template_versions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_templates" ADD CONSTRAINT "project_templates_active_version_id_project_template_versions_id_fk" FOREIGN KEY ("active_version_id") REFERENCES "public"."project_template_versions"("id");
--> statement-breakpoint
CREATE FUNCTION prevent_template_version_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Template versions are immutable'; END $$;
--> statement-breakpoint
CREATE TRIGGER project_template_versions_immutable BEFORE UPDATE ON "project_template_versions" FOR EACH ROW EXECUTE FUNCTION prevent_template_version_mutation();
--> statement-breakpoint
CREATE FUNCTION prevent_project_template_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.template_version_id IS DISTINCT FROM OLD.template_version_id THEN RAISE EXCEPTION 'Project template version is immutable'; END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER projects_template_version_immutable BEFORE UPDATE OF "template_version_id" ON "projects" FOR EACH ROW EXECUTE FUNCTION prevent_project_template_change();
