output "dispatch_namespace" {
  value = try(cloudflare_workers_for_platforms_dispatch_namespace.production[0].name, null)
}

output "production_route_kv_id" {
  value = cloudflare_workers_kv_namespace.production_routes.id
}

output "hyperdrive_id" {
  value = cloudflare_hyperdrive_config.control_plane_db.id
}

output "development_db_snapshot_bucket_name" {
  value = cloudflare_r2_bucket.development_db_snapshots.name
}

output "preview_wildcard_hostname" {
  description = "Wildcard hostname pattern for per-project preview routing"
  value       = var.enable_preview_routing && var.domain != null ? "*.${var.preview_base_hostname}" : null
}

output "preview_base_hostname" {
  description = "Base hostname for preview routing"
  value       = var.enable_preview_routing ? var.preview_base_hostname : null
}

output "preview_route_pattern" {
  description = "Cloudflare Workers route pattern for wildcard preview origins"
  value       = try(cloudflare_workers_route.preview_wildcard[0].pattern, null)
}

output "preview_base_route_pattern" {
  description = "Cloudflare Workers route pattern for base preview origin"
  value       = null
}

output "preview_dns_record_id" {
  description = "DNS record ID for the preview wildcard"
  value       = try(cloudflare_dns_record.preview_wildcard[0].id, null)
}

output "oauth_kv_id" {
  description = "Auth Worker OAUTH_KV namespace ID"
  value       = cloudflare_workers_kv_namespace.oauth.id
}

output "application_certificate_pack_id" {
  description = "Advanced wildcard certificate identity; inspect status before cutover"
  value       = try(cloudflare_certificate_pack.application_namespaces[0].id, null)
}

output "application_certificate_status" {
  value = try(cloudflare_certificate_pack.application_namespaces[0].status, null)
}

output "apps_dns_record_id" {
  value = try(cloudflare_dns_record.apps_wildcard[0].id, null)
}

output "apps_route_pattern" {
  value = try(cloudflare_workers_route.apps_wildcard[0].pattern, null)
}
