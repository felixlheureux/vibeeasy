output "neon_project_id" {
  value = module.neon.project_id
}

output "hyperdrive_id" {
  value = module.cloudflare_platform.hyperdrive_id
}

output "development_db_snapshot_bucket_name" {
  value = module.cloudflare_platform.development_db_snapshot_bucket_name
}

output "dispatch_namespace" {
  value = module.cloudflare_platform.dispatch_namespace
}

output "oauth_kv_id" {
  description = "Auth Worker OAUTH_KV namespace ID"
  value       = module.cloudflare_platform.oauth_kv_id
}

output "production_route_kv_id" {
  value = module.cloudflare_platform.production_route_kv_id
}
