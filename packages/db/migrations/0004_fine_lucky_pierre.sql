CREATE TYPE "public"."deployment_step_key" AS ENUM('build', 'database', 'migrate', 'publish', 'health', 'activate');--> statement-breakpoint
CREATE TYPE "public"."deployment_step_status" AS ENUM('pending', 'running', 'succeeded', 'failed', 'reconciling', 'skipped');--> statement-breakpoint
ALTER TYPE "public"."deployment_status" ADD VALUE 'reconciling';--> statement-breakpoint
CREATE TABLE "deployment_steps" (
	"deployment_id" uuid NOT NULL,
	"key" "deployment_step_key" NOT NULL,
	"status" "deployment_step_status" DEFAULT 'pending' NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"retry_safe" boolean DEFAULT false NOT NULL,
	"error_code" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "deployment_steps_deployment_id_key_pk" PRIMARY KEY("deployment_id","key"),
	CONSTRAINT "deployment_steps_attempt_nonnegative" CHECK ("deployment_steps"."attempt" >= 0),
	CONSTRAINT "deployment_steps_retry_safe_failed" CHECK (NOT "deployment_steps"."retry_safe" OR "deployment_steps"."status" = 'failed')
);
--> statement-breakpoint
ALTER TABLE "deployments" DROP CONSTRAINT "deployments_source_required";--> statement-breakpoint
ALTER TABLE "deployments" DROP CONSTRAINT "deployments_source_sha_check";--> statement-breakpoint
ALTER TABLE "deployments" ALTER COLUMN "source_checkpoint_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "cancel_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deployment_steps" ADD CONSTRAINT "deployment_steps_deployment_id_deployments_id_fk" FOREIGN KEY ("deployment_id") REFERENCES "public"."deployments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployments" DROP COLUMN "source_sha";