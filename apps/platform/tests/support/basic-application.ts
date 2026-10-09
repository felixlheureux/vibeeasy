import basic from "../../src/projects/templates/basic-v1.json" with {
  type: "json",
};

/** Explicit test application authored on Basic; not a selectable template artifact. */
export const testApplicationMarker = `export function App() {
  return <main><h1>VibeEasy Test Application</h1><p id="e2e-marker">VIBEEASY_E2E_INITIAL</p></main>;
}
`;

export const testDatabaseMigration = `CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);`;

export const testDatabaseConfig = {
  ...JSON.parse(basic["wrangler.jsonc"]),
  d1_databases: [
    {
      binding: "DB",
      database_name: "test-application",
      database_id: "local",
      migrations_dir: "migrations",
    },
  ],
};

export const testDatabaseServer = `import { Hono } from "hono";
type Bindings = { DB: D1Database };
const app = new Hono<{ Bindings: Bindings }>();
app.get("/health", c => c.json({ status: "ok" }));
app.get("/api/hello", c => c.json({ message: "Hello from VibeEasy" }));
app.get("/api/database", async c => {
  const row = await c.env.DB.prepare("SELECT count(*) AS count FROM notes").first<{ count: number }>();
  return c.json({ status: "ok", count: row?.count ?? 0 });
});
export default app;
`;

export const basicTestApplication: Record<string, string> = {
  ...basic,
  "src/client/App.tsx": testApplicationMarker,
  "src/server/index.ts": testDatabaseServer,
  "wrangler.jsonc": JSON.stringify(testDatabaseConfig),
  "migrations/0000_notes.sql": testDatabaseMigration,
};

export const basicDependencyFiles = Object.fromEntries(
  ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].map((name) => [
    name,
    basic[name as keyof typeof basic],
  ]),
);
