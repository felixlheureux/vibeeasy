import type { Env } from "../../src/env.js";
import { ProductionMigrationRunner as Runner } from "../../src/sandbox/production-migration-runner.js";

export { DirectoryBackupGateway } from "../../src/sandbox/source-backups.js";
export class ProductionMigrationRunner extends Runner {
  constructor(ctx: DurableObjectState, env: Env) {
    const container = ctx.container;
    if (!container) throw new Error("Missing native fixture container");
    const start = container.start.bind(container);
    Object.defineProperty(container, "start", {
      value: (options: ContainerStartupOptions) =>
        start({ ...options, enableInternet: false }),
    });
    super(ctx, env);
  }
}
export default {
  fetch() {
    return new Response("Not Found", { status: 404 });
  },
};
