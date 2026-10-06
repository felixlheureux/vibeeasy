# Auth-only OAuth protocol storage; application business state stays in PostgreSQL.
resource "cloudflare_workers_kv_namespace" "oauth" {
  account_id = var.account_id
  title      = "oauth-${var.environment == "production" ? "prd" : "dev"}"

  lifecycle {
    prevent_destroy = true
  }
}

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

resource "cloudflare_r2_bucket" "development_db_snapshots" {
  account_id = var.account_id
  name       = "snapshots-${var.environment == "production" ? "prd" : "dev"}"

  lifecycle {
    prevent_destroy = true
  }
}

# Serving-plane routing is independent of the Platform Worker and PostgreSQL.
resource "cloudflare_workers_kv_namespace" "production_routes" {
  account_id = var.account_id
  title      = "production-routes-${var.environment == "production" ? "prd" : "dev"}"

  lifecycle {
    prevent_destroy = true
  }
}

locals {
  platform_script_name = coalesce(
    var.platform_script_name,
    var.environment == "development" ? "api-dev" : "api"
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

resource "cloudflare_workers_custom_domain" "dashboard" {
  count      = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = "dash.${var.domain}"
  service    = "dash-dev"
}

# Sandbox exposePort() uses the zone apex as its preview base. This keeps
# generated Project preview hosts at one label beneath the zone.
resource "cloudflare_workers_custom_domain" "preview_base" {
  count      = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = var.preview_base_hostname
  service    = local.platform_script_name
}

# Shared first-level ingress selects canonical production hosts before preview.
resource "cloudflare_workers_route" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null && var.domain != null ? 1 : 0
  zone_id = var.zone_id
  pattern = "*.${var.domain}/*"
  script  = var.environment == "development" ? "sandbox-dev" : local.platform_script_name
}

# A no-script route prevents the wildcard Worker route from intercepting exact
# Custom Domains and other reserved service hosts.
resource "cloudflare_workers_route" "preview_reserved" {
  for_each = var.enable_preview_routing && var.environment == "development" ? toset([
    var.auth_hostname,
    var.platform_hostname,
    "dash.${var.domain}",
    var.apps_hostname,
    "auth.${var.domain}",
    "api.${var.domain}",
    "www.${var.domain}",
    "sandbox.${var.domain}",
    "sandbox-dev.${var.domain}",
  ]) : toset([])
  zone_id = var.zone_id
  pattern = "${each.value}/*"
  script  = null
}
