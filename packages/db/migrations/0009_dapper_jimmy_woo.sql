CREATE TABLE "dashboard_handoffs" (
	"id" text PRIMARY KEY NOT NULL,
	"browser_hash" text NOT NULL,
	"auth_browser_hash" text,
	"audience" text NOT NULL,
	"return_path" text NOT NULL,
	"expected_user_id" text,
	"user_id" text,
	"receipt_hash" text,
	"one_time_token" text,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "dashboard_handoffs_browser_hash_unique" UNIQUE("browser_hash"),
	CONSTRAINT "dashboard_handoffs_ready" CHECK (("dashboard_handoffs"."receipt_hash" IS NULL AND "dashboard_handoffs"."one_time_token" IS NULL AND "dashboard_handoffs"."user_id" IS NULL) OR ("dashboard_handoffs"."receipt_hash" IS NOT NULL AND "dashboard_handoffs"."one_time_token" IS NOT NULL AND "dashboard_handoffs"."user_id" IS NOT NULL AND "dashboard_handoffs"."auth_browser_hash" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "dashboard_handoffs" ADD CONSTRAINT "dashboard_handoffs_expected_user_id_user_id_fk" FOREIGN KEY ("expected_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard_handoffs" ADD CONSTRAINT "dashboard_handoffs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dashboard_handoffs_expiry_idx" ON "dashboard_handoffs" USING btree ("expires_at");