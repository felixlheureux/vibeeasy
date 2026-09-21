ALTER TABLE "repositories" RENAME COLUMN "provider_repository_id" TO "full_name";--> statement-breakpoint
ALTER TABLE "repositories" DROP CONSTRAINT "repositories_provider_repository_id_unique";--> statement-breakpoint
ALTER TABLE "repositories" ADD CONSTRAINT "repositories_full_name_unique" UNIQUE("full_name");