import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { drizzle } from 'drizzle-orm/d1';
import { eq, desc } from 'drizzle-orm';
import { notes } from './db/schema';

type Bindings = {
  DB: D1Database;
};

const app = new Hono<{ Bindings: Bindings }>();

app.use('*', cors());

// Health check endpoint
app.get('/health', (c) => {
  return c.json({ status: 'healthy', app: 'testboard', timestamp: new Date().toISOString() });
});

// List all notes
app.get('/api/notes', async (c) => {
  const db = drizzle(c.env.DB);
  try {
    const allNotes = await db.select().from(notes).orderBy(desc(notes.createdAt)).all();
    return c.json(allNotes);
  } catch (err: any) {
    return c.json({ error: 'Failed to fetch notes', details: err.message }, 500);
  }
});

// Create a new note
app.post('/api/notes', async (c) => {
  const body: { title?: string; content?: string } = await c.req.json<{ title?: string; content?: string }>().catch(() => ({}));
  if (!body.title || typeof body.title !== 'string' || body.title.trim() === '') {
    return c.json({ error: 'Title is required' }, 400);
  }

  const db = drizzle(c.env.DB);
  const newNote = {
    id: 'note_' + crypto.randomUUID().replace(/-/g, ''),
    title: body.title.trim(),
    content: body.content?.trim() || '',
    createdAt: new Date().toISOString(),
    completed: false,
  };

  try {
    await db.insert(notes).values(newNote).run();
    return c.json(newNote, 201);
  } catch (err: any) {
    return c.json({ error: 'Failed to create note', details: err.message }, 500);
  }
});

// Delete a note
app.delete('/api/notes/:id', async (c) => {
  const id = c.req.param('id');
  const db = drizzle(c.env.DB);

  try {
    await db.delete(notes).where(eq(notes.id, id)).run();
    return c.json({ deleted: true, id });
  } catch (err: any) {
    return c.json({ error: 'Failed to delete note', details: err.message }, 500);
  }
});

export default {
  fetch: app.fetch,
};
