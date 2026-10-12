import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  exactWorkerDeployArgs,
  prepareWorkerSourceMaps,
} from "../scripts/worker-source-maps.js";

describe("exact Worker source-map handoff", () => {
  it("injects/uploads the same artifact deployed without a second build, isolating upload credentials", () => {
    const fixture = mkdtempSync(join(tmpdir(), "vibeeasy-map-test-"));
    const release = "a".repeat(40);
    const configPath = join(fixture, "wrangler.json");
    writeFileSync(
      configPath,
      JSON.stringify({
        main: "src/entrypoint.ts",
        vars: { VIBEEASY_RELEASE: release },
      }),
    );
    const calls: { args: string[]; env: Record<string, string> }[] = [];
    const uploadEnv = {
      SENTRY_AUTH_TOKEN: "upload-only",
      SENTRY_PROJECT: "auth",
    };
    const wranglerEnv = { CLOUDFLARE_API_TOKEN: "deploy-only" };
    let artifact: ReturnType<typeof prepareWorkerSourceMaps> | undefined;
    try {
      artifact = prepareWorkerSourceMaps(
        { configPath, release, uploadEnv, wranglerEnv },
        (args, env) => {
          calls.push({ args, env });
          const dir =
            args[0] === "wrangler"
              ? args[args.indexOf("--outdir") + 1]
              : args.at(-1);
          if (!dir) throw new Error("Missing artifact directory");
          if (args[0] === "wrangler") {
            writeFileSync(join(dir, "entrypoint.js"), "original");
            writeFileSync(join(dir, "entrypoint.js.map"), "{}");
          } else if (args[2] === "inject") {
            writeFileSync(
              join(dir, "entrypoint.js"),
              "original;_sentryDebugIds",
            );
            writeFileSync(
              join(dir, "entrypoint.js.map"),
              JSON.stringify({
                debug_id: "12345678-1234-1234-1234-123456789abc",
              }),
            );
          }
        },
      );
      expect(calls.map((x) => x.args.slice(0, 3))).toEqual([
        ["wrangler", "deploy", "--config"],
        ["sentry-cli", "sourcemaps", "inject"],
        ["sentry-cli", "sourcemaps", "upload"],
      ]);
      const [buildCall, injectCall, uploadCall] = calls;
      if (!buildCall || !injectCall || !uploadCall)
        throw new Error("Incomplete artifact handoff");
      expect(buildCall.env).toBe(wranglerEnv);
      expect(injectCall.env).toBe(uploadEnv);
      expect(uploadCall.args).toContain(release);
      expect(readFileSync(artifact.entrypoint, "utf8")).toBe(
        "original;_sentryDebugIds",
      );
      expect(exactWorkerDeployArgs(configPath, artifact.entrypoint)).toEqual([
        "pnpm",
        "exec",
        "wrangler",
        "deploy",
        artifact.entrypoint,
        "--config",
        configPath,
        "--no-bundle",
        "--minify=false",
        "--upload-source-maps",
      ]);
    } finally {
      artifact?.dispose();
      rmSync(fixture, { recursive: true, force: true });
    }
  });
  it("rejects release drift before running any build or upload", () => {
    const fixture = mkdtempSync(join(tmpdir(), "vibeeasy-map-test-"));
    try {
      const configPath = join(fixture, "wrangler.json");
      writeFileSync(
        configPath,
        JSON.stringify({ vars: { VIBEEASY_RELEASE: "b".repeat(40) } }),
      );
      expect(() =>
        prepareWorkerSourceMaps(
          {
            configPath,
            release: "a".repeat(40),
            uploadEnv: {},
            wranglerEnv: {},
          },
          () => {
            throw Error("must not run");
          },
        ),
      ).toThrow("release mismatch");
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});
