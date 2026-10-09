ALTER TABLE "projects" ADD COLUMN "development_state" text;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_development_state_check" CHECK ("projects"."development_state" in ('not_started', 'started'));
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "development_state" SET DEFAULT 'not_started';
