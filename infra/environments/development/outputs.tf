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

output "database_url" {
  value     = module.neon.connection_uri
  sensitive = true
}

output "oauth_kv_id" {
  description = "Auth Worker OAUTH_KV namespace ID"
  value       = module.cloudflare_platform.oauth_kv_id
}

output "production_route_kv_id" {
  value = module.cloudflare_platform.production_route_kv_id
}

output "application_certificate_pack_id" {
  value = module.cloudflare_platform.application_certificate_pack_id
}

output "application_certificate_status" {
  value = module.cloudflare_platform.application_certificate_status
}

output "apps_dns_record_id" {
  value = module.cloudflare_platform.apps_dns_record_id
}

output "apps_route_pattern" {
  value = module.cloudflare_platform.apps_route_pattern
}
