-- Publish Game without changing defaults or existing Project selections.
INSERT INTO "project_templates" ("key") VALUES ('game');
--> statement-breakpoint
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref", "database_enabled", "accounts_enabled")
VALUES ('01995b6f-0000-7000-8000-000000000008', 'game', '1', 'game/1/sha256:95ecdca17c8a6222a4936c84e7dc442a5396f90f58291bcaf98e83ba7e6e1190', false, false);
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000008' WHERE "key" = 'game';
