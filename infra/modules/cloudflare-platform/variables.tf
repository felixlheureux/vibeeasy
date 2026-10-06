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



variable "platform_script_name" {
  type        = string
  default     = null
  description = "Cloudflare Worker script name to bind the preview route to (e.g., vibeeasy-platform or api-dev)"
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
