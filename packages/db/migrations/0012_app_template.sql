-- Promote App without changing historical versions or existing Project selections.
INSERT INTO "project_templates" ("key") VALUES ('app');
--> statement-breakpoint
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref")
VALUES ('01995b6f-0000-7000-8000-000000000004', 'app', '1', 'app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76');
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000004' WHERE "key" = 'app';
