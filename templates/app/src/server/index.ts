import { Hono } from "hono";
import type { AppEnv } from "./env";
import { notesRoutes } from "./routes/notes";

const app = new Hono<AppEnv>();
app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/api/notes", notesRoutes);
app.notFound((c) => c.json({ error: { code: "not_found" } }, 404));
app.onError((_error, c) => c.json({ error: { code: "server_error" } }, 500));
export default app;
