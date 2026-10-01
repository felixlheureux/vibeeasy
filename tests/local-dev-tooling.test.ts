import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { databaseUp } from "../scripts/local-db.ts";
import { ServiceOutput } from "../scripts/local-dev-output.ts";
import {
  cleanTerminal,
  displayLabel,
  parseTailOptions,
  serviceSelection,
} from "../scripts/local-dev-services.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

describe("local development output", () => {
  it("validates display selectors and bounded tails before launching anything", () => {
    expect([...serviceSelection("api,auth", "local")]).toEqual(["api", "auth"]);
    expect(() => serviceSelection("api", "cloud")).toThrow(/unavailable/);
    expect(() => serviceSelection("missing", "local")).toThrow(
      /Unknown service/,
    );
    expect(() => parseTailOptions(["--tail", "501"])).toThrow(/1–500/);
    expect(cleanTerminal("a\u001b[31mb\u001b[0m\u0000c")).toBe("abc");
    const tty = { isTTY: true } as NodeJS.WriteStream;
    const noColor = process.env.NO_COLOR;
    delete process.env.NO_COLOR;
    try {
      expect(displayLabel("api", tty)).toBe("\u001b[36m[API]\u001b[0m");
      expect(displayLabel("api", tty, true)).toBe("[API]");
      process.env.NO_COLOR = "1";
      expect(displayLabel("api", tty)).toBe("[API]");
    } finally {
      if (noColor === undefined) delete process.env.NO_COLOR;
      else process.env.NO_COLOR = noColor;
    }
  });

  it("records filtered stdout and stderr including split UTF-8 and final partial lines", async () => {
    const dir = mkdtempSync(resolve(tmpdir(), "vibeeasy-logs-"));
    dirs.push(dir);
    const shown = vi
      .spyOn(process.stdout, "write")
      .mockImplementation(() => true);
    const errors = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
    try {
      const output = new ServiceOutput("api", dir, () => false);
      const stdout = new PassThrough();
      const stderr = new PassThrough();
      output.attach(stdout, false);
      output.attach(stderr, true);
      const unicode = Buffer.from("héllo\n");
      stdout.write(unicode.subarray(0, 2));
      stdout.write(unicode.subarray(2));
      stdout.end("last line");
      stderr.end("failure\n");
      await output.close();
      const recorded = readFileSync(resolve(dir, "api.log"), "utf8");
      expect(recorded).toContain("[API] héllo\n");
      expect(recorded).toContain("[API] last line\n");
      expect(recorded).toContain("[API] [stderr] failure\n");
      expect(shown).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
    } finally {
      shown.mockRestore();
      errors.mockRestore();
    }
  });

  it("rejects cloud remote logs and invalid database options without touching Docker", () => {
    const logs = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/local-dev-logs.ts",
        "api",
        "--mode",
        "cloud",
      ],
      { encoding: "utf8", timeout: 5000 },
    );
    expect(logs.status).toBe(1);
    expect(logs.stderr).toContain("pnpm diagnose");
    const db = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/local-db.ts", "logs", "--tail", "0"],
      { encoding: "utf8", timeout: 5000 },
    );
    expect(db.status).toBe(1);
    expect(db.stderr).toContain("--tail must be");
  });

  it("reports a recorder write failure without hanging", async () => {
    const dir = mkdtempSync(resolve(tmpdir(), "vibeeasy-logs-"));
    dirs.push(dir);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const output = new ServiceOutput(
        "api",
        resolve(dir, "absent"),
        () => false,
      );
      const stream = new PassThrough();
      output.attach(stream, false);
      stream.end("line\n");
      await output.close();
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("recorder failed"),
      );
    } finally {
      error.mockRestore();
    }
  });

  it("uses only the existing Compose service and rejects an unhealthy result", () => {
    const dir = mkdtempSync(resolve(tmpdir(), "vibeeasy-docker-"));
    dirs.push(dir);
    const capture = resolve(dir, "calls");
    const script = resolve(dir, "docker");
    writeFileSync(
      script,
      `#!/usr/bin/env node\nconst fs=require('node:fs');const args=process.argv.slice(2);fs.appendFileSync(process.env.CAPTURE_PATH,args.join(' ')+'\\n');if(args[0]==='context') console.log('"unix:///var/run/docker.sock"');else if(args.includes('ps')) console.log(JSON.stringify({Name:'vibeeasy-postgres',Service:'postgres',Project:'docker',State:'running',Health:process.env.FAKE_HEALTH||'healthy'}));`,
    );
    chmodSync(script, 0o755);
    const originalPath = process.env.PATH;
    const originalCapture = process.env.CAPTURE_PATH;
    const originalHealth = process.env.FAKE_HEALTH;
    try {
      process.env.PATH = `${dir}:${originalPath}`;
      process.env.CAPTURE_PATH = capture;
      databaseUp();
      const calls = readFileSync(capture, "utf8");
      expect(calls).toContain("-f ");
      expect(calls).toContain(
        "-p docker up --detach --no-deps --no-recreate --wait --wait-timeout 60 postgres",
      );
      process.env.FAKE_HEALTH = "unhealthy";
      expect(() => databaseUp()).toThrow(/did not become healthy/);
      process.env.DOCKER_HOST = "tcp://remote:2375";
      expect(() => databaseUp()).toThrow(/Unset DOCKER_HOST/);
    } finally {
      process.env.PATH = originalPath;
      if (originalCapture === undefined) delete process.env.CAPTURE_PATH;
      else process.env.CAPTURE_PATH = originalCapture;
      if (originalHealth === undefined) delete process.env.FAKE_HEALTH;
      else process.env.FAKE_HEALTH = originalHealth;
      delete process.env.DOCKER_HOST;
    }
  });
});
