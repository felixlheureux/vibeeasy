-- Retain starter v1 and existing Project selections; new Projects select v2.
INSERT INTO "project_template_versions" ("id", "template_key", "version", "source_ref")
VALUES ('01995b6f-0000-7000-8000-000000000002', 'starter', '2', 'starter/2/sha256:3aed49d8b8ca05d52ef3de9cec7f442a01632beb6844d27646550fa2f6695c73');
--> statement-breakpoint
UPDATE "project_templates" SET "active_version_id" = '01995b6f-0000-7000-8000-000000000002' WHERE "key" = 'starter';
