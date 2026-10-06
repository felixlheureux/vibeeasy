CREATE TABLE "deployment_activations" (
	"deployment_id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"previous_deployment_id" uuid,
	"expected_etag" text,
	"generation" bigint NOT NULL,
	"applied_etag" text,
	"applied_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deployment_activations_generation_valid" CHECK ("deployment_activations"."generation" > 0 AND "deployment_activations"."generation" <= 9007199254740991),
	CONSTRAINT "deployment_activations_previous" CHECK (("deployment_activations"."previous_deployment_id" IS NULL) = ("deployment_activations"."expected_etag" IS NULL)),
	CONSTRAINT "deployment_activations_applied" CHECK (("deployment_activations"."applied_at" IS NULL) = ("deployment_activations"."applied_etag" IS NULL)),
	CONSTRAINT "deployment_activations_confirmed" CHECK ("deployment_activations"."confirmed_at" IS NULL OR "deployment_activations"."applied_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "deployment_activations" ADD CONSTRAINT "deployment_activations_deployment_id_deployment_candidates_deployment_id_fk" FOREIGN KEY ("deployment_id") REFERENCES "public"."deployment_candidates"("deployment_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_activations" ADD CONSTRAINT "deployment_activations_project_id_deployment_id_deployments_project_id_id_fk" FOREIGN KEY ("project_id","deployment_id") REFERENCES "public"."deployments"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_activations" ADD CONSTRAINT "deployment_activations_project_id_previous_deployment_id_deployments_project_id_id_fk" FOREIGN KEY ("project_id","previous_deployment_id") REFERENCES "public"."deployments"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deployment_activations_one_unconfirmed" ON "deployment_activations" USING btree ("project_id") WHERE "deployment_activations"."confirmed_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "deployment_activations_generation" ON "deployment_activations" USING btree ("project_id","generation");