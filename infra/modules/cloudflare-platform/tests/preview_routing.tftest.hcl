mock_provider "cloudflare" {}

variables {
  account_id            = "00000000000000000000000000000000"
  environment           = "development"
  database_host         = "mock.postgres"
  database_name         = "testdb"
  database_user         = "testuser"
  database_password     = "testpassword"
  zone_id               = "11111111111111111111111111111111"
  domain                = "vibeeasy.dev"
  auth_hostname         = "auth-dev.vibeeasy.dev"
  platform_hostname     = "api-dev.vibeeasy.dev"
  preview_base_hostname = "vibeeasy.dev"
  apps_hostname         = "vibeeasy.dev"
}

run "disabled_by_default" {
  command = plan

  assert {
    condition     = length(cloudflare_dns_record.preview_wildcard) == 0 && length(cloudflare_workers_route.preview_wildcard) == 0
    error_message = "Preview wildcard resources must be disabled by default"
  }
}

run "first_level_universal_ssl_preview" {
  command = plan

  variables {
    enable_preview_routing = true
  }

  assert {
    condition     = cloudflare_dns_record.preview_wildcard[0].name == "*" && cloudflare_dns_record.preview_wildcard[0].proxied == true
    error_message = "First-level wildcard DNS must be proxied"
  }

  assert {
    condition     = cloudflare_workers_route.preview_wildcard[0].pattern == "*.vibeeasy.dev/*" && cloudflare_workers_route.preview_wildcard[0].script == "sandbox-dev"
    error_message = "First-level wildcard must route to the shared development ingress Worker"
  }

  assert {
    condition     = cloudflare_workers_route.preview_reserved["auth-dev.vibeeasy.dev"].script == null
    error_message = "Auth Custom Domain must bypass the preview wildcard"
  }

  assert {
    condition     = cloudflare_workers_route.preview_reserved["api-dev.vibeeasy.dev"].script == null
    error_message = "API Custom Domain must bypass the preview wildcard"
  }

  assert {
    condition     = cloudflare_workers_route.preview_reserved["dash.vibeeasy.dev"].script == null && cloudflare_workers_custom_domain.dashboard[0].service == "dash-dev"
    error_message = "Dashboard Custom Domain must bypass preview routing and target the dashboard Worker"
  }

  assert {
    condition     = cloudflare_workers_route.preview_reserved["vibeeasy.dev"].script == null
    error_message = "The preview base Custom Domain must bypass wildcard routing"
  }

  assert {
    condition     = cloudflare_workers_route.preview_reserved["sandbox-dev.vibeeasy.dev"].script == null && cloudflare_workers_route.preview_reserved["www.vibeeasy.dev"].script == null
    error_message = "Reserved sibling hosts must bypass preview routing"
  }

  assert {
    condition     = cloudflare_workers_custom_domain.auth[0].hostname == "auth-dev.vibeeasy.dev" && cloudflare_workers_custom_domain.platform[0].hostname == "api-dev.vibeeasy.dev" && cloudflare_workers_custom_domain.preview_base[0].hostname == "vibeeasy.dev"
    error_message = "Auth, API, and preview apex must use exact Custom Domains"
  }

  assert {
    condition     = output.preview_base_hostname == "vibeeasy.dev" && output.preview_wildcard_hostname == "*.vibeeasy.dev"
    error_message = "Preview outputs must describe first-level hosts"
  }
}
