-- Publish Basic without changing App defaults or any existing Project selection.
INSERT INTO "project_templates" ("key") VALUES ('basic');
--> statement-breakpoint
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref", "database_enabled", "accounts_enabled")
VALUES ('01995b6f-0000-7000-8000-000000000006', 'basic', '1', 'basic/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d', false, false);
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000006' WHERE "key" = 'basic';
