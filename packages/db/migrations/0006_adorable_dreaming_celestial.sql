CREATE TYPE "public"."development_db_snapshot_status" AS ENUM('staging', 'ready');--> statement-breakpoint
CREATE TABLE "development_db_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"sha256" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"format_version" integer NOT NULL,
	"status" "development_db_snapshot_status" DEFAULT 'staging' NOT NULL,
	"source_sha" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "development_db_snapshots_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "development_db_snapshots_project_content_unique" UNIQUE("project_id","sha256","format_version"),
	CONSTRAINT "development_db_snapshots_sha256_check" CHECK ("development_db_snapshots"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "development_db_snapshots_size_check" CHECK ("development_db_snapshots"."size_bytes" > 0),
	CONSTRAINT "development_db_snapshots_format_check" CHECK ("development_db_snapshots"."format_version" = 1),
	CONSTRAINT "development_db_snapshots_ready_check" CHECK (("development_db_snapshots"."status" = 'staging' AND "development_db_snapshots"."ready_at" IS NULL) OR ("development_db_snapshots"."status" = 'ready' AND "development_db_snapshots"."ready_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "development_db_snapshots" ADD CONSTRAINT "development_db_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "development_db_snapshots_project_status_idx" ON "development_db_snapshots" USING btree ("project_id","status");