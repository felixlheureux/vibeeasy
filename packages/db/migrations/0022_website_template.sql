-- Publish Website without changing defaults or existing Project selections.
INSERT INTO "project_templates" ("key") VALUES ('website');
--> statement-breakpoint
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref", "database_enabled", "accounts_enabled")
VALUES ('01995b6f-0000-7000-8000-000000000007', 'website', '1', 'website/1/sha256:4289e1bf771afa0bc3979a5338f5a6a13aef3de4bddefd202f1e3ed87965b0c8', false, false);
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000007' WHERE "key" = 'website';
