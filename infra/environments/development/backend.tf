terraform {
  backend "s3" {
    bucket = "vibeeasy-opentofu-state"
    key    = "development/terraform.tfstate"
    region = "auto"

    endpoints = {
      s3 = "https://672764fb301314616907f08c99358164.r2.cloudflarestorage.com"
    }

    use_lockfile                = true
    use_path_style              = true
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
  }
}
