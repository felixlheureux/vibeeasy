"""One checkout-local SQLite execution journal; logs remain ordinary private files."""
from contextlib import contextmanager
import json
import os
import re
from pathlib import Path
import sqlite3
import stat
import time
import uuid

FINAL = {'complete', 'failed', 'interrupted', 'stopped', 'blocked', 'needs_cloud', 'no_work'}
# Keep nonzero values truthy for workers already running with the v4 journal.
STOP_AFTER_TASK = 1
STOP_NOW = 2


class ValidationPlanConflict(ValueError):
    """The task changed a bound validation requirement, rather than repairing it."""


class ValidationChildActive(RuntimeError):
    """A validation generation still owns a child process."""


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
            if db.execute('PRAGMA user_version').fetchone()[0] not in (0, 1, 2, 3, 4):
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
            if 'resume_attempt_id' not in columns:
                db.execute("ALTER TABLE runs ADD COLUMN resume_attempt_id TEXT NOT NULL DEFAULT ''")
            attempt_columns = {row['name'] for row in db.execute('PRAGMA table_info(attempts)')}
            for name in ('thread_id', 'turn_id'):
                if name not in attempt_columns:
                    db.execute(f"ALTER TABLE attempts ADD COLUMN {name} TEXT NOT NULL DEFAULT ''")
            if 'phase' not in attempt_columns:
                db.execute("ALTER TABLE attempts ADD COLUMN phase TEXT NOT NULL DEFAULT 'implementing'")
            if 'coding_turns' not in attempt_columns:
                db.execute("ALTER TABLE attempts ADD COLUMN coding_turns INTEGER NOT NULL DEFAULT 0")
                db.execute("ALTER TABLE attempts ADD COLUMN repair_cycles INTEGER NOT NULL DEFAULT 0")
            db.execute('''CREATE TABLE IF NOT EXISTS validation_checks (
                attempt_id TEXT NOT NULL REFERENCES attempts(id), generation INTEGER NOT NULL, check_id TEXT NOT NULL,
                ordinal INTEGER NOT NULL, argv TEXT NOT NULL, input_digest TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending', started_at REAL, finished_at REAL,
                pid INTEGER, process_identity TEXT, exit_code INTEGER, signal INTEGER,
                cases INTEGER, log_path TEXT NOT NULL DEFAULT '', report_path TEXT NOT NULL DEFAULT '',
                PRIMARY KEY(attempt_id, generation, check_id), UNIQUE(attempt_id, generation, ordinal)
            )''')
            db.execute("""CREATE TABLE IF NOT EXISTS live_messages (
                id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts(id),
                thread_id TEXT NOT NULL, turn_id TEXT NOT NULL,
                text TEXT NOT NULL CHECK(length(CAST(text AS BLOB)) BETWEEN 1 AND 16384),
                created_at REAL NOT NULL, updated_at REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'queued', detail TEXT NOT NULL DEFAULT ''
            )""")
            db.execute('CREATE INDEX IF NOT EXISTS messages_by_attempt ON live_messages(attempt_id, created_at)')
            db.execute('CREATE INDEX IF NOT EXISTS messages_by_delivery ON live_messages(attempt_id, status, created_at, id)')
            db.execute('PRAGMA user_version=4')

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

    def runs(self, limit=30, include_legacy=False):
        with self.connect() as db:
            return [self.row(row) for row in db.execute('SELECT * FROM runs' + ('' if include_legacy else ' WHERE legacy=0') + ' ORDER BY created_at DESC LIMIT ?', (limit,))]

    def create_run(self, model, reasoning, limit, task, notes, explicit_task='', unit=False, kind='task', parent_run_id='', recovery_reason='', resume_attempt_id='', completed=0):
        if kind not in {'task', 'instruction'} or (kind == 'instruction' and (limit != 1 or not (notes.strip() or recovery_reason or resume_attempt_id))):
            raise ValueError('An instruction run needs instructions and exactly one invocation.')
        if not 0 <= completed <= limit or (kind == 'instruction' and completed):
            raise ValueError('Invalid carried task progress.')
        ident = uuid.uuid4().hex
        record = dict(id=ident, unit='vibeeasy-runner-' + ident + '.service' if unit else '',
                      created_at=time.time(), model=model, reasoning=reasoning, task_limit=limit,
                      task=task, explicit_task=explicit_task, notes=notes, kind=kind, parent_run_id=parent_run_id,
                      recovery_reason=recovery_reason, resume_attempt_id=resume_attempt_id, completed=completed)
        with self.connect() as db:
            columns = ','.join(record)
            db.execute(f'INSERT INTO runs ({columns}) VALUES ({",".join("?" for _ in record)})', tuple(record.values()))
        return self.run(ident)

    def save_form(self, path, form, error):
        values = {key: form[key] for key in ('model', 'reasoning', 'limit', 'task', 'notes', 'resume', 'mode', 'message', 'message_id', 'attempt_id', 'turn_id', 'resume_attempt_id') if key in form}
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

    def request_stop(self, ident, interrupt=False):
        requested = STOP_NOW if interrupt else STOP_AFTER_TASK
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            run = db.execute('SELECT status,stop_requested FROM runs WHERE id=?', (ident,)).fetchone()
            if not run or run['status'] not in {'starting', 'running'}:
                raise ValueError('This run has already stopped. Continue it with new instructions.')
            db.execute('UPDATE runs SET stop_requested=max(stop_requested,?) WHERE id=?', (requested, ident))
            return run['stop_requested'] < requested

    def cancel_stop(self, ident):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            changed = db.execute("""UPDATE runs SET stop_requested=0 WHERE id=?
                AND status IN ('starting','running') AND stop_requested IN (0,?)""", (ident, STOP_AFTER_TASK))
            if changed.rowcount != 1:
                raise ValueError('This stop can no longer be canceled. Refresh to inspect the run.')

    def stop_if_requested(self, ident):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            changed = db.execute("""UPDATE runs SET status='stopped',finished_at=? WHERE id=?
                AND status IN ('starting','running') AND stop_requested!=0""", (time.time(), ident))
            return changed.rowcount == 1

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
                db.execute("UPDATE runs SET status='stopped',finished_at=? WHERE id=? AND status IN ('starting','running')", (time.time(), run_id))
                return None
            if run['status'] not in {'starting', 'running'}:
                raise ValueError('This run has already stopped.')
            if run['kind'] == 'instruction' and not (run['notes'].strip() or run['recovery_reason'] or run['resume_attempt_id']):
                raise ValueError('Instruction run has no instructions; add direction before launching it again.')
            # Assignment and immutable instruction snapshot commit together, before launch.
            if task or run['kind'] == 'instruction':
                db.execute('UPDATE runs SET task=? WHERE id=?', (task, run_id))
            db.execute('INSERT INTO attempts(id, run_id, ordinal, task, instructions, started_at) VALUES(?,?,?,?,?,?)',
                       (ident, run_id, ordinal, task, run['notes'], time.time()))
        return self.attempt(ident)

    def session_thread(self, ident):
        """Import only an owned, non-legacy exec receipt, never arbitrary Codex sessions."""
        record = self.attempt(ident)
        if not record or record['legacy']:
            raise ValueError('This attempt has no resumable owned session.')
        if record['thread_id']:
            return record['thread_id']
        parts = ident.split('~')
        if len(parts) != 3 or parts[0] != 'batches' or not re.fullmatch(r'[a-f0-9]{32}', parts[1]) or not re.fullmatch(r'task-[A-Za-z0-9_-]+', parts[2]):
            return ''
        path = self.state.joinpath(*parts, 'events.jsonl')
        if path.is_symlink() or any(self.state.joinpath(*parts[:number]).is_symlink() for number in range(1, len(parts) + 1)):
            raise ValueError('Session receipts must not be symbolic links.')
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        except FileNotFoundError:
            return ''
        with os.fdopen(fd, 'rb') as source:
            if not stat.S_ISREG(os.fstat(source.fileno()).st_mode):
                raise ValueError('Session receipt must be a regular file.')
            data = source.read(65536)
        for line in data.splitlines():
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if isinstance(event, dict) and event.get('type') == 'thread.started':
                thread = event.get('thread_id', '')
                if isinstance(thread, str) and re.fullmatch(r'[A-Za-z0-9_-]{1,100}', thread):
                    with self.connect() as db:
                        db.execute("UPDATE attempts SET thread_id=? WHERE id=? AND thread_id=''", (thread, ident))
                    return thread
        return ''

    def bind_session(self, ident, thread_id, turn_id=''):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            changed = db.execute("UPDATE attempts SET thread_id=?,turn_id=? WHERE id=? AND status='running'", (thread_id, turn_id, ident))
            if changed.rowcount != 1:
                raise ValueError('Attempt is no longer running.')
            if turn_id:
                db.execute("UPDATE live_messages SET thread_id=?,turn_id=?,detail='Queued for this turn',updated_at=? WHERE attempt_id=? AND status='queued' AND turn_id=''",
                           (thread_id, turn_id, time.time(), ident))

    def end_turn(self, ident):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            db.execute("UPDATE attempts SET turn_id='' WHERE id=? AND status='running'", (ident,))
            db.execute("UPDATE live_messages SET turn_id='',detail='Queued for next turn',updated_at=? WHERE attempt_id=? AND status='queued'",
                       (time.time(), ident))

    def set_phase(self, ident, phase):
        if phase not in {'implementing', 'validating', 'repairing', 'closing', 'delivery'}:
            raise ValueError('Invalid attempt phase.')
        with self.connect() as db:
            changed = db.execute("UPDATE attempts SET phase=? WHERE id=? AND status='running'", (phase, ident))
            if changed.rowcount != 1:
                raise ValueError('Attempt is no longer running.')

    def count_turn(self, ident, repair=False):
        with self.connect() as db:
            changed = db.execute("UPDATE attempts SET coding_turns=coding_turns+1,repair_cycles=repair_cycles+? WHERE id=? AND status='running'",
                                 (int(repair), ident))
            if changed.rowcount != 1:
                raise ValueError('Attempt is no longer running.')

    def validation(self, ident):
        with self.connect() as db:
            return [dict(row) for row in db.execute('SELECT * FROM validation_checks WHERE attempt_id=? ORDER BY generation,ordinal', (ident,))]

    def accepted_attempt(self, task, digest, required_ids, delivery_only=False):
        """Find prior actual passes for an identical same-task candidate."""
        with self.connect() as db:
            phases = "phase='delivery'" if delivery_only else "phase IN ('validating','closing','delivery')"
            attempts = db.execute(f'SELECT id FROM attempts WHERE task=? AND {phases} ORDER BY started_at DESC LIMIT 20', (task,)).fetchall()
            for attempt in attempts:
                rows = [dict(row) for row in db.execute('''SELECT * FROM validation_checks WHERE attempt_id=? AND
                    generation=(SELECT max(generation) FROM validation_checks WHERE attempt_id=?) ORDER BY ordinal''',
                    (attempt['id'], attempt['id']))]
                if rows and [row['check_id'] for row in rows] == required_ids and all(row['status'] == 'passed' and row['input_digest'] == digest for row in rows):
                    return attempt['id']
        return ''

    def bind_validation(self, ident, checks, digest):
        """One plan per attempt; repeated requests attach to existing receipts."""
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            task_row = db.execute('SELECT task FROM attempts WHERE id=?', (ident,)).fetchone()
            if not task_row:
                raise ValueError('Unknown task attempt.')
            failed_ids = {row['check_id'] for row in db.execute('''SELECT DISTINCT v.check_id FROM validation_checks v
                JOIN attempts a ON a.id=v.attempt_id WHERE a.task=? AND v.status='failed' ''', (task_row['task'],))}
            if not failed_ids <= {item['id'] for item in checks}:
                raise ValidationPlanConflict('Previously failed required checks remain required after repair or continuation.')
            existing = [dict(row) for row in db.execute('SELECT * FROM validation_checks WHERE attempt_id=? AND generation=(SELECT max(generation) FROM validation_checks WHERE attempt_id=?) ORDER BY ordinal', (ident, ident))]
            plan = [(item['id'], json.dumps(item['argv']), digest) for item in checks]
            if existing:
                if [row['check_id'] for row in existing] != [item[0] for item in plan]:
                    raise ValidationPlanConflict('Bound required validation checks cannot be removed or reordered during repair.')
                for row, item in zip(existing, plan):
                    if row['argv'] != item[1] and not (row['argv'] == '[]' and row['status'] == 'pending' and item[1] != '[]'):
                        raise ValidationPlanConflict('A bound validation command cannot change during repair.')
                if [(row['check_id'], row['argv'], row['input_digest']) for row in existing] == plan:
                    return existing
                if db.execute("SELECT 1 FROM validation_checks WHERE attempt_id=? AND status='running' LIMIT 1", (ident,)).fetchone():
                    raise ValidationChildActive('Live validation must settle before a new candidate.')
            generation = existing[0]['generation'] + 1 if existing else 1
            for ordinal, (check_id, argv, identity) in enumerate(plan):
                db.execute('INSERT INTO validation_checks(attempt_id,generation,check_id,ordinal,argv,input_digest) VALUES(?,?,?,?,?,?)',
                           (ident, generation, check_id, ordinal, argv, identity))
        return [row for row in self.validation(ident) if row['generation'] == generation]

    def update_check(self, ident, check_id, **values):
        allowed = {'status', 'started_at', 'finished_at', 'pid', 'process_identity', 'exit_code', 'signal', 'cases', 'log_path', 'report_path'}
        if not values or not set(values) <= allowed:
            raise ValueError('Invalid validation fields.')
        with self.connect() as db:
            changed = db.execute('UPDATE validation_checks SET ' + ','.join(key + '=?' for key in values) +
                                 ' WHERE attempt_id=? AND check_id=? AND generation=(SELECT max(generation) FROM validation_checks WHERE attempt_id=?)',
                                 (*values.values(), ident, check_id, ident))
            if changed.rowcount != 1:
                raise ValueError('Unknown validation check.')

    def enqueue_message(self, ident, attempt_id, turn_id, message_id, text):
        if not re.fullmatch(r'[a-f0-9]{32}', message_id) or not text.strip() or len(text.encode('utf-8')) > 16384:
            raise ValueError('Supply a message of 1–16 KiB and a valid submission ID.')
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            prior = db.execute('SELECT * FROM live_messages WHERE id=?', (message_id,)).fetchone()
            if prior:
                if (prior['attempt_id'], prior['turn_id'], prior['text']) != (attempt_id, turn_id, text):
                    raise ValueError('Submission ID already belongs to another message.')
                return dict(prior)
            attempt = db.execute("""SELECT a.* FROM attempts a JOIN runs r ON r.id=a.run_id
                WHERE a.id=? AND r.id=? AND a.status='running' AND r.status='running' AND r.stop_requested IN (0,?)""", (attempt_id, ident, STOP_AFTER_TASK)).fetchone()
            if not attempt or not attempt['thread_id'] or attempt['turn_id'] != turn_id:
                raise ValueError('That turn is no longer accepting messages. Refresh the run.')
            count = db.execute("SELECT count(*) FROM live_messages WHERE attempt_id=? AND status IN ('queued','sending')", (attempt_id,)).fetchone()[0]
            if count >= 20:
                raise ValueError('Twenty messages are pending. Wait for delivery before sending more.')
            now = time.time()
            db.execute('INSERT INTO live_messages(id,attempt_id,thread_id,turn_id,text,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
                       (message_id, attempt_id, attempt['thread_id'], turn_id, text, now, now))
            return dict(db.execute('SELECT * FROM live_messages WHERE id=?', (message_id,)).fetchone())

    def claim_message(self, attempt_id):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute("SELECT * FROM live_messages WHERE attempt_id=? AND status='queued' ORDER BY created_at,id LIMIT 1", (attempt_id,)).fetchone()
            if not row:
                return {}
            db.execute("UPDATE live_messages SET status='sending',updated_at=? WHERE id=?", (time.time(), row['id']))
            return dict(row)

    def settle_message(self, ident, status, detail=''):
        if status not in {'accepted', 'rejected', 'unknown'}:
            raise ValueError('Invalid message outcome.')
        with self.connect() as db:
            db.execute("UPDATE live_messages SET status=?,detail=?,updated_at=? WHERE id=? AND status='sending'",
                       (status, detail[:1000], time.time(), ident))

    @staticmethod
    def close_messages(db, attempt_id):
        db.execute("UPDATE live_messages SET status=CASE status WHEN 'sending' THEN 'unknown' ELSE 'rejected' END,detail='Turn ended before confirmed delivery; no automatic replay.',updated_at=? WHERE attempt_id=? AND status IN ('queued','sending')", (time.time(), attempt_id))

    def messages(self, run_id):
        with self.connect() as db:
            return [dict(row) for row in db.execute("""SELECT m.* FROM live_messages m JOIN attempts a ON a.id=m.attempt_id
                WHERE a.run_id=? ORDER BY m.created_at DESC,m.id DESC LIMIT 40""", (run_id,))]

    def finish_attempt(self, ident, status, message='', commit_sha=''):
        with self.connect() as db:
            self.close_messages(db, ident)
            db.execute('UPDATE attempts SET status=?,message=?,commit_sha=?,finished_at=? WHERE id=?',
                       (status, message, commit_sha, time.time(), ident))

    def settle_dead(self, ident, outcome):
        """CAS after OS inspection: retain any terminal evidence committed since the read."""
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            changed = db.execute("UPDATE runs SET status=?,finished_at=? WHERE id=? AND status IN ('starting','running')", (outcome, time.time(), ident))
            if changed.rowcount:
                for attempt in db.execute("SELECT id FROM attempts WHERE run_id=? AND status='running'", (ident,)).fetchall():
                    self.close_messages(db, attempt['id'])
                db.execute("UPDATE attempts SET status=?,finished_at=?,message=? WHERE run_id=? AND status='running'",
                           (outcome, time.time(), 'Runner stopped without a verified terminal receipt.', ident))

    def pending(self):
        # An instruction run does not complete or silently release a task assignment.
        with self.connect() as db:
            run = self.row(db.execute("SELECT * FROM runs WHERE legacy=0 AND kind='task' ORDER BY created_at DESC, id DESC LIMIT 1").fetchone())
        if not run or run['legacy']:
            return {}
        attempts = self.attempts(1, run['id'])
        if attempts and attempts[0]['task'] and attempts[0]['status'] == 'complete':
            return {}
        recovery_only = run['resume_attempt_id'] and (not attempts or not attempts[0]['task'])
        if run['task'] and (recovery_only or run['status'] not in {'complete', 'no_work'}):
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

