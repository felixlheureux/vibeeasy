import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import authUnit from "../apps/auth/vitest.config.js";
import authIntegration from "../apps/auth/vitest.integration.config.js";
import authNoCimd from "../apps/auth/vitest.oauth-no-cimd.config.js";
import authWorker from "../apps/auth/vitest.runtime.config.js";
import platformAppAuth from "../apps/platform/vitest.app-auth.config.js";
import platformUnit from "../apps/platform/vitest.config.js";
import platformIntegration from "../apps/platform/vitest.integration.config.js";
import oauthBrowser from "../apps/platform/vitest.oauth-browser.config.js";
import platformWorker from "../apps/platform/vitest.runtime.config.js";
import platformWorkerCli from "../apps/platform/vitest.worker-cli.config.js";
import workerPolicy from "../vitest.worker.shared.js";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
type DryTask = {
  taskId: string;
  command: string;
  dependencies: string[];
};
const dryTasks = (...args: string[]): DryTask[] =>
  JSON.parse(
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/repository-tasks.ts", ...args, "--dry=json"],
      { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
    ),
  ).tasks;
const executable = (tasks: DryTask[]) =>
  tasks.filter((task) => task.command !== "<NONEXISTENT>");
const select = (cwd: string, config: typeof platformUnit) =>
  globSync(config.test?.include ?? [], {
    cwd: resolve(root, cwd),
    exclude: config.test?.exclude ?? [],
  });

// Native config evaluation performs Docker preflight. Inspect its literal
// discovery selector without creating provider resources in structural tests.
function nativeSelector(path: string) {
  const match = read(path).match(/include:\s*\[\s*"([^"\n]+)",?\s*\]/);
  if (!match?.[1]) throw new Error(`Missing literal fixture selector: ${path}`);
  return { test: { include: [match[1]] } };
}

