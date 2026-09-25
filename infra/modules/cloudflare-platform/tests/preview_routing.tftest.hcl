# Test plan assertions for preview wildcard routing infrastructure
# Proves declarative DNS, Workers route, and certificate coverage configurations.

mock_provider "cloudflare" {}

variables {
  account_id        = "00000000000000000000000000000000"
  environment       = "development"
  database_host     = "mock.postgres"
  database_name     = "testdb"
  database_user     = "testuser"
  database_password = "testpassword"
}

run "disabled_by_default" {
  command = plan

  variables {
    enable_preview_routing = false
  }

  assert {
    condition     = length(cloudflare_dns_record.preview_wildcard) == 0
    error_message = "Wildcard DNS record must not be created when enable_preview_routing is false"
  }

  assert {
    condition     = length(cloudflare_dns_record.preview_base) == 0
    error_message = "Base DNS record must not be created when enable_preview_routing is false"
  }

  assert {
    condition     = length(cloudflare_workers_route.preview_wildcard) == 0
    error_message = "Wildcard Workers route must not be created when enable_preview_routing is false"
  }

  assert {
    condition     = length(cloudflare_workers_route.preview_base) == 0
    error_message = "Base Workers route must not be created when enable_preview_routing is false"
  }

  assert {
    condition     = length(cloudflare_certificate_pack.preview_wildcard) == 0
    error_message = "Certificate pack must not be created when enable_preview_routing is false"
  }

  assert {
    condition     = length(cloudflare_total_tls.preview) == 0
    error_message = "Total TLS must not be created when enable_preview_routing is false"
  }

  assert {
    condition     = output.preview_wildcard_hostname == null
    error_message = "preview_wildcard_hostname output must be null when disabled"
  }

  assert {
    condition     = output.preview_route_pattern == null
    error_message = "preview_route_pattern output must be null when disabled"
  }
}

run "enabled_with_advanced_pack" {
  command = plan

  variables {
    enable_preview_routing = true
    zone_id                = "11111111111111111111111111111111"
    domain                 = "vibeeasy.dev"
    preview_subdomain      = "sandbox"
    certificate_mode       = "advanced_pack"
    certificate_authority  = "lets_encrypt"
  }

  assert {
    condition     = length(cloudflare_dns_record.preview_wildcard) == 1
    error_message = "Wildcard DNS record must be created when preview routing is enabled"
  }

  assert {
    condition     = cloudflare_dns_record.preview_wildcard[0].name == "*.sandbox"
    error_message = "Wildcard DNS record name must be *.sandbox"
  }

  assert {
    condition     = cloudflare_dns_record.preview_wildcard[0].content == "192.0.2.0"
    error_message = "Wildcard DNS record must use the RFC 5737 placeholder IP (192.0.2.0)"
  }

  assert {
    condition     = cloudflare_dns_record.preview_wildcard[0].proxied == true
    error_message = "Wildcard DNS record must be proxied by Cloudflare"
  }

  assert {
    condition     = length(cloudflare_dns_record.preview_base) == 1
    error_message = "Base DNS record must be created when preview routing is enabled"
  }

  assert {
    condition     = cloudflare_dns_record.preview_base[0].name == "sandbox"
    error_message = "Base DNS record name must be sandbox"
  }

  assert {
    condition     = length(cloudflare_workers_route.preview_wildcard) == 1
    error_message = "Wildcard Workers route must be created"
  }

  assert {
    condition     = cloudflare_workers_route.preview_wildcard[0].pattern == "*.sandbox.vibeeasy.dev/*"
    error_message = "Wildcard Workers route pattern must be *.sandbox.vibeeasy.dev/*"
  }

  assert {
    condition     = cloudflare_workers_route.preview_wildcard[0].script == "api-dev"
    error_message = "Development platform script must default to api-dev"
  }

  assert {
    condition     = length(cloudflare_workers_route.preview_base) == 1
    error_message = "Base Workers route must be created"
  }

  assert {
    condition     = cloudflare_workers_route.preview_base[0].pattern == "sandbox.vibeeasy.dev/*"
    error_message = "Base Workers route pattern must be sandbox.vibeeasy.dev/*"
  }

  assert {
    condition     = length(cloudflare_certificate_pack.preview_wildcard) == 1
    error_message = "Advanced Certificate pack must be created in advanced_pack mode"
  }

  assert {
    condition     = cloudflare_certificate_pack.preview_wildcard[0].type == "advanced"
    error_message = "Certificate pack type must be advanced"
  }

  assert {
    condition     = contains(cloudflare_certificate_pack.preview_wildcard[0].hosts, "vibeeasy.dev")
    error_message = "Certificate pack hosts must include zone apex domain (vibeeasy.dev)"
  }

  assert {
    condition     = contains(cloudflare_certificate_pack.preview_wildcard[0].hosts, "*.sandbox.vibeeasy.dev")
    error_message = "Certificate pack hosts must include second-level wildcard (*.sandbox.vibeeasy.dev)"
  }

  assert {
    condition     = contains(cloudflare_certificate_pack.preview_wildcard[0].hosts, "sandbox.vibeeasy.dev")
    error_message = "Certificate pack hosts must include base sandbox domain"
  }

  assert {
    condition     = length(cloudflare_total_tls.preview) == 0
    error_message = "Total TLS must not be enabled when in advanced_pack mode"
  }

  assert {
    condition     = output.preview_wildcard_hostname == "*.sandbox.vibeeasy.dev"
    error_message = "preview_wildcard_hostname output must match *.sandbox.vibeeasy.dev"
  }

  assert {
    condition     = output.preview_base_hostname == "sandbox.vibeeasy.dev"
    error_message = "preview_base_hostname output must match sandbox.vibeeasy.dev"
  }

  assert {
    condition     = output.preview_route_pattern == "*.sandbox.vibeeasy.dev/*"
    error_message = "preview_route_pattern output must match *.sandbox.vibeeasy.dev/*"
  }
}

