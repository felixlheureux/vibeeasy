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

resource "cloudflare_r2_bucket" "workspace_backups" {
  account_id = var.account_id
  name       = var.backup_bucket_name

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_r2_bucket_lifecycle" "workspace_backups" {
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.workspace_backups.name
  rules = [{
    id         = "expire-sandbox-backups"
    enabled    = true
    conditions = { prefix = "backups/" }
    delete_objects_transition = {
      condition = { type = "Age", max_age = 8 * 24 * 60 * 60 }
    }
    abort_multipart_uploads_transition = {
      condition = { type = "Age", max_age = 24 * 60 * 60 }
    }
  }]
}

locals {
  platform_script_name = coalesce(
    var.platform_script_name,
    var.environment == "development" ? "api-dev" : "vibeeasy-platform"
  )
}

# Wildcard DNS record for per-project preview origins (*.sandbox.<domain>)
resource "cloudflare_dns_record" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null ? 1 : 0
  zone_id = var.zone_id
  name    = "*.${var.preview_subdomain}"
  type    = "A"
  content = var.preview_origin_ip
  ttl     = 1
  proxied = true
  comment = "Wildcard DNS placeholder for per-project preview routing"
}

# Base DNS record for preview origin (sandbox.<domain>)
resource "cloudflare_dns_record" "preview_base" {
  count   = var.enable_preview_routing && var.zone_id != null ? 1 : 0
  zone_id = var.zone_id
  name    = var.preview_subdomain
  type    = "A"
  content = var.preview_origin_ip
  ttl     = 1
  proxied = true
  comment = "Base DNS placeholder for preview routing"
}

# Cloudflare Workers route for per-project preview origins (*.sandbox.<domain>/*)
resource "cloudflare_workers_route" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null && var.domain != null ? 1 : 0
  zone_id = var.zone_id
  pattern = "*.${var.preview_subdomain}.${var.domain}/*"
  script  = local.platform_script_name
}

# Cloudflare Workers route for base preview origin (sandbox.<domain>/*)
resource "cloudflare_workers_route" "preview_base" {
  count   = var.enable_preview_routing && var.zone_id != null && var.domain != null ? 1 : 0
  zone_id = var.zone_id
  pattern = "${var.preview_subdomain}.${var.domain}/*"
  script  = local.platform_script_name
}

# Advanced Certificate Manager pack covering the 2nd-level wildcard
resource "cloudflare_certificate_pack" "preview_wildcard" {
  count                 = var.enable_preview_routing && var.zone_id != null && var.domain != null && var.certificate_mode == "advanced_pack" ? 1 : 0
  zone_id               = var.zone_id
  type                  = "advanced"
  hosts                 = [var.domain, "*.${var.preview_subdomain}.${var.domain}", "${var.preview_subdomain}.${var.domain}"]
  validation_method     = "txt"
  validity_days         = 90
  certificate_authority = var.certificate_authority
}

# Total TLS alternative if total_tls mode is chosen
resource "cloudflare_total_tls" "preview" {
  count                 = var.enable_preview_routing && var.zone_id != null && var.certificate_mode == "total_tls" ? 1 : 0
  zone_id               = var.zone_id
  enabled               = true
  certificate_authority = var.certificate_authority
}
