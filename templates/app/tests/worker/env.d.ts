import type { applyD1Migrations } from "cloudflare:test";
import type { AppEnv } from "../../src/server/env";

type Bindings = AppEnv["Bindings"];
declare global {
  namespace Cloudflare {
    interface Env extends Bindings {
      TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
    }
    interface GlobalProps {
      mainModule: typeof import("../../src/server/index");
    }
  }
}
