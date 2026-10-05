CREATE TABLE "production_migration_runs" (
	"deployment_id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"checkpoint_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"backup_sha256" char(64) NOT NULL,
	"manifest_sha256" char(64) NOT NULL,
	"manifest" jsonb NOT NULL,
	"status" text DEFAULT 'applying' NOT NULL,
	"applied_names" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "production_migration_runs_status_check" CHECK (("production_migration_runs"."status" IN ('applying', 'blocked') AND "production_migration_runs"."ready_at" IS NULL) OR ("production_migration_runs"."status" = 'ready' AND "production_migration_runs"."ready_at" IS NOT NULL)),
	CONSTRAINT "production_migration_runs_digest_check" CHECK ("production_migration_runs"."backup_sha256" ~ '^[0-9a-f]{64}$' AND "production_migration_runs"."manifest_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "source_checkpoint_id" uuid;--> statement-breakpoint
ALTER TABLE "production_migration_runs" ADD CONSTRAINT "production_migration_runs_deployment_fk" FOREIGN KEY ("project_id","deployment_id") REFERENCES "public"."deployments"("project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_migration_runs" ADD CONSTRAINT "production_migration_runs_checkpoint_fk" FOREIGN KEY ("project_id","checkpoint_id") REFERENCES "public"."development_checkpoints"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "production_migration_runs_project_fence" ON "production_migration_runs" USING btree ("project_id") WHERE "production_migration_runs"."status" <> 'ready';--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_source_checkpoint_fk" FOREIGN KEY ("project_id","source_checkpoint_id") REFERENCES "public"."development_checkpoints"("project_id","id") ON DELETE no action ON UPDATE no action;