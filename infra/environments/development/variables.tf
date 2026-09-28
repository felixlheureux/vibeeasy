variable "cloudflare_account_id" {
  type = string
}

variable "neon_region_id" {
  type = string
}

variable "cloudflare_zone_id" {
  type        = string
  default     = null
  description = "Cloudflare Zone ID for preview routing"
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

variable "preview_base_hostname" {
  type = string
}

variable "apps_hostname" {
  type = string
}

variable "enable_preview_routing" {
  type        = bool
  default     = false
  description = "Enable wildcard DNS and Workers route for per-project preview origins"
}

variable "certificate_mode" {
  type        = string
  default     = "none"
  description = "Certificate coverage mode: advanced_pack, total_tls, or none"
}
