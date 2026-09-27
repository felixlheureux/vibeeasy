ALTER TABLE "projects" ADD COLUMN "workspace_bootstrap_claimed_at" timestamp with time zone;
UPDATE "projects" SET "workspace_bootstrap_claimed_at" = now();
