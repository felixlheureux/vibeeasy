CREATE TABLE "project_workspace_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"source_sha" text NOT NULL,
	"dependency_fingerprint" text NOT NULL,
	"runtime_compatibility_version" integer NOT NULL,
	"backup_handle" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_workspace_snapshots_project_sha_unique" UNIQUE("project_id","source_sha"),
	CONSTRAINT "project_workspace_snapshots_sha_check" CHECK ("project_workspace_snapshots"."source_sha" ~ '^[0-9a-f]{40}$'),
	CONSTRAINT "project_workspace_snapshots_fingerprint_check" CHECK ("project_workspace_snapshots"."dependency_fingerprint" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "project_workspace_snapshots_runtime_check" CHECK ("project_workspace_snapshots"."runtime_compatibility_version" > 0)
);
--> statement-breakpoint
ALTER TABLE "project_workspace_snapshots" ADD CONSTRAINT "project_workspace_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_workspace_snapshots_project_created_idx" ON "project_workspace_snapshots" USING btree ("project_id","created_at" DESC NULLS LAST);