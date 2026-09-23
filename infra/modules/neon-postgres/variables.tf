variable "name" {
  type = string
}

variable "region_id" {
  type = string
}

variable "protect_default_branch" {
  type = bool
}

variable "history_retention_seconds" {
  type    = number
  default = 21600
}
