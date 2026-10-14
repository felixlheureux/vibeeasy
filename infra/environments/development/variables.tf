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
  default     = "vibeeasy.dev"
  description = "Apex domain for the zone (e.g., vibeeasy.dev)"
}

variable "auth_hostname" {
  type = string
}

variable "platform_hostname" {
  type = string
}

variable "apps_domain" {
  type        = string
  default     = null
  description = "Canonical Live application namespace from EnvironmentConfig"
}

variable "enable_apps_routing" {
  type        = bool
  default     = false
  description = "Enable development Live wildcard DNS and direct Dispatch route"
}
