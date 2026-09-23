output "neon_project_id" {
  value = module.neon.project_id
}

output "hyperdrive_id" {
  value = module.cloudflare_platform.hyperdrive_id
}

output "dispatch_namespace" {
  value = module.cloudflare_platform.dispatch_namespace
}

output "database_url" {
  value     = module.neon.connection_uri
  sensitive = true
}
