ALTER TABLE "apps" ADD COLUMN "last_activity_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "apps" SET "last_activity_at" = "updated_at";--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "apps_workspace_active_activity_idx" ON "apps" USING btree ("workspace_id","last_activity_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "archived_at" IS NULL;