run "enabled_with_total_tls" {
  command = plan

  variables {
    enable_preview_routing = true
    zone_id                = "11111111111111111111111111111111"
    domain                 = "vibeeasy.dev"
    preview_subdomain      = "sandbox"
    certificate_mode       = "total_tls"
    certificate_authority  = "google"
  }

  assert {
    condition     = length(cloudflare_certificate_pack.preview_wildcard) == 0
    error_message = "Certificate pack must not be created in total_tls mode"
  }

  assert {
    condition     = length(cloudflare_total_tls.preview) == 1
    error_message = "Total TLS must be enabled in total_tls mode"
  }

  assert {
    condition     = cloudflare_total_tls.preview[0].enabled == true
    error_message = "Total TLS enabled flag must be true"
  }

  assert {
    condition     = cloudflare_total_tls.preview[0].certificate_authority == "google"
    error_message = "Total TLS CA must be google"
  }
}

run "custom_subdomain_and_script_for_production" {
  command = plan

  variables {
    environment            = "production"
    enable_preview_routing = true
    zone_id                = "22222222222222222222222222222222"
    domain                 = "vibeeasy.com"
    preview_subdomain      = "preview"
    platform_script_name   = "vibeeasy-platform-prod"
    certificate_mode       = "none"
  }

  assert {
    condition     = cloudflare_dns_record.preview_wildcard[0].name == "*.preview"
    error_message = "Wildcard DNS record name must reflect custom subdomain *.preview"
  }

  assert {
    condition     = cloudflare_workers_route.preview_wildcard[0].pattern == "*.preview.vibeeasy.com/*"
    error_message = "Workers route pattern must reflect custom domain and subdomain"
  }

  assert {
    condition     = cloudflare_workers_route.preview_wildcard[0].script == "vibeeasy-platform-prod"
    error_message = "Workers route script must match explicit platform_script_name"
  }

  assert {
    condition     = length(cloudflare_certificate_pack.preview_wildcard) == 0
    error_message = "Certificate pack must not be created when certificate_mode is none"
  }

  assert {
    condition     = length(cloudflare_total_tls.preview) == 0
    error_message = "Total TLS must not be created when certificate_mode is none"
  }
}
