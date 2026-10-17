CREATE TABLE "source_revision_pins" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"revision_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "source_revision_pins_purpose_check" CHECK ("source_revision_pins"."purpose" IN ('hydration', 'build', 'download', 'checkpoint'))
);
--> statement-breakpoint
CREATE TABLE "source_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"writer_epoch" bigint NOT NULL,
	"sequence" bigint NOT NULL,
	"captured_generation" bigint NOT NULL,
	"status" text DEFAULT 'claimed' NOT NULL,
	"ready_revision_id" uuid,
	"manifest_digest" text,
	"file_count" bigint,
	"total_bytes" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "source_revisions_project_id_unique" UNIQUE("project_id","id"),
	CONSTRAINT "source_revisions_project_sequence_unique" UNIQUE("project_id","sequence"),
	CONSTRAINT "source_revisions_project_ready_unique" UNIQUE("project_id","ready_revision_id"),
	CONSTRAINT "source_revisions_counter_check" CHECK ("source_revisions"."writer_epoch" > 0 AND "source_revisions"."sequence" > 0 AND "source_revisions"."captured_generation" >= 0),
	CONSTRAINT "source_revisions_status_check" CHECK ("source_revisions"."status" IN ('claimed', 'ready', 'superseded')),
	CONSTRAINT "source_revisions_manifest_check" CHECK (((("source_revisions"."manifest_digest" IS NULL AND "source_revisions"."file_count" IS NULL AND "source_revisions"."total_bytes" IS NULL) OR ("source_revisions"."manifest_digest" IS NOT NULL AND "source_revisions"."manifest_digest" ~ '^[0-9a-f]{64}$' AND "source_revisions"."file_count" IS NOT NULL AND "source_revisions"."file_count" >= 0 AND "source_revisions"."total_bytes" IS NOT NULL AND "source_revisions"."total_bytes" >= 0)) AND (("source_revisions"."status" = 'ready' AND "source_revisions"."ready_revision_id" IS NOT NULL AND "source_revisions"."ready_revision_id" = "source_revisions"."id" AND "source_revisions"."manifest_digest" IS NOT NULL AND "source_revisions"."ready_at" IS NOT NULL) OR ("source_revisions"."status" <> 'ready' AND "source_revisions"."ready_revision_id" IS NULL AND "source_revisions"."ready_at" IS NULL))))
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "latest_saved_source_revision_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "active_source_attempt_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "source_writer_epoch" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "source_save_sequence" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "source_revision_pins" ADD CONSTRAINT "source_revision_pins_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_revision_pins" ADD CONSTRAINT "source_revision_pins_project_revision_fk" FOREIGN KEY ("project_id","revision_id") REFERENCES "public"."source_revisions"("project_id","ready_revision_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_revisions" ADD CONSTRAINT "source_revisions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_latest_source_same_project_fk" FOREIGN KEY ("id","latest_saved_source_revision_id") REFERENCES "public"."source_revisions"("project_id","ready_revision_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_active_source_same_project_fk" FOREIGN KEY ("id","active_source_attempt_id") REFERENCES "public"."source_revisions"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_source_counters_check" CHECK ("projects"."source_writer_epoch" >= 0 AND "projects"."source_save_sequence" >= 0);