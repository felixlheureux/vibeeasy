import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { prepareDashboardSourceMaps } from "../scripts/dashboard-source-maps";

it("uploads the injected client bytes once and removes public maps on success/failure", () => {
  for (const fail of [false, true]) {
    const directory = mkdtempSync(
      join(tmpdir(), "vibeeasy-dashboard-maps-test-"),
    );
    const js = join(directory, "index-test.js");
    const map = `${js}.map`;
    writeFileSync(js, "compiled");
    writeFileSync(map, "{}");
    const calls: string[][] = [];
    try {
      const run = () =>
        prepareDashboardSourceMaps(
          {
            directory,
            release: "a".repeat(40),
            uploadEnv: { SENTRY_AUTH_TOKEN: "upload-only" },
          },
          (args, env) => {
            expect(env).toEqual({ SENTRY_AUTH_TOKEN: "upload-only" });
            calls.push(args);
            if (args[2] === "inject") {
              writeFileSync(js, "compiled; _sentryDebugIds");
              writeFileSync(
                map,
                JSON.stringify({
                  debug_id: "11111111-1111-1111-1111-111111111111",
                }),
              );
            } else {
              expect(readFileSync(js, "utf8")).toBe(
                "compiled; _sentryDebugIds",
              );
              expect(existsSync(map)).toBe(true);
              if (fail) throw new Error("upload failed");
            }
          },
        );
      if (fail) expect(run).toThrow("upload failed");
      else run();
      expect(calls.map((args) => args[2])).toEqual(["inject", "upload"]);
      expect(existsSync(map)).toBe(false);
      expect(readFileSync(js, "utf8")).toBe("compiled; _sentryDebugIds");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
});
