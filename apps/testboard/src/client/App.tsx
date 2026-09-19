import React, { useState, useEffect } from 'react';

interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  completed?: boolean;
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotes = async () => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/notes`);
      if (res.ok) {
        const data = await res.json() as Note[];
        setNotes(data);
      }
    } catch (err: any) {
      console.error('Failed to load notes', err);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content }),
      });
      if (!res.ok) {
        const data = await res.json() as { error?: string };
        throw new Error(data.error || 'Failed to create note');
      }
      setTitle('');
      setContent('');
      await fetchNotes();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/notes/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }
    } catch (err: any) {
      console.error('Failed to delete note', err);
    }
  };

  return (
    <div className="container">
      <header>
        <h1>TestBoard</h1>
        <p>VibeEasy Reference Application — Cloudflare Workers, D1 & Drizzle</p>
      </header>

      <div className="card">
        <form onSubmit={handleCreate}>
          {error && <div style={{ color: 'var(--danger)', marginBottom: '1rem', fontSize: '0.875rem' }}>{error}</div>}
          <div className="form-group">
            <label htmlFor="title">Note Title</label>
            <input
              id="title"
              type="text"
              placeholder="e.g. Plan Q4 Release"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="content">Content</label>
            <textarea
              id="content"
              rows={3}
              placeholder="Add details, checklists, or thoughts..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Adding...' : 'Add Note'}
          </button>
        </form>
      </div>

      <section>
        <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem', fontWeight: 600 }}>Notes ({notes.length})</h2>
        {notes.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>No notes yet. Create one above!</p>
        ) : (
          <div className="notes-list">
            {notes.map((note) => (
              <div key={note.id} className={`note-item ${note.completed ? 'completed' : ''}`}>
                <div className="note-content">
                  <h3 className="note-title">{note.title}</h3>
                  {note.content && <p className="note-body">{note.content}</p>}
                  <div className="note-meta">Created {new Date(note.createdAt).toLocaleString()}</div>
                </div>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => handleDelete(note.id)}
                  title="Delete Note"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
