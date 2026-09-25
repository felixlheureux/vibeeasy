resource "neon_project" "control_plane" {
  name                      = var.name
  region_id                 = var.region_id
  default_branch_protected  = var.protect_default_branch
  history_retention_seconds = var.history_retention_seconds

  lifecycle {
    prevent_destroy = true
  }
}
