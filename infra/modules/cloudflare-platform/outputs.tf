output "dispatch_namespace" {
  value = try(cloudflare_workers_for_platforms_dispatch_namespace.production[0].name, null)
}

output "hyperdrive_id" {
  value = cloudflare_hyperdrive_config.control_plane_db.id
}

output "preview_wildcard_hostname" {
  description = "Wildcard hostname pattern for per-project preview routing"
  value       = var.enable_preview_routing && var.domain != null ? "*.${var.preview_subdomain}.${var.domain}" : null
}

output "preview_base_hostname" {
  description = "Base hostname for preview routing"
  value       = var.enable_preview_routing && var.domain != null ? "${var.preview_subdomain}.${var.domain}" : null
}

output "preview_route_pattern" {
  description = "Cloudflare Workers route pattern for wildcard preview origins"
  value       = try(cloudflare_workers_route.preview_wildcard[0].pattern, null)
}

output "preview_base_route_pattern" {
  description = "Cloudflare Workers route pattern for base preview origin"
  value       = try(cloudflare_workers_route.preview_base[0].pattern, null)
}

output "preview_dns_record_id" {
  description = "DNS record ID for the preview wildcard"
  value       = try(cloudflare_dns_record.preview_wildcard[0].id, null)
}
