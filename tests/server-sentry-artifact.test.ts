import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getSanitizedBaseEnv } from "@vibeeasy/config";
import { build } from "esbuild";
import { expect, it } from "vitest";

it("retains the injected debug ID and compiled stack coordinates through both real SDK privacy boundaries", async () => {
  const directory = await mkdtemp(join(tmpdir(), "vibeeasy-sentry-artifact-"));
  try {
    for (const [service, basename] of [
      ["auth", "entrypoint"],
      ["platform", "index"],
    ] as const) {
      const entry = join(directory, `${service}.ts`);
      const artifact = join(directory, `${basename}.js`);
      const producer =
        service === "platform" ? "platformDefectCapture" : "authDefectCapture";
      await writeFile(
        entry,
        `import { ${producer} } from ${JSON.stringify(resolve(`apps/${service}/src/sentry.ts`))};
export async function observe() {
 const pending = [], envelopes = [];
 const capture = ${producer}({ SENTRY_${service.toUpperCase()}_DSN: 'https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/1', VIBEEASY_RELEASE: '${"a".repeat(40)}', VIBEEASY_ENVIRONMENT: 'test' }, { waitUntil(work) { pending.push(work); } }, () => ({ send: async envelope => { envelopes.push(envelope); return { statusCode: 200 }; }, flush: async () => true }));
 capture(new Error('Artifact storage refused password=artifact-password'), { error_code: 'internal.unexpected' });
 await Promise.all(pending);
 return envelopes;
}
`,
      );
      await build({
        entryPoints: [entry],
        outfile: artifact,
        bundle: true,
        format: "esm",
        platform: "node",
        target: "es2022",
        minify: true,
        sourcemap: "external",
        external: ["node:*", "cloudflare:*"],
        conditions: ["workerd", "worker", "browser"],
      });
      execFileSync(
        resolve("node_modules/.bin/sentry-cli"),
        ["sourcemaps", "inject", directory],
        { env: getSanitizedBaseEnv(), stdio: "pipe" },
      );
      const map = JSON.parse(await readFile(`${artifact}.map`, "utf8"));
      const compiled = await import(pathToFileURL(artifact).href);
      const envelopes = await compiled.observe();
      expect(envelopes).toHaveLength(1);
      const event = envelopes[0][1].find(
        (item: [{ type: string }, unknown]) => item[0].type === "event",
      )[1];
      expect(event.debug_meta.images).toContainEqual({
        type: "sourcemap",
        code_file: `${basename}.js`,
        debug_id: map.debug_id ?? map.debugId,
      });
      expect(
        event.exception.values[0].stacktrace.frames.length,
      ).toBeGreaterThan(0);
      expect(
        event.exception.values[0].stacktrace.frames.every(
          (frame: { filename: string; lineno: number; colno: number }) =>
            frame.filename === `${basename}.js` &&
            frame.lineno > 0 &&
            frame.colno > 0,
        ),
      ).toBe(true);
      expect(
        map.sources.some((source: string) =>
          source.endsWith(`apps/${service}/src/sentry.ts`),
        ),
      ).toBe(true);
      expect(JSON.stringify(envelopes)).toContain("Artifact storage refused");
      expect(
        event.exception.values[0].stacktrace.frames.some(
          (frame: { function?: string }) => typeof frame.function === "string",
        ),
      ).toBe(true);
      expect(JSON.stringify(envelopes)).not.toContain("artifact-password");
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
