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

variable "zone_id" {
  type        = string
  default     = null
  description = "Cloudflare Zone ID for retained service domains and Live routing"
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

variable "platform_script_name" {
  type        = string
  default     = null
  description = "Platform Worker script name for the retained API Custom Domain"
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
