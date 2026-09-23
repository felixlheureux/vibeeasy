export type ConfigKeyKind =
  | "secret"
  | "public_config"
  | "operator_credential"
  | "local_credential"
  | "test_credential"
  | "derived";

export type ConfigSource =
  | "doppler"
  | "git"
  | "ci_bootstrap"
  | "opentofu"
  | "git_sha"
  | "provider";

export type ConfigOwner =
  | "auth"
  | "platform"
  | "local_db"
  | "infra"
  | "deploy"
  | "cloud_test"
  | "ci_bootstrap";

export type ConfigDestination =
  | "auth_secret"
  | "auth_var"
  | "platform_secret"
  | "platform_var"
  | "dispatch_var"
  | "wrangler_binding"
  | "tofu_env"
  | "tooling_env"
  | "cloud_test_config"
  | "ci_bootstrap_only";

export interface ConfigKeyDefinition {
  readonly key: string;
  readonly kind: ConfigKeyKind;
  readonly source: ConfigSource;
  readonly owner: ConfigOwner;
  readonly destinations: readonly ConfigDestination[];
  readonly forbiddenDestinations?: readonly string[];
  readonly description: string;
}

export declare const CONFIG_CONTRACT: readonly ConfigKeyDefinition[];
export declare const CONFIG_BY_KEY: Map<string, ConfigKeyDefinition>;
