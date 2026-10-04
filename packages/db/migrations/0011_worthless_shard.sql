ALTER TABLE "project_template_versions" ALTER COLUMN "source_repository" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "project_template_versions" ADD COLUMN "source_ref" text;
--> statement-breakpoint
ALTER TABLE "project_template_versions" DISABLE TRIGGER project_template_versions_immutable;
--> statement-breakpoint
UPDATE "project_template_versions" SET "source_ref" = 'starter/1/sha256:a753c8c903138da3a04fbbe83ccf379dc496856207e987b1de8489491568babd' WHERE "id" = '01995b6f-0000-7000-8000-000000000001';
--> statement-breakpoint
ALTER TABLE "project_template_versions" ENABLE TRIGGER project_template_versions_immutable;
