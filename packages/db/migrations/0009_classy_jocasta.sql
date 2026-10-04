CREATE TABLE "development_source_backups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"provider_backup_id" uuid NOT NULL,
	"dir" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"format" text NOT NULL,
	"git_commit_sha" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "development_source_backups_provider_backup_id_unique" UNIQUE("provider_backup_id"),
	CONSTRAINT "development_source_backups_project_id_unique" UNIQUE("project_id","id"),
	CONSTRAINT "development_source_backups_dir_check" CHECK ("development_source_backups"."dir" = '/workspace/project'),
	CONSTRAINT "development_source_backups_size_check" CHECK ("development_source_backups"."size_bytes" > 0 AND "development_source_backups"."size_bytes" <= 9007199254740991),
	CONSTRAINT "development_source_backups_sha256_check" CHECK ("development_source_backups"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "development_source_backups_format_check" CHECK ("development_source_backups"."format" = 'tar+zstd/1'),
	CONSTRAINT "development_source_backups_git_sha_check" CHECK ("development_source_backups"."git_commit_sha" ~ '^[0-9a-f]{40}$')
);
--> statement-breakpoint
ALTER TABLE "development_source_backups" ADD CONSTRAINT "development_source_backups_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;