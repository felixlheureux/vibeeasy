import type { Sandbox } from "@cloudflare/sandbox";
import type { HyperdriveBinding } from "@vibeeasy/db";
import type { AppCoordinator } from "./sandbox/coordinator.js";

export interface Env {
  VIBEEASY_ENVIRONMENT?: string;
  VIBEEASY_RELEASE?: string;
  HYPERDRIVE: HyperdriveBinding;
  Sandbox: DurableObjectNamespace<Sandbox<any>>;
  APP_COORDINATOR: DurableObjectNamespace<AppCoordinator>;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  GITHUB_APP_ID: string;
  GITHUB_APP_INSTALLATION_ID: string;
  GITHUB_APP_PRIVATE_KEY_PKCS8: string;
  GITHUB_ORGANIZATION: string;
  GITHUB_STARTER_TEMPLATE: string;
  SANDBOX_SLEEP_AFTER?: string;
  SANDBOX_ACCESS_SECRET: string;
  /** e.g. "sandbox.vibeeasy.dev" — preview traffic is routed to this hostname */
  SANDBOX_HOSTNAME?: string;
}
