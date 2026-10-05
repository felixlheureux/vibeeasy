CREATE TABLE "production_databases" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"name" text NOT NULL,
	"jurisdiction" text NOT NULL,
	"read_replication" text NOT NULL,
	"provider_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "production_databases_account_name_unique" UNIQUE("account_id","name"),
	CONSTRAINT "production_databases_account_provider_unique" UNIQUE("account_id","provider_id"),
	CONSTRAINT "production_databases_account_check" CHECK ("production_databases"."account_id" ~ '^[0-9a-f]{32}$'),
	CONSTRAINT "production_databases_name_check" CHECK ("production_databases"."name" ~ '^projdb-[0-9a-hjkmnp-tv-z]{20}-(dev|test|prd)$'),
	CONSTRAINT "production_databases_config_check" CHECK ("production_databases"."jurisdiction" = 'none' AND "production_databases"."read_replication" = 'disabled'),
	CONSTRAINT "production_databases_ready_check" CHECK (("production_databases"."provider_id" IS NULL AND "production_databases"."ready_at" IS NULL) OR ("production_databases"."provider_id" IS NOT NULL AND "production_databases"."ready_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "production_databases" ADD CONSTRAINT "production_databases_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;