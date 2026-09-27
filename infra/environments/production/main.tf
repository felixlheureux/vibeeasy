terraform {
  required_version = ">= 1.10.0"
  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "= 5.23.0"
    }
    neon = {
      source  = "kislerdm/neon"
      version = "= 0.18.0"
    }
  }
}

provider "cloudflare" {}
provider "neon" {}

module "neon" {
  source                 = "../../modules/neon-postgres"
  name                   = "vibeeasy-production"
  region_id              = var.neon_region_id
  protect_default_branch = true
}

module "cloudflare_platform" {
  source                    = "../../modules/cloudflare-platform"
  account_id                = var.cloudflare_account_id
  environment               = "production"
  backup_bucket_name        = var.backup_bucket_name
  enable_dispatch_namespace = true
  enable_preview_routing    = var.enable_preview_routing
  zone_id                   = var.cloudflare_zone_id
  domain                    = var.domain
  certificate_mode          = var.certificate_mode
  database_host             = module.neon.database_host
  database_name             = module.neon.database_name
  database_user             = module.neon.database_user
  database_password         = module.neon.database_password
}
