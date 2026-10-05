import { resolve4, resolve6 } from "node:dns/promises";
import { connect } from "node:tls";
import { expect, it } from "vitest";

// Explicit capability preflight, not a product transport or hosted OAuth proof.
// A blocked connection must fail this lane; it must never become a skipped pass.
it.each(["chatgpt.com", "github.com", "www.google.com"])(
  "establishes original-host verified TLS to a resolved IP for %s in workerd",
  async (host) => {
    const startedAt = Date.now();
    const noRecords = (error: NodeJS.ErrnoException): string[] => {
      if (error.code === "ENOTFOUND" || error.code === "ENODATA") return [];
      throw error;
    };
    const answers = await Promise.all([
      resolve4(host).catch(noRecords),
      resolve6(host).catch(noRecords),
    ]);
    expect(answers[0].length + answers[1].length).toBeGreaterThan(0);
    const address = answers[0][0] ?? answers[1][0]!;
    const controller = new AbortController();
    // Test-only observation budget within the shared five-second test clock.
    const timer = setTimeout(() => controller.abort(), 4_000);
    const socket = connect({
      host: address,
      port: 443,
      servername: host,
      rejectUnauthorized: true,
      signal: controller.signal,
    });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once("error", reject);
        socket.once("secureConnect", () => {
          try {
            expect(socket.authorized).toBe(true);
            resolve();
          } catch (error) {
            reject(error);
          }
        });
      });
      console.info({ host, category: "verified_tls", duration_ms: Date.now() - startedAt });
    } catch {
      console.info({ host, category: "tls_connection_failed", duration_ms: Date.now() - startedAt });
      // Fixed safe wording; no peer payload, certificate, URL query or credentials.
      throw new Error("Pinned workerd could not establish original-host verified TLS");
    } finally {
      clearTimeout(timer);
      socket.destroy();
    }
  },
);
