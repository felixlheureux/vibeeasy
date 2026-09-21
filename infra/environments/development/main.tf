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
  backend "s3" {}
}

provider "cloudflare" {}
provider "neon" {}

module "neon" {
  source                 = "../../modules/neon-postgres"
  name                   = "vibeeasy-development"
  region_id              = var.neon_region_id
  protect_default_branch = false
}

module "cloudflare_platform" {
  source            = "../../modules/cloudflare-platform"
  account_id        = var.cloudflare_account_id
  environment       = "development"
  database_host     = module.neon.database_host
  database_name     = module.neon.database_name
  database_user     = module.neon.database_user
  database_password = module.neon.database_password
}
