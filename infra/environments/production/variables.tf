variable "cloudflare_account_id" {
  type = string
}

variable "neon_region_id" {
  type = string
}

variable "cloudflare_zone_id" {
  type        = string
  default     = null
  description = "Cloudflare Zone ID for retained service domains"
}

variable "domain" {
  type        = string
  default     = "vibeeasy.com"
  description = "Apex domain for the zone (e.g., vibeeasy.com)"
}
