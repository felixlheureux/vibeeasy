CREATE TYPE "public"."development_checkpoint_status" AS ENUM('staged', 'ready');--> statement-breakpoint
CREATE TABLE "development_checkpoints" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"source_sha" varchar(40) NOT NULL,
	"sequence" bigint NOT NULL,
	"status" "development_checkpoint_status" DEFAULT 'staged' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "development_checkpoints_project_id_unique" UNIQUE("project_id","id"),
	CONSTRAINT "development_checkpoints_project_sequence_unique" UNIQUE("project_id","sequence"),
	CONSTRAINT "development_checkpoints_source_sha_check" CHECK ("development_checkpoints"."source_sha" ~ '^[0-9a-f]{40}$'),
	CONSTRAINT "development_checkpoints_ready_check" CHECK (("development_checkpoints"."status" = 'staged' AND "development_checkpoints"."ready_at" IS NULL) OR ("development_checkpoints"."status" = 'ready' AND "development_checkpoints"."ready_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "current_development_checkpoint_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "development_checkpoint_sequence" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "development_db_snapshots" ADD CONSTRAINT "development_db_snapshots_project_id_unique" UNIQUE("project_id","id");--> statement-breakpoint
ALTER TABLE "development_checkpoints" ADD CONSTRAINT "development_checkpoints_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "development_checkpoints" ADD CONSTRAINT "development_checkpoints_project_snapshot_fk" FOREIGN KEY ("project_id","snapshot_id") REFERENCES "public"."development_db_snapshots"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "development_checkpoints_project_status_idx" ON "development_checkpoints" USING btree ("project_id","status");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_current_checkpoint_same_project_fk" FOREIGN KEY ("id","current_development_checkpoint_id") REFERENCES "public"."development_checkpoints"("project_id","id") ON DELETE no action ON UPDATE no action;
