"""One checkout-local SQLite execution journal; logs remain ordinary private files."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import sqlite3
import stat
import time
import uuid

FINAL = {'complete', 'failed', 'interrupted', 'stopped', 'blocked', 'needs_cloud', 'no_work'}


class Journal:
    def __init__(self, state):
        self.state = Path(state)
        self.state.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.path = self.state / 'journal.sqlite3'
        if self.path.is_symlink():
            raise ValueError('Execution journal must not be a symbolic link.')
        # Create privately before SQLite can create a file under the caller's umask.
        descriptor = os.open(self.path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        os.close(descriptor)
        self.path.chmod(0o600)
        with self.connect() as db:
            if db.execute('PRAGMA user_version').fetchone()[0] not in (0, 1, 2, 3):
                raise ValueError('Unsupported execution journal version.')
            db.executescript('''
                CREATE TABLE IF NOT EXISTS runs (
                    id TEXT PRIMARY KEY, unit TEXT NOT NULL DEFAULT '',
                    created_at REAL NOT NULL, started_at REAL, finished_at REAL,
                    model TEXT NOT NULL, reasoning TEXT NOT NULL, task_limit INTEGER NOT NULL CHECK(task_limit BETWEEN 1 AND 100),
                    task TEXT NOT NULL, explicit_task TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL CHECK(length(CAST(notes AS BLOB)) <= 16384),
                    status TEXT NOT NULL DEFAULT 'starting', message TEXT NOT NULL DEFAULT '',
                    completed INTEGER NOT NULL DEFAULT 0, stop_requested INTEGER NOT NULL DEFAULT 0,
                    pid INTEGER, process_identity TEXT, legacy INTEGER NOT NULL DEFAULT 0
                );
                CREATE UNIQUE INDEX IF NOT EXISTS one_open_run ON runs((1)) WHERE status IN ('starting','running') AND legacy=0;
                CREATE TABLE IF NOT EXISTS attempts (
                    id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id),
                    ordinal INTEGER NOT NULL, task TEXT NOT NULL, instructions TEXT NOT NULL,
                    started_at REAL NOT NULL, finished_at REAL,
                    status TEXT NOT NULL DEFAULT 'running', message TEXT NOT NULL DEFAULT '', commit_sha TEXT NOT NULL DEFAULT '',
                    UNIQUE(run_id, ordinal)
                );
                CREATE UNIQUE INDEX IF NOT EXISTS one_running_attempt_per_run ON attempts(run_id) WHERE status='running';
                CREATE TABLE IF NOT EXISTS imports (path TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS form_drafts (
                    id TEXT PRIMARY KEY, created_at REAL NOT NULL, path TEXT NOT NULL,
                    payload TEXT NOT NULL CHECK(length(CAST(payload AS BLOB)) <= 131072)
                );
            ''')
            # Upgrade existing VM journals in place; preserve every attempt and note.
            db.execute('BEGIN IMMEDIATE')
            columns = {row['name'] for row in db.execute('PRAGMA table_info(runs)')}
            if 'kind' not in columns:
                db.execute("ALTER TABLE runs ADD COLUMN kind TEXT NOT NULL DEFAULT 'task'")
                db.execute("ALTER TABLE runs ADD COLUMN parent_run_id TEXT NOT NULL DEFAULT ''")
            if 'recovery_reason' not in columns:
                db.execute("ALTER TABLE runs ADD COLUMN recovery_reason TEXT NOT NULL DEFAULT ''")
            db.execute('PRAGMA user_version=3')

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        try:
            with db:
                yield db
        finally:
            db.close()

    @staticmethod
    def row(value):
        if value is None:
            return {}
        result = dict(value)
        if 'task_limit' in result:
            result['limit'] = result.pop('task_limit')
        return result

    def run(self, ident):
        with self.connect() as db:
            return self.row(db.execute('SELECT * FROM runs WHERE id=?', (ident,)).fetchone())

    def latest(self):
        with self.connect() as db:
            return self.row(db.execute('SELECT * FROM runs WHERE legacy=0 ORDER BY created_at DESC, id DESC LIMIT 1').fetchone())

    def runs(self, limit=30):
        with self.connect() as db:
            return [self.row(row) for row in db.execute('SELECT * FROM runs WHERE legacy=0 ORDER BY created_at DESC LIMIT ?', (limit,))]

    def create_run(self, model, reasoning, limit, task, notes, explicit_task='', unit=False, kind='task', parent_run_id='', recovery_reason=''):
        if kind not in {'task', 'instruction'} or (kind == 'instruction' and (limit != 1 or not (notes.strip() or recovery_reason))):
            raise ValueError('An instruction run needs instructions and exactly one invocation.')
        ident = uuid.uuid4().hex
        record = dict(id=ident, unit='vibeeasy-runner-' + ident + '.service' if unit else '',
                      created_at=time.time(), model=model, reasoning=reasoning, task_limit=limit,
                      task=task, explicit_task=explicit_task, notes=notes, kind=kind, parent_run_id=parent_run_id,
                      recovery_reason=recovery_reason)
        with self.connect() as db:
            columns = ','.join(record)
            db.execute(f'INSERT INTO runs ({columns}) VALUES ({",".join("?" for _ in record)})', tuple(record.values()))
        return self.run(ident)

    def save_form(self, path, form, error):
        values = {key: form[key] for key in ('model', 'reasoning', 'limit', 'task', 'notes', 'resume', 'mode') if key in form}
        payload = json.dumps({'form': values, 'error': str(error)[:2000]}, ensure_ascii=False)
        if len(payload.encode('utf-8')) > 131072:
            raise ValueError('Saved form exceeds 128 KiB.')
        ident = uuid.uuid4().hex
        with self.connect() as db:
            db.execute('INSERT INTO form_drafts VALUES(?,?,?,?)', (ident, time.time(), path, payload))
            db.execute('DELETE FROM form_drafts WHERE id NOT IN (SELECT id FROM form_drafts ORDER BY created_at DESC, id DESC LIMIT 30)')
        return ident

    def form(self, path, ident):
        with self.connect() as db:
            row = db.execute('SELECT payload FROM form_drafts WHERE id=? AND path=?', (ident, path)).fetchone()
        if not row:
            raise ValueError('Saved form expired. Open the current run or overview.')
        return json.loads(row['payload'])

    def update_run(self, ident, **values):
        allowed = {'task', 'notes', 'status', 'message', 'completed', 'stop_requested', 'started_at', 'finished_at', 'pid', 'process_identity'}
        if not values or not set(values) <= allowed:
            raise ValueError('Invalid run transition fields.')
        with self.connect() as db:
            changed = db.execute('UPDATE runs SET ' + ','.join(key + '=?' for key in values) + ' WHERE id=?', (*values.values(), ident))
            if changed.rowcount != 1:
                raise ValueError('Unknown run.')

    def attempts(self, limit=100, run_id=None):
        sql = '''SELECT a.*, r.model, r.reasoning, r.unit, r.legacy, r.pid, r.process_identity, r.kind
                 FROM attempts a JOIN runs r ON r.id=a.run_id'''
        values = []
        if run_id:
            sql += ' WHERE a.run_id=?'
            values.append(run_id)
        sql += ' ORDER BY a.started_at DESC, a.ordinal DESC LIMIT ?'
        with self.connect() as db:
            return [dict(row) for row in db.execute(sql, (*values, limit))]

    def attempt(self, ident):
        with self.connect() as db:
            row = db.execute('''SELECT a.*, r.model, r.reasoning, r.unit, r.legacy, r.pid, r.process_identity, r.kind
                                FROM attempts a JOIN runs r ON r.id=a.run_id WHERE a.id=?''', (ident,)).fetchone()
            return dict(row) if row else {}

    def begin_attempt(self, run_id, ident, ordinal, task):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            run = db.execute('SELECT * FROM runs WHERE id=?', (run_id,)).fetchone()
            if run is None:
                raise ValueError('Unknown run.')
            if run['stop_requested']:
                return None
            if run['kind'] == 'instruction' and not (run['notes'].strip() or run['recovery_reason']):
                raise ValueError('Instruction run has no instructions; add direction before launching it again.')
            # Assignment and immutable instruction snapshot commit together, before launch.
            db.execute('UPDATE runs SET task=? WHERE id=?', (task, run_id))
            db.execute('INSERT INTO attempts(id, run_id, ordinal, task, instructions, started_at) VALUES(?,?,?,?,?,?)',
                       (ident, run_id, ordinal, task, run['notes'], time.time()))
        return self.attempt(ident)

    def finish_attempt(self, ident, status, message='', commit_sha=''):
        with self.connect() as db:
            db.execute('UPDATE attempts SET status=?,message=?,commit_sha=?,finished_at=? WHERE id=?',
                       (status, message, commit_sha, time.time(), ident))

    def settle_dead(self, ident, outcome):
        """CAS after OS inspection: retain any terminal evidence committed since the read."""
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            changed = db.execute("UPDATE runs SET status=?,finished_at=? WHERE id=? AND status IN ('starting','running')", (outcome, time.time(), ident))
            if changed.rowcount:
                db.execute("UPDATE attempts SET status=?,finished_at=?,message=? WHERE run_id=? AND status='running'",
                           (outcome, time.time(), 'Runner stopped without a verified terminal receipt.', ident))

    def pending(self):
        # An instruction run does not complete or silently release a task assignment.
        with self.connect() as db:
            run = self.row(db.execute("SELECT * FROM runs WHERE legacy=0 AND kind='task' ORDER BY created_at DESC, id DESC LIMIT 1").fetchone())
        if not run or run['legacy']:
            return {}
        attempts = self.attempts(1, run['id'])
        if attempts and attempts[0]['status'] == 'complete':
            return {}
        if run['task'] and run['status'] not in {'complete', 'no_work'}:
            return {'task': run['task'], 'notes': run['notes'], 'run_id': run['id']}
        return {}

    def import_legacy(self):
        """Bounded, read-only import of old logs; they cannot authorize continuation."""
        import heapq
        def directories():
            yield from self.state.glob('task-*')
            yield from self.state.glob('batches/*/task-*')
        paths = heapq.nlargest(100, (p for p in directories() if p.is_dir() and not p.is_symlink() and not p.parent.is_symlink()), key=lambda p: p.stat().st_mtime)
        def record(path):
            if path.is_symlink() or not path.is_file():
                return {}
            try:
                with path.open('rb') as source:
                    data = source.read(65537)
                value = json.loads(data) if len(data) <= 65536 else {}
                return value if isinstance(value, dict) else {}
            except (OSError, ValueError):
                return {}
        with self.connect() as db:
            for folder in paths:
                ident = '~'.join(folder.relative_to(self.state).parts)
                if db.execute('SELECT 1 FROM imports WHERE path=?', (ident,)).fetchone() or db.execute('SELECT 1 FROM attempts WHERE id=?', (ident,)).fetchone():
                    continue
                meta = record(folder / 'display.json')
                run_id = 'legacy-' + ident
                db.execute('INSERT INTO runs(id,created_at,model,reasoning,task_limit,task,notes,status,legacy) VALUES(?,?,?,?,1,?,?,?,1)',
                           (run_id, folder.stat().st_mtime, str(meta.get('model', 'not recorded')), str(meta.get('reasoning_effort', 'not recorded')), str(meta.get('task', 'Task not recorded')), '', 'unverified'))
                db.execute('INSERT INTO attempts(id,run_id,ordinal,task,instructions,started_at,status) VALUES(?,?,1,?,?,?,?)',
                           (ident, run_id, str(meta.get('task', 'Task not recorded')), '', folder.stat().st_mtime, 'unverified'))
                db.execute('INSERT INTO imports(path) VALUES(?)', (ident,))


def process_identity(pid=None):
    """Boot and Linux process start identity, independent of PID reuse."""
    pid = pid or os.getpid()
    try:
        boot = Path('/proc/sys/kernel/random/boot_id').read_text().strip()
        fields = Path(f'/proc/{pid}/stat').read_text().rpartition(')')[2].split()
        return boot + ':' + fields[19] if fields[0] != 'Z' else ''
    except (FileNotFoundError, IndexError, ProcessLookupError):
        return ''

