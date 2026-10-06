CREATE TABLE "deployment_build_artifacts" (
	"deployment_id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"checkpoint_id" uuid NOT NULL,
	"source_backup_id" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"object_key" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"descriptor" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deployment_build_artifacts_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "deployment_build_artifacts_digest" CHECK ("deployment_build_artifacts"."fingerprint" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "deployment_build_artifacts_size" CHECK ("deployment_build_artifacts"."size_bytes" > 0 AND "deployment_build_artifacts"."size_bytes" <= 9007199254740991)
);
--> statement-breakpoint
ALTER TABLE "deployment_build_artifacts" ADD CONSTRAINT "deployment_build_artifacts_project_id_deployment_id_deployments_project_id_id_fk" FOREIGN KEY ("project_id","deployment_id") REFERENCES "public"."deployments"("project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_build_artifacts" ADD CONSTRAINT "deployment_build_artifacts_project_id_checkpoint_id_development_checkpoints_project_id_id_fk" FOREIGN KEY ("project_id","checkpoint_id") REFERENCES "public"."development_checkpoints"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_build_artifacts" ADD CONSTRAINT "deployment_build_artifacts_project_id_source_backup_id_development_source_backups_project_id_id_fk" FOREIGN KEY ("project_id","source_backup_id") REFERENCES "public"."development_source_backups"("project_id","id") ON DELETE no action ON UPDATE no action;