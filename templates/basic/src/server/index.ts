import { Hono } from "hono";
import { conversionQuerySchema, convertTemperature } from "../shared/contracts";
import type { Bindings } from "./env";

const app = new Hono<{ Bindings: Bindings }>();
app.get("/health", (c) => c.json({ status: "ok" }));
// A stateless server seam. The browser example computes locally.
app.get("/api/convert", (c) => {
  const parsed = conversionQuerySchema.safeParse(c.req.query());
  if (!parsed.success) return c.json({ error: "invalid_input" }, 400);
  return c.json(convertTemperature(parsed.data));
});
app.notFound((c) => c.json({ error: "not_found" }, 404));
app.onError((_, c) => c.json({ error: "internal_error" }, 500));
export default app;
