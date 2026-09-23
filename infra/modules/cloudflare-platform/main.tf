resource "cloudflare_workers_for_platforms_dispatch_namespace" "production" {
  count      = var.enable_dispatch_namespace ? 1 : 0
  account_id = var.account_id
  name       = "vibeeasy-${var.environment}"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_hyperdrive_config" "control_plane_db" {
  account_id = var.account_id
  name       = "vibeeasy-${var.environment}-control-plane-db"
  origin = {
    database = var.database_name
    host     = var.database_host
    password = var.database_password
    port     = 5432
    scheme   = "postgres"
    user     = var.database_user
  }
  caching = {
    disabled = true
  }
  mtls = {
    sslmode = "require"
  }

  lifecycle {
    prevent_destroy = true
  }
}
