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

output "preview_wildcard_hostname" {
  description = "Wildcard hostname pattern for per-project preview routing"
  value       = module.cloudflare_platform.preview_wildcard_hostname
}

output "preview_base_hostname" {
  description = "Base hostname for preview routing"
  value       = module.cloudflare_platform.preview_base_hostname
}

output "preview_route_pattern" {
  description = "Cloudflare Workers route pattern for wildcard preview origins"
  value       = module.cloudflare_platform.preview_route_pattern
}

output "preview_base_route_pattern" {
  description = "Cloudflare Workers route pattern for base preview origin"
  value       = module.cloudflare_platform.preview_base_route_pattern
}

output "preview_dns_record_id" {
  description = "DNS record ID for the preview wildcard"
  value       = module.cloudflare_platform.preview_dns_record_id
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
