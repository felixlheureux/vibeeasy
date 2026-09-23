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
