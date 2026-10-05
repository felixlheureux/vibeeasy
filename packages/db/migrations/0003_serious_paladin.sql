ALTER TYPE "public"."deployment_status" ADD VALUE 'superseded';--> statement-breakpoint
ALTER TABLE "deployments" ALTER COLUMN "source_sha" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "workflow_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "development_checkpoints" ADD COLUMN "reason" text DEFAULT 'automatic' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "desired_deployment_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_desired_deployment_same_project_fk" FOREIGN KEY ("id","desired_deployment_id") REFERENCES "public"."deployments"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_source_checkpoint_unique" UNIQUE("source_checkpoint_id");--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_source_required" CHECK ("deployments"."source_checkpoint_id" IS NOT NULL OR "deployments"."source_sha" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "development_checkpoints" ADD CONSTRAINT "development_checkpoints_reason_check" CHECK ("development_checkpoints"."reason" IN ('manual', 'automatic'));