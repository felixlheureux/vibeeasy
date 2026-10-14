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

# Live TLS is independent of provider-managed Custom Domain certificates.
# Task 513 stages replacement and observes Active before deleting the old pack.
# prevent_destroy rejects unsafe one-apply replacement with the pinned provider.
resource "cloudflare_certificate_pack" "application_namespaces" {
  count                 = var.environment == "development" && var.zone_id != null ? 1 : 0
  zone_id               = var.zone_id
  type                  = "advanced"
  hosts                 = [var.domain, "*.${var.apps_domain}"]
  certificate_authority = "google"
  validation_method     = "txt"
  validity_days         = 90
  cloudflare_branding   = false

  lifecycle {
    create_before_destroy = true
    prevent_destroy       = true
    postcondition {
      condition     = self.hosts == toset([var.domain, "*.${var.apps_domain}"])
      error_message = "Certificate coverage must match the retained apex and Live wildcard exactly. Stage rotation and verify Active before deleting the old pack; provider subset-diff suppression is not retirement."
    }
  }
}

resource "cloudflare_workers_custom_domain" "auth" {
  count      = var.environment == "development" && var.zone_id != null ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = var.auth_hostname
  service    = "auth-dev"
}

resource "cloudflare_workers_custom_domain" "platform" {
  count      = var.environment == "development" && var.zone_id != null ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = var.platform_hostname
  service    = local.platform_script_name
}

resource "cloudflare_workers_custom_domain" "dashboard" {
  count      = var.environment == "development" && var.zone_id != null ? 1 : 0
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = "dash.${var.domain}"
  service    = "dash-dev"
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
      error_message = "Verify the Live wildcard certificate is active before Live DNS cutover."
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
      error_message = "The Live wildcard certificate must be active before Live routing."
    }
  }
}
