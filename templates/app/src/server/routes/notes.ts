import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  CreateNoteInputSchema,
  CreateNoteResponseSchema,
  NOTES_LIST_LIMIT,
  NotesResponseSchema,
} from "../../shared/contracts/notes";
import { requireUser } from "../auth";
import { notes } from "../db/schema";
import type { AppEnv } from "../env";
import { appErrorHandler } from "../errors";

export const notesRoutes = new Hono<AppEnv>();
notesRoutes.onError(appErrorHandler);
notesRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const user = await requireUser(c.req.raw, c.env);
  if (!user) return c.json({ error: { code: "unauthenticated" } }, 401);
  c.set("userId", user.id);
  return next();
});
notesRoutes.get("/", async (c) => {
  const rows = await drizzle(c.env.DB)
    .select({ id: notes.id, text: notes.text })
    .from(notes)
    .where(eq(notes.userId, c.get("userId")))
    .orderBy(desc(notes.id))
    .limit(NOTES_LIST_LIMIT);
  c.header("Cache-Control", "no-store");
  return c.json(NotesResponseSchema.parse({ notes: rows }));
});
notesRoutes.post(
  "/",
  bodyLimit({
    maxSize: 4096,
    onError: (c) => c.json({ error: { code: "invalid_input" } }, 413),
  }),
  async (c) => {
    if (
      c.req.header("Content-Type")?.split(";")[0].trim() !== "application/json"
    ) {
      return c.json({ error: { code: "invalid_input" } }, 415);
    }
    let input: unknown;
    try {
      input = await c.req.json();
    } catch {
      return c.json({ error: { code: "invalid_input" } }, 400);
    }
    const parsed = CreateNoteInputSchema.safeParse(input);
    if (!parsed.success)
      return c.json({ error: { code: "invalid_input" } }, 400);
    const [note] = await drizzle(c.env.DB)
      .insert(notes)
      .values({ ...parsed.data, userId: c.get("userId") })
      .returning({ id: notes.id, text: notes.text });
    return c.json(CreateNoteResponseSchema.parse({ note }), 201);
  },
);
