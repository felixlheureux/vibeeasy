CREATE TABLE "deployment_candidates" (
	"deployment_id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"namespace" text NOT NULL,
	"script_name" text NOT NULL,
	"artifact_fingerprint" text NOT NULL,
	"database_id" uuid NOT NULL,
	"upload_started_at" timestamp with time zone,
	"provider_tag" text,
	"provider_etag" text,
	"ready_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deployment_candidates_identity" UNIQUE("account_id","namespace","script_name"),
	CONSTRAINT "deployment_candidates_fingerprint" CHECK ("deployment_candidates"."artifact_fingerprint" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "deployment_candidates_ready" CHECK (("deployment_candidates"."ready_at" IS NULL AND "deployment_candidates"."provider_tag" IS NULL AND "deployment_candidates"."provider_etag" IS NULL) OR ("deployment_candidates"."ready_at" IS NOT NULL AND "deployment_candidates"."upload_started_at" IS NOT NULL AND "deployment_candidates"."provider_tag" IS NOT NULL AND "deployment_candidates"."provider_etag" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "deployment_candidates" ADD CONSTRAINT "deployment_candidates_deployment_id_deployment_build_artifacts_deployment_id_fk" FOREIGN KEY ("deployment_id") REFERENCES "public"."deployment_build_artifacts"("deployment_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_candidates" ADD CONSTRAINT "deployment_candidates_project_id_deployment_id_deployments_project_id_id_fk" FOREIGN KEY ("project_id","deployment_id") REFERENCES "public"."deployments"("project_id","id") ON DELETE no action ON UPDATE no action;