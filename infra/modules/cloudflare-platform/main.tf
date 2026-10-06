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

# Working/Live TLS is independent of provider-managed Custom Domain certificates.
# Provision this pack first; inspect active status before applying DNS/routes.
resource "cloudflare_certificate_pack" "application_namespaces" {
  count                 = var.enable_preview_routing && var.environment == "development" ? 1 : 0
  zone_id               = var.zone_id
  type                  = "advanced"
  hosts                 = [var.domain, "*.${var.preview_base_hostname}", "*.${var.apps_domain}"]
  certificate_authority = "google"
  validation_method     = "txt"
  validity_days         = 90
  cloudflare_branding   = false

  lifecycle {
    create_before_destroy = true
  }
}

resource "cloudflare_dns_record" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null ? 1 : 0
  zone_id = var.zone_id
  name    = "*.${var.preview_base_hostname}"
  type    = "AAAA"
  content = "100::"
  ttl     = 1
  proxied = true
  comment = "Dedicated Project preview namespace; no origin traffic"

  lifecycle {
    precondition {
      condition     = var.environment != "development" || try(cloudflare_certificate_pack.application_namespaces[0].status == "active", false)
      error_message = "Provision and verify the advanced wildcard certificate is active before preview DNS cutover."
    }
  }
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

# Only the dedicated namespace routes previews. Unknown labels fail closed.
resource "cloudflare_workers_route" "preview_wildcard" {
  count   = var.enable_preview_routing && var.zone_id != null && var.domain != null ? 1 : 0
  zone_id = var.zone_id
  pattern = "*.${var.preview_base_hostname}/*"
  script  = var.environment == "development" ? "sandbox-dev" : local.platform_script_name

  lifecycle {
    precondition {
      condition     = var.environment != "development" || try(cloudflare_certificate_pack.application_namespaces[0].status == "active", false)
      error_message = "The dedicated preview wildcard certificate must be active before routing traffic."
    }
  }
}

# Live application traffic enters Dispatch directly, independently of the control plane.
resource "cloudflare_dns_record" "apps_wildcard" {
  count   = var.enable_apps_routing && var.environment == "development" ? 1 : 0
  zone_id = var.zone_id
  name    = "*.${var.apps_domain}"
  type    = "AAAA"
  content = "100::"
  ttl     = 1
  proxied = true
  comment = "Dedicated Live application namespace; no origin traffic"

  lifecycle {
    precondition {
      condition     = try(cloudflare_certificate_pack.application_namespaces[0].status == "active", false)
      error_message = "Verify the Working/Live wildcard certificate is active before Live DNS cutover."
    }
  }
}

resource "cloudflare_workers_route" "apps_wildcard" {
  count   = var.enable_apps_routing && var.environment == "development" ? 1 : 0
  zone_id = var.zone_id
  pattern = "*.${var.apps_domain}/*"
  script  = "vibeeasy-dispatch"

  lifecycle {
    precondition {
      condition     = try(cloudflare_certificate_pack.application_namespaces[0].status == "active", false)
      error_message = "The Working/Live wildcard certificate must be active before Live routing."
    }
  }
}
