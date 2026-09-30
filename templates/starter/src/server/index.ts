import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import { sql } from "drizzle-orm";

type Bindings = { DB: D1Database };
const app = new Hono<{ Bindings: Bindings }>();

app.get("/health", (c) => c.json({ status: "ok" }));
app.get("/api/hello", (c) => c.json({ message: "Hello from VibeEasy" }));
app.get("/api/database", async (c) => {
  const db = drizzle(c.env.DB);
  const rows = await db.all<{ count: number }>(sql`select count(*) as count from notes`);
  return c.json({ status: "ok", count: rows[0]?.count ?? 0 });
});

export default app;
