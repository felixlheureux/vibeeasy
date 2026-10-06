mock_provider "cloudflare" {
  mock_resource "cloudflare_certificate_pack" {
    defaults = { status = "active" }
  }
}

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
  preview_base_hostname = "preview.vibeeasy.dev"
  apps_domain           = "apps.vibeeasy.dev"
}

run "disabled_by_default" {
  command = plan
  assert {
    condition     = length(cloudflare_dns_record.preview_wildcard) == 0 && length(cloudflare_workers_route.preview_wildcard) == 0 && length(cloudflare_certificate_pack.application_namespaces) == 0
    error_message = "Preview resources must be disabled by default"
  }
}

run "dedicated_preview_namespace" {
  command = plan
  variables { enable_preview_routing = true }

  assert {
    condition     = cloudflare_dns_record.preview_wildcard[0].name == "*.preview.vibeeasy.dev" && cloudflare_dns_record.preview_wildcard[0].proxied && cloudflare_dns_record.preview_wildcard[0].type == "AAAA" && cloudflare_dns_record.preview_wildcard[0].content == "100::"
    error_message = "Only the dedicated preview namespace uses proxied placeholder DNS"
  }
  assert {
    condition     = cloudflare_workers_route.preview_wildcard[0].pattern == "*.preview.vibeeasy.dev/*" && cloudflare_workers_route.preview_wildcard[0].script == "sandbox-dev"
    error_message = "Dedicated previews must route to development ingress"
  }
  assert {
    condition     = cloudflare_certificate_pack.application_namespaces[0].hosts == toset(["vibeeasy.dev", "*.preview.vibeeasy.dev", "*.apps.vibeeasy.dev"]) && cloudflare_certificate_pack.application_namespaces[0].type == "advanced" && cloudflare_certificate_pack.application_namespaces[0].validation_method == "txt"
    error_message = "One advanced wildcard pack must cover the dedicated namespace and zone apex"
  }
  assert {
    condition     = cloudflare_workers_custom_domain.auth[0].hostname == "auth-dev.vibeeasy.dev" && cloudflare_workers_custom_domain.platform[0].hostname == "api-dev.vibeeasy.dev" && cloudflare_workers_custom_domain.dashboard[0].hostname == "dash.vibeeasy.dev"
    error_message = "Exact Auth/API/dashboard Custom Domains must remain unchanged"
  }
  assert {
    condition     = output.preview_base_hostname == "preview.vibeeasy.dev" && output.preview_wildcard_hostname == "*.preview.vibeeasy.dev"
    error_message = "Outputs must describe the dedicated namespace"
  }
}

run "pending_certificate_blocks_cutover" {
  command = plan
  variables { enable_preview_routing = true }
  override_resource {
    target = cloudflare_certificate_pack.application_namespaces[0]
    values = { status = "pending_validation" }
  }
  expect_failures = [cloudflare_dns_record.preview_wildcard, cloudflare_workers_route.preview_wildcard]
}

run "dedicated_live_namespace" {
  command = plan
  variables {
    enable_preview_routing = true
    enable_apps_routing    = true
  }
  assert {
    condition     = cloudflare_dns_record.apps_wildcard[0].name == "*.apps.vibeeasy.dev" && cloudflare_dns_record.apps_wildcard[0].proxied && cloudflare_dns_record.apps_wildcard[0].type == "AAAA" && cloudflare_dns_record.apps_wildcard[0].content == "100::"
    error_message = "Live DNS must reuse the proxied no-origin placeholder"
  }
  assert {
    condition     = cloudflare_workers_route.apps_wildcard[0].pattern == "*.apps.vibeeasy.dev/*" && cloudflare_workers_route.apps_wildcard[0].script == "vibeeasy-dispatch"
    error_message = "Live traffic must enter the existing Dispatch Worker directly"
  }
}

run "pending_certificate_blocks_live" {
  command = plan
  variables {
    enable_preview_routing = true
    enable_apps_routing    = true
  }
  override_resource {
    target = cloudflare_certificate_pack.application_namespaces[0]
    values = { status = "pending_validation" }
  }
  expect_failures = [cloudflare_dns_record.preview_wildcard, cloudflare_workers_route.preview_wildcard, cloudflare_dns_record.apps_wildcard, cloudflare_workers_route.apps_wildcard]
}
