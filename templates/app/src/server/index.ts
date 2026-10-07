import { Hono } from "hono";
import type { AppEnv } from "./env";
import { appErrorHandler } from "./errors";
import { authRoutes } from "./routes/auth";
import { internalAccountsRoutes } from "./routes/internal-accounts";
import { notesRoutes } from "./routes/notes";

const app = new Hono<AppEnv>();
app.onError(appErrorHandler);
app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/api/auth", authRoutes);
app.route("/api/notes", notesRoutes);
app.route("/api/internal/accounts", internalAccountsRoutes);
app.notFound((c) => c.json({ error: { code: "not_found" } }, 404));

export default app;
