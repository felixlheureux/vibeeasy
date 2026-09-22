import type { Env as PlatformEnv } from "../src/env.js";

declare global {
  namespace Cloudflare {
    interface Env extends PlatformEnv {}
    interface GlobalProps {
      mainModule: typeof import("../src/index.js");
      durableNamespaces: "AppCoordinator" | "Sandbox";
    }
  }
}
