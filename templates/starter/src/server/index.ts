import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import { sql } from "drizzle-orm";

type Bindings = { DB: D1Database };
const app = new Hono<{ Bindings: Bindings }>();

app.get("/health", (c) => c.json({ status: "ok" }));
app.get("/api/hello", (c) => c.json({ message: "Hello from VibeEasy" }));
app.get("/api/database", async (c) => {
  const db = drizzle(c.env.DB);
  const result = await db.run(sql`select 1`);
  return c.json({ status: result.success ? "ok" : "error" });
});

export default app;
