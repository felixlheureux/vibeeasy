import { verifyAndExtractPreviewId } from "./tokens.js";
import { Sandbox as BaseSandbox, getSandbox } from "@cloudflare/sandbox";
import type { Env } from "./types.js";
import { GenerationFenceManager } from "./fence.js";
import { ContainerManager } from "./container.js";
import { PreviewProxyHandler } from "./proxy.js";
import { RequestRouter } from "./router.js";

/**
 * Sandbox is the core Durable Object controlling a preview sandbox container.
 * 
 * Invariants:
 * 1. Fencing and process identity survive in DO SQLite storage (ctx.storage.sql).
 * 2. Extends @cloudflare/sandbox BaseSandbox to inherit container management.
 * 3. Stateless ContainerManager interacts with the disposable container.
 */
export class Sandbox extends BaseSandbox<Env> {
  private fenceManager: GenerationFenceManager;
  private containerManager: ContainerManager;
  private proxyHandler: PreviewProxyHandler;
  private router: RequestRouter;
  private logBuffer: string[] = [];

  constructor(ctx: DurableObjectState<{}>, env: Env) {
    // Provide a mocked container capability in local test environments where
    // workerd does not mount a physical Docker container daemon.
    if ((ctx as any).container === undefined) {
      (ctx as any).container = {
        running: false,
        start: () => {},
        destroy: async () => {},
        monitor: () => new Promise(() => {}),
        getTcpPort: (p: number) => p,
        signal: () => {},
        interceptOutboundHttp: async () => {},
        interceptOutboundHttps: async () => {},
        interceptAllOutboundHttp: async () => {},
      };
    }
    super(ctx, env);
    this.fenceManager = new GenerationFenceManager(ctx.storage);
    this.containerManager = new ContainerManager();
    this.proxyHandler = new PreviewProxyHandler();
    this.router = new RequestRouter(
      this.fenceManager,
      this.containerManager,
      this.proxyHandler,
      env
    );
  }

  override async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    const previewId = path.startsWith("/p/")
      ? await verifyAndExtractPreviewId(path.split("/")[2], this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret")
      : path.split("/")[3];
    if (!previewId) return new Response("Invalid preview", { status: 404 });
    // getSandbox decorates RPC process descriptors with the SDK handle methods.
    const client = getSandbox(this.env.Sandbox, previewId);
    return await this.router.handle(request, client, this.logBuffer);
  }
}
