mock_provider "cloudflare" {
  mock_resource "cloudflare_certificate_pack" {
    defaults = { status = "active" }
  }
}

variables {
  account_id        = "00000000000000000000000000000000"
  environment       = "development"
  database_host     = "mock.postgres"
  database_name     = "testdb"
  database_user     = "testuser"
  database_password = "testpassword"
  zone_id           = "11111111111111111111111111111111"
  domain            = "vibeeasy.dev"
  auth_hostname     = "auth-dev.vibeeasy.dev"
  platform_hostname = "api-dev.vibeeasy.dev"
  apps_domain       = "apps.vibeeasy.dev"
}

run "retained_domains_and_tls_without_routing_toggle" {
  command = plan
  assert {
    condition     = cloudflare_certificate_pack.application_namespaces[0].hosts == toset(["vibeeasy.dev", "*.apps.vibeeasy.dev"]) && cloudflare_certificate_pack.application_namespaces[0].type == "advanced" && cloudflare_certificate_pack.application_namespaces[0].validation_method == "txt"
    error_message = "Retained apex and Live TLS must exist independently of route enablement"
  }
  assert {
    condition     = cloudflare_workers_custom_domain.auth[0].hostname == "auth-dev.vibeeasy.dev" && cloudflare_workers_custom_domain.auth[0].service == "auth-dev" && cloudflare_workers_custom_domain.platform[0].hostname == "api-dev.vibeeasy.dev" && cloudflare_workers_custom_domain.platform[0].service == "api-dev" && cloudflare_workers_custom_domain.dashboard[0].hostname == "dash.vibeeasy.dev" && cloudflare_workers_custom_domain.dashboard[0].service == "dash-dev"
    error_message = "Exact retained Custom Domains and their Worker identities must remain unchanged"
  }
  assert {
    condition     = length(cloudflare_dns_record.apps_wildcard) == 0 && length(cloudflare_workers_route.apps_wildcard) == 0
    error_message = "Only Live DNS/routes use the existing routing toggle"
  }
}

run "dedicated_live_namespace" {
  command = plan
  variables { enable_apps_routing = true }
  assert {
    condition     = cloudflare_dns_record.apps_wildcard[0].name == "*.apps.vibeeasy.dev" && cloudflare_dns_record.apps_wildcard[0].proxied && cloudflare_dns_record.apps_wildcard[0].type == "AAAA" && cloudflare_dns_record.apps_wildcard[0].content == "100::"
    error_message = "Live DNS must reuse the proxied no-origin placeholder"
  }
  assert {
    condition     = cloudflare_workers_route.apps_wildcard[0].pattern == "*.apps.vibeeasy.dev/*" && cloudflare_workers_route.apps_wildcard[0].script == "vibeeasy-dispatch" && output.apps_route_pattern == "*.apps.vibeeasy.dev/*"
    error_message = "Live traffic must enter the existing Dispatch Worker directly"
  }
}

run "pending_certificate_blocks_live" {
  command = plan
  variables { enable_apps_routing = true }
  override_resource {
    target = cloudflare_certificate_pack.application_namespaces[0]
    values = { status = "pending_validation" }
  }
  expect_failures = [cloudflare_dns_record.apps_wildcard, cloudflare_workers_route.apps_wildcard]
}

run "missing_zone_does_not_create_development_domains" {
  command = plan
  variables { zone_id = null }
  assert {
    condition     = length(cloudflare_certificate_pack.application_namespaces) == 0 && length(cloudflare_workers_custom_domain.auth) == 0 && length(cloudflare_workers_custom_domain.platform) == 0 && length(cloudflare_workers_custom_domain.dashboard) == 0
    error_message = "A root without a zone must not create zone-owned resources"
  }
}

run "production_declarations_do_not_admit_a_zone_rollout" {
  command = plan
  variables { environment = "production" }
  assert {
    condition     = length(cloudflare_certificate_pack.application_namespaces) == 0 && length(cloudflare_workers_custom_domain.auth) == 0 && length(cloudflare_workers_custom_domain.platform) == 0 && length(cloudflare_workers_custom_domain.dashboard) == 0 && length(cloudflare_dns_record.apps_wildcard) == 0 && length(cloudflare_workers_route.apps_wildcard) == 0
    error_message = "Production-zone rollout remains separately authorized"
  }
}
