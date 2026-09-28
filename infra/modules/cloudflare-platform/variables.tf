variable "account_id" {
  type = string
}

variable "environment" {
  type = string
}

variable "enable_dispatch_namespace" {
  type    = bool
  default = false
}

variable "database_host" {
  type = string
}

variable "database_name" {
  type = string
}

variable "database_user" {
  type = string
}

variable "database_password" {
  type      = string
  sensitive = true
}

variable "enable_preview_routing" {
  type        = bool
  default     = false
  description = "Enable long-lived wildcard DNS and Workers Route for per-project preview origins"
}

variable "zone_id" {
  type        = string
  default     = null
  description = "Cloudflare Zone ID for the environment domain where preview routing is configured"
}

variable "domain" {
  type        = string
  default     = null
  description = "Apex domain for the zone (e.g., vibeeasy.dev, vibeeasy.com)"
}

variable "auth_hostname" {
  type    = string
  default = null
}

variable "platform_hostname" {
  type    = string
  default = null
}

variable "preview_base_hostname" {
  type    = string
  default = null
}

variable "apps_hostname" {
  type    = string
  default = null
}

variable "preview_subdomain" {
  type        = string
  default     = "sandbox"
  description = "Subdomain prefix for preview origins (e.g., sandbox)"
}

variable "platform_script_name" {
  type        = string
  default     = null
  description = "Cloudflare Worker script name to bind the preview route to (e.g., vibeeasy-platform or api-dev)"
}

variable "preview_origin_ip" {
  type        = string
  default     = "192.0.2.0"
  description = "Proxied placeholder IPv4 address for preview DNS records (RFC 5737 TEST-NET-1)"
}

variable "certificate_mode" {
  type        = string
  default     = "advanced_pack"
  description = "Certificate coverage mode for second-level wildcard: 'advanced_pack', 'total_tls', or 'none'"
  validation {
    condition     = contains(["advanced_pack", "total_tls", "none"], var.certificate_mode)
    error_message = "certificate_mode must be one of: advanced_pack, total_tls, none"
  }
}

variable "certificate_authority" {
  type        = string
  default     = "lets_encrypt"
  description = "Certificate authority for wildcard certificate: 'lets_encrypt', 'google', or 'ssl_com'"
  validation {
    condition     = contains(["lets_encrypt", "google", "ssl_com"], var.certificate_authority)
    error_message = "certificate_authority must be one of: lets_encrypt, google, ssl_com"
  }
}
