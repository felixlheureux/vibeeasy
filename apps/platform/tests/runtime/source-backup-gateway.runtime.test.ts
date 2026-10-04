import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/index.js";
import { SOURCE_BACKUP_STORAGE } from "../../src/sandbox/source-backups.js";

describe("DirectoryBackupGateway trust boundary", () => {
  it("serves only the trusted grant object and rejects list/delete/control access from HTTP", async () => {
    const own = `${SOURCE_BACKUP_STORAGE.prefix}${crypto.randomUUID()}.tar.zst`;
    const other = `${SOURCE_BACKUP_STORAGE.prefix}${crypto.randomUUID()}.tar.zst`;
    await env.DEVELOPMENT_SOURCE_BACKUPS.put(own, "granted");
    await env.DEVELOPMENT_SOURCE_BACKUPS.put(other, "private");
    try {
      await runInDurableObject(
        env.PROJECT_SANDBOX.getByName(crypto.randomUUID()),
        async (_instance, state) => {
          const props = {
            protocolVersion: 1 as const,
            mode: "read" as const,
            ...SOURCE_BACKUP_STORAGE,
            key: own,
          };
          const grant = state.exports.DirectoryBackupGateway({ props });
          const response = await grant.fetch(
            new Request(
              `http://backups.sandbox.internal/object?key=${encodeURIComponent(other)}`,
              { headers: { Range: "bytes=0-6" } },
            ),
          );
          expect(response.status).toBe(206);
          expect(await response.text()).toBe("granted");
          for (const [path, method] of [
            ["/", "GET"],
            ["/object", "DELETE"],
            ["/createUpload", "POST"],
            [`/${other}`, "GET"],
          ]) {
            const denied = await grant.fetch(
              new Request(`http://backups.sandbox.internal${path}`, {
                method,
                headers: { Range: "bytes=0-6" },
              }),
            );
            expect(denied.status).toBe(403);
          }
          const denied = state.exports.DirectoryBackupGateway({
            props: { ...props, mode: "deny" },
          });
          expect(
            (
              await denied.fetch(
                new Request("http://backups.sandbox.internal/object"),
              )
            ).status,
          ).toBe(403);
        },
      );
    } finally {
      await env.DEVELOPMENT_SOURCE_BACKUPS.delete([own, other]);
    }
  });
  it("has no public Worker HTTP route", async () => {
    expect(
      (
        await worker.fetch(
          new Request("https://backups.sandbox.internal/object"),
          env,
        )
      ).status,
    ).toBe(404);
  });
});
