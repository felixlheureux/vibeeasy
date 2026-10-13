import type { Env } from "../../src/env.js";
import { ProjectSandbox as NativeProjectSandbox } from "../../src/sandbox/project-sandbox.js";

export { ProjectCoordinator } from "../../src/sandbox/coordinator.js";
export { ProjectMaintenance } from "../../src/sandbox/project-maintenance.js";
export { DirectoryBackupGateway } from "../../src/sandbox/source-backups.js";

// Retain the real production admission/I/O/lifecycle, changing only native
// startup networking. DurableObjectState must remain the actual workerd object.
export class ProjectSandbox extends NativeProjectSandbox {
  constructor(ctx: DurableObjectState, env: Env) {
    const container = ctx.container;
    if (!container) throw new Error("Missing native fixture container");
    const start = container.start.bind(container);
    Object.defineProperty(container, "start", {
      configurable: true,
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