describe("test resource lane ownership", () => {
  it("gives every Auth and Platform test exactly one resource owner", () => {
    for (const [cwd, configs] of [
      ["apps/auth", [authUnit, authIntegration, authWorker, authNoCimd]],
      [
        "apps/platform",
        [
          platformUnit,
          platformIntegration,
          platformWorker,
          platformAppAuth,
          platformWorkerCli,
          oauthBrowser,
          nativeSelector("apps/platform/vitest.sandbox-native.config.ts"),
          nativeSelector("apps/platform/vitest.sandbox-egress.config.ts"),
          nativeSelector("apps/platform/vitest.migrations-native.config.ts"),
          nativeSelector("apps/platform/vitest.builds-native.config.ts"),
        ],
      ],
    ] as const) {
      const selected = configs.flatMap((config) => select(cwd, config));
      const all = globSync(["src/**/*.test.ts", "tests/**/*.test.ts"], {
        cwd: resolve(root, cwd),
      });
      expect(selected.toSorted()).toEqual(all.toSorted());
      expect(new Set(selected).size).toBe(selected.length);
    }
  });

  it("keeps DB fixtures off unit, Workers and CLI runtime boundaries", () => {
    for (const config of [
      authUnit,
      platformUnit,
      platformWorker,
      platformAppAuth,
      platformWorkerCli,
    ]) {
      expect(config.test?.globalSetup ?? []).toEqual([]);
    }
    for (const [cwd, config] of [
      ["apps/auth", authIntegration],
      ["apps/platform", platformIntegration],
    ] as const) {
      expect(config.test?.globalSetup).toHaveLength(1);
      for (const file of select(cwd, config)) {
        expect(read(`${cwd}/${file}`), file).toContain('inject("databaseUrl")');
      }
    }
    expect(read("apps/platform/vitest.sandbox-egress.config.ts")).not.toContain(
      "integration-setup.ts",
    );
    expect(select("apps/platform", platformUnit)).toContain(
      "src/ide/workspace-admission-client.test.ts",
    );
    expect(select("apps/platform", platformWorker)).toContain(
      "tests/runtime/retired-browser.runtime.test.ts",
    );
    expect(select("apps/platform", platformWorkerCli)).toEqual([
      "tests/runtime-node/local-d1-export.runtime.test.ts",
    ]);
  });

  it("keeps native tests independent of the PostgreSQL fixture", () => {
    const foundation = "apps/platform/vitest.sandbox-native.config.ts";
    const shared = read("apps/platform/tests/runtime/native-test-config.ts");
    expect(read(foundation)).not.toContain("integration-setup");
    expect(shared).not.toContain("integration-setup");
    for (const file of select("apps/platform", nativeSelector(foundation)))
      expect(read(`apps/platform/${file}`), file).not.toContain(
        'inject("databaseUrl")',
      );
    const { tasks } = JSON.parse(read("turbo.json"));
    expect(tasks["test:runtime:sandbox:foundation"]).toEqual({
      cache: false,
      dependsOn: [],
    });
    expect(tasks).not.toHaveProperty("test:runtime:sandbox:db");
  });

  it("keeps native egress composition narrow and explicit", () => {
    const egress = read("apps/platform/vitest.sandbox-egress.config.ts");
    expect(egress).not.toContain("vitest.sandbox-native");
    expect(egress).toContain("provide: { nativeImage }");
    const base = read("apps/platform/tests/runtime/native-config.ts");
    for (const source of [egress, base]) {
      expect(source).not.toContain("integration-setup");
      expect(source).not.toContain("testApplication");
      expect(source).not.toContain("dependencyFiles");
    }
    const { tasks } = JSON.parse(read("turbo.json"));
    for (const lane of ["test:runtime:sandbox", "test:runtime:sandbox:egress"])
      expect(tasks[lane]).toEqual({ cache: false, dependsOn: [] });
  });

  it("allows only qualified no-output checks while preserving fresh owners", () => {
    const { tasks } = JSON.parse(read("turbo.json"));
    const typechecks = ["config", "contracts", "db", "dispatch", "ui"];
    const tests = ["config", "contracts"];
    const allowed = new Set([
      ...typechecks.map((name) => `@vibeeasy/${name}#typecheck`),
      ...tests.map((name) => `@vibeeasy/${name}#test`),
    ]);
    for (const name of typechecks) {
      const task = tasks[`@vibeeasy/${name}#typecheck`];
      expect(task.cache).toBe(true);
      expect(task.outputs).toEqual([]);
      expect(task.inputs).toContain("$TURBO_ROOT$/tsconfig.base.json");
      expect(task.env).toEqual(
        expect.arrayContaining(["VIBEEASY_CACHE_TOOLCHAIN", "NODE_OPTIONS"]),
      );
    }
    for (const name of tests) {
      const task = tasks[`@vibeeasy/${name}#test`];
      expect(task).toMatchObject({
        cache: true,
        dependsOn: ["//#check:early"],
        outputs: [],
      });
      expect(task.inputs).toContain("$TURBO_ROOT$/vitest.shared.ts");
      expect(task.env).toEqual(expect.arrayContaining(["CI", "TZ"]));
    }
    for (const [name, task] of Object.entries(tasks)) {
      if (!allowed.has(name)) expect(task, name).toHaveProperty("cache", false);
    }
    const launcher = read("scripts/repository-tasks.ts");
    expect(launcher).toContain('"--cache=local:rw"');
    expect(launcher).toContain('TURBO_FORCE: "true"');
    expect(launcher).toContain('installedVersion("vitest")');
    for (const name of [
      "TURBO_API",
      "TURBO_TOKEN",
      "TURBO_TEAM",
      "TURBO_TEAMID",
    ])
      expect(launcher).toContain(`"${name}"`);
    expect(tasks.typecheck).toEqual({
      cache: false,
      dependsOn: ["^typecheck"],
    });
    const dependencies = tasks["//#test:packages:run"].dependsOn;
    expect(dependencies).toEqual(
      expect.arrayContaining([
        "@vibeeasy/auth#test:unit",
        "@vibeeasy/auth#test:integration",
        "@vibeeasy/platform#test:unit",
        "@vibeeasy/platform#test:integration",
        "@vibeeasy/control-panel#test",
      ]),
    );
    expect(
      dependencies.some((task: string) =>
        /worker|native|egress|starter/.test(task),
      ),
    ).toBe(false);
    const { scripts } = JSON.parse(read("package.json"));
    expect(scripts["test:packages:run"]).toBe("corepack pnpm test:root");
    expect(scripts["test:packages"]).toBe(
      "node --import tsx scripts/repository-tasks.ts test:packages:run",
    );
    expect(tasks).not.toHaveProperty("//#test:packages");
    expect(scripts["test:native"]).toContain(
      "test:runtime:sandbox:foundation --filter=@vibeeasy/platform --concurrency=1",
    );
    expect(scripts["test:egress"]).toContain(
      "test:runtime:sandbox:egress --filter=@vibeeasy/platform",
    );
  });

  it("bounds isolated Workers without selecting the Node pool or retrying", () => {
    expect(workerPolicy.test).toMatchObject({
      maxWorkers: 2,
      fileParallelism: true,
      isolate: true,
      retry: 0,
    });
    expect(workerPolicy.test).not.toHaveProperty("pool");
    expect(
      platformWorker.plugins?.map((plugin: { name: string }) => plugin.name),
    ).toEqual(["@cloudflare/vitest-plugin"]);
    expect(platformUnit.plugins ?? []).toEqual([]);
    expect(platformIntegration.plugins ?? []).toEqual([]);
    expect(platformWorkerCli.plugins ?? []).toEqual([]);
  });

  it("exposes actual lanes to Turbo without running the package aggregate again", () => {
    const { tasks } = JSON.parse(read("turbo.json"));
    for (const [name, lanes] of [
      ["auth", ["test:unit", "test:integration", "test:worker"]],
      [
        "platform",
        ["test:unit", "test:integration", "test:worker", "test:worker:cli"],
      ],
    ] as const) {
      const aggregate = tasks[`@vibeeasy/${name}#test:lanes`];
      expect(aggregate.dependsOn).toEqual(lanes);
      const { scripts } = JSON.parse(read(`apps/${name}/package.json`));
      expect(scripts["test:lanes"]).toBeUndefined();
      for (const lane of lanes) {
        expect(tasks[lane].cache).toBe(false);
        expect(scripts[lane]).toMatch(/^vitest run --config /);
      }
    }
  });

  it("keeps selected package and resource leaves free of dependency test suites", () => {
    for (const [pkg, lane] of [
      ["@vibeeasy/auth", "test:unit"],
      ["@vibeeasy/auth", "test:integration"],
      ["@vibeeasy/auth", "test:worker"],
      ["@vibeeasy/platform", "test:unit"],
      ["@vibeeasy/platform", "test:integration"],
      ["@vibeeasy/platform", "test:worker"],
      ["@vibeeasy/platform", "test:worker:cli"],
      ["@vibeeasy/platform", "test"],
      ["@vibeeasy/db", "test"],
      ["@vibeeasy/control-panel", "test"],
    ] as const) {
      const tasks = dryTasks(lane, `--filter=${pkg}`);
      expect(
        executable(tasks).map((task) => task.taskId),
        `${pkg} ${lane}`,
      ).toEqual(expect.arrayContaining([`${pkg}#${lane}`]));
      expect(
        tasks.find((task) => task.taskId === `${pkg}#${lane}`)?.dependencies,
      ).toContain("//#check:early");
    }
  });

  it("retains every complete-gate owner and its nested starter/static proof", () => {
    const tasks = dryTasks("check:repo");
    expect(
      executable(tasks)
        .map((task) => task.taskId)
        .toSorted(),
    ).toEqual(
      [
        "//#check:repo",
        "//#check:early",
        "//#check:early:contracts",
        "//#check:architecture",
        "//#config:scan",
        "//#docs:check",
        "//#lint",
        "//#sandbox:check",
        "//#test:conventions",
        "//#test:root",
        "//#test:starter",
        "//#typecheck:tooling",
        "@vibeeasy/auth#test:integration",
        "@vibeeasy/auth#test:unit",
        "@vibeeasy/auth#test:worker",
        "@vibeeasy/auth#typecheck",
        "@vibeeasy/config#test",
        "@vibeeasy/config#typecheck",
        "@vibeeasy/contracts#test",
        "@vibeeasy/contracts#typecheck",
        "@vibeeasy/control-panel#build",
        "@vibeeasy/control-panel#test",
        "@vibeeasy/control-panel#typecheck",
        "@vibeeasy/db#test",
        "@vibeeasy/db#typecheck",
        "@vibeeasy/dispatch#test",
        "@vibeeasy/dispatch#typecheck",
        "@vibeeasy/platform#test:integration",
        "@vibeeasy/platform#test:unit",
        "@vibeeasy/platform#test:worker",
        "@vibeeasy/platform#test:worker:cli",
        "@vibeeasy/platform#typecheck",
        "@vibeeasy/ui#typecheck",
        "vibeeasy-app#typecheck",
        "vibeeasy-basic#build",
        "vibeeasy-basic#typecheck",
        "vibeeasy-game#build",
        "vibeeasy-game#typecheck",
        "vibeeasy-website#build",
        "vibeeasy-website#typecheck",
      ].toSorted(),
    );
    const byId = new Map(tasks.map((task) => [task.taskId, task]));
    expect(byId.get("//#test:root")?.dependencies).toContain("//#test:starter");
    expect(byId.get("//#test:root")?.dependencies).toContain("//#check:early");
    for (const task of executable(tasks).filter(
      (task) =>
        /#(?:test(?::|$)|build$)/.test(task.taskId) &&
        task.taskId !== "//#test:conventions",
    ))
      expect(task.dependencies, task.taskId).toContain("//#check:early");
    expect(byId.get("//#check:repo")?.dependencies).toEqual(
      expect.arrayContaining([
        "//#test:root",
        "//#typecheck:tooling",
        "@vibeeasy/control-panel#build",
      ]),
    );
    expect(byId.get("//#check:repo")?.command).toBe(
      "corepack pnpm test:starter:live-d1",
    );
    expect(byId.get("//#check:early:contracts")?.command).toBe(
      "corepack pnpm test:early",
    );
    const earlyFiles = JSON.parse(read("package.json")).scripts["test:early"];
    expect(earlyFiles).toContain("vitest.early.config.ts");
    expect(read("vitest.early.config.ts")).toContain(
      'include: ["tests/mcp-instructions.test.ts"]',
    );
    expect(read("vitest.root.config.ts")).toContain(
      '"tests/mcp-instructions.test.ts"',
    );
    for (const owner of [
      "//#check:early:contracts",
      "//#check:architecture",
      "//#config:scan",
      "//#docs:check",
      "//#lint",
      "//#sandbox:check",
      "//#test:conventions",
    ])
      expect(tasks.filter((task) => task.taskId === owner)).toHaveLength(1);
    expect(byId.get("//#test:starter")?.command).toContain(
      "--filter vibeeasy-game test",
    );
    const { scripts } = JSON.parse(read("package.json"));
    expect(scripts["check:static"]).toContain("corepack pnpm sandbox:check");
    expect(scripts["check:static"]).toContain("corepack pnpm docs:check");
    expect(scripts["check:static"]).toContain(
      "corepack pnpm check:architecture",
    );
    expect(scripts["typecheck:tooling"]).toContain(
      "tsc -p tsconfig.tooling.json",
    );
    const platformScripts = JSON.parse(
      read("apps/platform/package.json"),
    ).scripts;
    expect(platformScripts.typecheck).toContain("tsc --noEmit");
    expect(platformScripts.typecheck).toContain(
      "tsc -p tsconfig.runtime-tooling.json",
    );
  });
});
