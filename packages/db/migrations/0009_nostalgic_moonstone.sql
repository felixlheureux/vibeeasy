ALTER TABLE "deployment_activations" DROP CONSTRAINT "deployment_activations_previous";--> statement-breakpoint
ALTER TABLE "deployment_activations" DROP CONSTRAINT "deployment_activations_applied";--> statement-breakpoint
ALTER TABLE "deployment_activations" DROP COLUMN "expected_etag";--> statement-breakpoint
ALTER TABLE "deployment_activations" DROP COLUMN "applied_etag";