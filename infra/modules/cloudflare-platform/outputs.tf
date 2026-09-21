output "dispatch_namespace" {
  value = cloudflare_workers_for_platforms_dispatch_namespace.production.name
}

output "hyperdrive_id" {
  value = cloudflare_hyperdrive_config.control_plane_db.id
}
