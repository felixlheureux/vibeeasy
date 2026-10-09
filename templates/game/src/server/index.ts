import { Hono } from "hono";
import type { Bindings } from "./env";

const app = new Hono<{ Bindings: Bindings }>();
app.get("/health", (c) => c.json({ status: "ok" }));
app.notFound((c) => c.json({ error: "not_found" }, 404));
app.onError((_, c) => c.json({ error: "internal_error" }, 500));
export default app;
