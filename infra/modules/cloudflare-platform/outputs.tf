output "dispatch_namespace" {
  value = try(cloudflare_workers_for_platforms_dispatch_namespace.production[0].name, null)
}

output "hyperdrive_id" {
  value = cloudflare_hyperdrive_config.control_plane_db.id
}
