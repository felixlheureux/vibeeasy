-- Retain Website v1 for existing Projects; activate v2 for new Projects.
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref", "database_enabled", "accounts_enabled")
VALUES ('01995b6f-0000-7000-8000-000000000009', 'website', '2', 'website/2/sha256:c761d283e30c5a47888bac1836269ef8c8808e94d4c14e503c709bf627a6397d', false, false);
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000009' WHERE "key" = 'website';
