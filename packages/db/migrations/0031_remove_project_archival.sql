DROP INDEX "projects_workspace_active_activity_idx";--> statement-breakpoint
CREATE INDEX "projects_workspace_activity_idx" ON "projects" USING btree ("workspace_id","last_activity_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "archived_at";