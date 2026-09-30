import { execFile, spawn } from "node:child_process";
import {
  cp,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const starter = resolve("templates/starter");
const checkout = await mkdtemp(join(tmpdir(), "vibeeasy-live-d1-"));
const persist = join(checkout, ".local-d1");
let server: ReturnType<typeof spawn> | undefined;

async function request(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`http://127.0.0.1:5173${path}`, init);
}

async function start(): Promise<void> {
  server = spawn(
    join(checkout, "node_modules/.bin/vite"),
    ["--host", "127.0.0.1", "--port", "5173"],
    {
      cwd: checkout,
      env: { ...process.env, VIBEEASY_D1_PERSIST_PATH: persist },
      stdio: "pipe",
    },
  );
  let output = "";
  server.stdout?.on("data", (chunk: Buffer) => {
    output += chunk.toString().slice(0, 2000);
  });
  server.stderr?.on("data", (chunk: Buffer) => {
    output += chunk.toString().slice(0, 2000);
  });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null)
      throw new Error(`Vite exited: ${output.slice(-2000)}`);
    try {
      if ((await request("/health")).ok) return;
    } catch {
      /* readiness is observed through HTTP */
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Vite readiness timed out: ${output.slice(-2000)}`);
}

async function stop(): Promise<void> {
  const child = server;
  server = undefined;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  await new Promise<void>((done, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Vite did not exit")),
      10_000,
    );
    child.once("exit", () => {
      clearTimeout(timeout);
      done();
    });
  });
}

async function migrate(): Promise<void> {
  await exec(
    join(checkout, "node_modules/.bin/wrangler"),
    ["d1", "migrations", "apply", "DB", "--local", `--persist-to=${persist}`],
    {
      cwd: checkout,
      env: { ...process.env, CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
      timeout: 60_000,
    },
  );
}

try {
  await cp(starter, checkout, {
    recursive: true,
    filter: (path) => !path.includes("/node_modules"),
  });
  await symlink(
    join(starter, "node_modules"),
    join(checkout, "node_modules"),
    "dir",
  );
  const entry = join(checkout, "src/server/index.ts");
  const source = await readFile(entry, "utf8");
  await writeFile(
    entry,
    source.replace(
      "export default app;",
      `
app.post("/api/proof/seed", async (c) => {
  await c.env.DB.prepare("INSERT INTO notes (text) VALUES ('retained')").run();
  return c.json({ status: "ok" });
});
app.get("/api/proof/v2", async (c) => {
  const notes = await c.env.DB.prepare("SELECT count(*) AS count FROM notes").first<{ count: number }>();
  const migrated = await c.env.DB.prepare("SELECT count(*) AS count FROM migrated").first<{ count: number }>();
  return c.json({ notes: notes?.count, migrated: migrated?.count });
});
export default app;`,
    ),
  );
  await migrate();
  await start();
  const seeded = await request("/api/proof/seed", { method: "POST" });
  if (!seeded.ok) throw new Error(`Seed via env.DB failed: ${seeded.status}`);
  const before = await request("/api/database");
  if (!before.ok || ((await before.json()) as { count: number }).count !== 1)
    throw new Error("Seeded row was not visible through env.DB");
  await stop();
  await writeFile(
    join(checkout, "migrations/0002_runtime_coherence.sql"),
    "CREATE TABLE migrated (id INTEGER PRIMARY KEY); INSERT INTO migrated (id) VALUES (1);\n",
  );
  await migrate();
  await start();
  const after = await request("/api/proof/v2");
  const actual = after.ok
    ? ((await after.json()) as { notes: number; migrated: number })
    : null;
  if (actual?.notes !== 1 || actual.migrated !== 1)
    throw new Error(
      `Fresh env.DB did not see retained row and new table: ${JSON.stringify(actual)}`,
    );
  process.stdout.write(
    "Fresh Vite env.DB sees the migrated table and retained row.\n",
  );
} finally {
  await stop();
  await rm(checkout, { recursive: true, force: true });
}
