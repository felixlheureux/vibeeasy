import { randomUUID } from "node:crypto";
import { PreviewBrowser } from "./browser.js";
import type { CloudTestConfig } from "./config.js";
import type { CloudMcpClient } from "./mcp.js";
import { CloudflareFixture } from "./providers/cloudflare.js";
import type { GitHubRepositoryFixture } from "./providers/github.js";
import { PostgresFixture } from "./providers/postgres.js";

export function createRunId(): string {
  return `cloud-${randomUUID().slice(0, 8)}`;
}

/** Owns the concrete resources in dependency-safe cleanup order. */
export class CloudAcceptanceWorld {
  readonly browser = new PreviewBrowser();
  readonly postgres: PostgresFixture;
  readonly cloudflare: CloudflareFixture;
  client: CloudMcpClient | undefined;
  github: GitHubRepositoryFixture | undefined;
  userEmail: string | undefined;
  workspaceId: string | undefined;
  appId: string | undefined;
  private disposed = false;

  constructor(config: CloudTestConfig) {
    this.postgres = new PostgresFixture(config);
    this.cloudflare = new CloudflareFixture(config.cloudflare);
  }

  static async run<T>(
    config: CloudTestConfig,
    action: (world: CloudAcceptanceWorld) => Promise<T>,
  ): Promise<T> {
    const world = new CloudAcceptanceWorld(config);
    let primary: unknown;
    try {
      return await action(world);
    } catch (error) {
      primary = error;
      throw error;
    } finally {
      await world.dispose(primary);
    }
  }

  async dispose(primary?: unknown): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    const errors: unknown[] = [];
    const attempt = async (action: () => Promise<void>) => {
      try {
        await action();
      } catch (error) {
        errors.push(error);
      }
    };

    await attempt(() => this.browser.close());
    await attempt(() => this.client?.close() ?? Promise.resolve());
    await attempt(() => this.cloudflare.cleanup(this.appId));
    await attempt(() => this.github?.delete() ?? Promise.resolve());
    await attempt(() =>
      this.postgres.cleanup({
        appId: this.appId,
        workspaceId: this.workspaceId,
        userEmail: this.userEmail,
      }),
    );
    await attempt(() => this.postgres.close());

    if (errors.length > 0) {
      throw new AggregateError(
        primary === undefined ? errors : [primary, ...errors],
        `CLEANUP: ${errors.length} cleanup action(s) failed`,
      );
    }
  }
}
