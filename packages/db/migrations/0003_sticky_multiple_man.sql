ALTER TABLE "deployments" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "deployments" ALTER COLUMN "status" SET DEFAULT 'queued'::text;--> statement-breakpoint
UPDATE "deployments" SET "status" = 'succeeded' WHERE "status" = 'active';--> statement-breakpoint
DROP TYPE "public"."deployment_status";--> statement-breakpoint
CREATE TYPE "public"."deployment_status" AS ENUM('queued', 'building', 'deploying', 'succeeded', 'failed', 'cancelled');--> statement-breakpoint
ALTER TABLE "deployments" ALTER COLUMN "status" SET DEFAULT 'queued'::"public"."deployment_status";--> statement-breakpoint
ALTER TABLE "deployments" ALTER COLUMN "status" SET DATA TYPE "public"."deployment_status" USING "status"::"public"."deployment_status";--> statement-breakpoint
CREATE UNIQUE INDEX "deployments_app_id_id_unique" ON "deployments" USING btree ("app_id","id");--> statement-breakpoint
ALTER TABLE "apps" ADD CONSTRAINT "apps_active_deployment_same_app_fk" FOREIGN KEY ("id","active_deployment_id") REFERENCES "public"."deployments"("app_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deployments_app_id_created_at_idx" ON "deployments" USING btree ("app_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "deployments_workflow_instance_id_unique" ON "deployments" USING btree ("workflow_instance_id") WHERE "deployments"."workflow_instance_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_source_sha_check" CHECK ("deployments"."source_sha" ~ '^[0-9a-f]{40}$');
