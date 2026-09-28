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

locals {
  platform_script_name = coalesce(
    var.platform_script_name,
    var.environment == "development" ? "api-dev" : "vibeeasy-platform"
  )
}

# First-level wildcard DNS; exact DNS records take precedence for service hosts.
resource "cloudflare_dns_record" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null ? 1 : 0
  zone_id = var.zone_id
  name    = "*"
  type    = "A"
  content = var.preview_origin_ip
  ttl     = 1
  proxied = true
  comment = "Wildcard DNS placeholder for per-project preview routing"
}

resource "cloudflare_workers_custom_domain" "auth" {
  count      = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = var.auth_hostname
  service    = "auth-dev"
}

resource "cloudflare_workers_custom_domain" "platform" {
  count      = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = var.platform_hostname
  service    = local.platform_script_name
}

# Broad route accepts only canonical Project preview hosts in the Worker.
resource "cloudflare_workers_route" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null && var.domain != null ? 1 : 0
  zone_id = var.zone_id
  pattern = "*.${var.domain}/*"
  script  = local.platform_script_name
}

# These exact routes take precedence over the preview wildcard.
resource "cloudflare_workers_route" "auth_exact" {
  count   = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  zone_id = var.zone_id
  pattern = "${var.auth_hostname}/*"
  script  = "auth-dev"
}

resource "cloudflare_workers_route" "platform_exact" {
  count   = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  zone_id = var.zone_id
  pattern = "${var.platform_hostname}/*"
  script  = local.platform_script_name
}

# A route without a script excludes reserved hosts from the broad preview route.
resource "cloudflare_workers_route" "preview_reserved" {
  for_each = var.enable_preview_routing && var.environment == "development" ? toset([
    var.apps_hostname,
    "auth.${var.domain}",
    "api.${var.domain}",
    "www.${var.domain}",
    "sandbox.${var.domain}",
  ]) : toset([])
  zone_id = var.zone_id
  pattern = "${each.value}/*"
  script  = null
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
