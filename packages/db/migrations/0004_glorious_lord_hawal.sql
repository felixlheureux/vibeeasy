CREATE TABLE "beta_admissions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text,
	"token_hash" text,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"consumed_at" timestamp with time zone,
	"claimed_by_user_id" text,
	"note" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "beta_admissions_identifier_check" CHECK ("beta_admissions"."email" IS NOT NULL OR "beta_admissions"."token_hash" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "beta_admissions" ADD CONSTRAINT "beta_admissions_claimed_by_user_id_user_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "beta_admissions_token_hash_unique" ON "beta_admissions" USING btree ("token_hash") WHERE "beta_admissions"."token_hash" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "beta_admissions_email_idx" ON "beta_admissions" USING btree ("email");--> statement-breakpoint
CREATE INDEX "beta_admissions_claimed_by_user_id_idx" ON "beta_admissions" USING btree ("claimed_by_user_id");