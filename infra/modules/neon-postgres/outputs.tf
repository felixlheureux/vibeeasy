output "project_id" {
  value = neon_project.control_plane.id
}

output "database_host" {
  value = neon_project.control_plane.database_host
}

output "database_name" {
  value = neon_project.control_plane.database_name
}

output "database_user" {
  value = neon_project.control_plane.database_user
}

output "database_password" {
  value     = neon_project.control_plane.database_password
  sensitive = true
}

output "connection_uri" {
  value     = neon_project.control_plane.connection_uri
  sensitive = true
}
