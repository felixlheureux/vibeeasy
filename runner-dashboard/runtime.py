"""Local run ownership, systemd adapter and bounded private log projections."""
from contextlib import contextmanager
from collections import OrderedDict
from dataclasses import dataclass
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import stat
import sqlite3
import subprocess
import time
import sys
import threading

import tasks
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from runner_journal import Journal, process_identity, STOP_AFTER_TASK, STOP_NOW
import runner_queue

ACTIVE = {"active", "activating", "deactivating", "reloading"}
FINAL = {"complete", "failed", "interrupted", "stopped", "blocked", "needs_cloud", "no_work"}
TAIL_BYTES = 128 * 1024
AGENT_HISTORY_BYTES = 2 * 1024 * 1024
TASK_SCAN_BYTES = 2 * 1024 * 1024
TASK_LINE_BYTES = 64 * 1024
TASK_CACHE_SIZE = 100
CONVERSATION_SEGMENTS = 20


def open_private(path):
    """Read ordinary files only; log symlinks and FIFOs never become previews."""
    try:
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError as error:
        if path.is_symlink():
            raise ValueError("Private records must not be symbolic links.") from error
        raise
    if not stat.S_ISREG(os.fstat(descriptor).st_mode):
        os.close(descriptor)
        raise ValueError("Private records must be regular files.")
    return os.fdopen(descriptor, "rb")


def read_json(path):
    try:
        with open_private(path) as source:
            data = source.read(65537)
        if len(data) > 65536:
            raise ValueError(f"Record exceeds 64 KiB: {path.name}")
        value = json.loads(data)
        if not isinstance(value, dict):
            raise ValueError(f"Expected an object record: {path.name}")
        return value
    except FileNotFoundError:
        return {}


def tail(path, limit=TAIL_BYTES):
    try:
        with open_private(path) as source:
            size = source.seek(0, 2)
            source.seek(max(0, size - limit))
            data = source.read(limit)
        return data.decode("utf-8", errors="replace"), size, size > limit
    except FileNotFoundError:
        return "", 0, False


@dataclass
class Config:
    repo: Path
    user: str
    origin: str
    csrf: str
    python: str
    state: Path | None = None
    port: int = 8080

    def __post_init__(self):
        self.repo = self.repo.resolve(strict=True)
        if self.state is None:
            key = hashlib.sha256(str(self.repo).encode()).hexdigest()[:12]
            self.state = Path.home() / ".local/state/vibeeasy-run" / key
        self.state = self.state.resolve()
        self.state.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.state.chmod(0o700)
        if (self.state / "batches").is_symlink():
            raise ValueError("Run directories must not be symbolic links.")
        (self.state / "batches").mkdir(exist_ok=True, mode=0o700)


class Systemd:
    def inspect(self, unit):
        result = subprocess.run(["systemctl", "--user", "show", unit,
                                 "--property=LoadState,ActiveState,SubState,Result,ExecMainStatus"],
                                capture_output=True, text=True, timeout=10)
        fields = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
        if result.returncode and fields.get("LoadState") != "not-found":
            raise RuntimeError("Cannot inspect user systemd. Check journalctl --user -u vibeeasy-dashboard.")
        return fields

    def launch(self, config, folder, request, lock_fd):
        command = ["systemd-run", "--user", "--quiet", "--expand-environment=no", "--unit=" + request["unit"],
                   "--property=Type=exec", "--property=Restart=no", "--property=KillMode=mixed",
                   "--property=TimeoutStopSec=60s", "--property=UMask=0077",
                   "--property=StandardOutput=append:" + str(folder / "runner.log"),
                   "--property=StandardError=append:" + str(folder / "runner.log"),
                   "--working-directory=" + str(config.repo),
                   "--setenv=PATH=" + os.environ["PATH"],
                   config.python, str(config.repo / "scripts/vibeeasy-run.py"),
                   "--repo", str(config.repo), "--max-tasks", str(request["limit"]),
                   "--model", request["model"], "--reasoning-effort", request["reasoning"],
                   "--run-id", request["id"]]

        # Keep the admission lock through launch acknowledgement even if the web process dies.
        result = subprocess.run(command, capture_output=True, text=True, timeout=20, pass_fds=(lock_fd,))
        if result.returncode:
            raise RuntimeError("User systemd could not launch the runner. Check the user journal.")

    def interrupt(self, unit):
        result = subprocess.run(["systemctl", "--user", "kill", "--kill-whom=main", "--signal=SIGINT", unit],
                                capture_output=True, timeout=10)
        if result.returncode and self.inspect(unit).get("ActiveState") in ACTIVE:
            raise RuntimeError("Could not interrupt the owned runner unit.")


class Controller:
    def __init__(self, config, systemd=None):
        self.config = config
        self.state = config.state
        self.systemd = systemd or Systemd()
        self.journal = Journal(self.state)
        self.journal.import_legacy()
        # Display-only projection. Assignment/admission remains in the journal.
        self._task_reports = OrderedDict()
        self._task_report_lock = threading.Lock()

    @contextmanager
    def admission(self):
        with (self.state / "control.lock").open("a") as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise ValueError("Another control request is finishing. Refresh in a moment.")
            yield handle.fileno()

    def runner_busy(self):
        with (self.state / "runner.lock").open("a") as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return False
            except BlockingIOError:
                return True

    def control_busy(self):
        with (self.state / 'control.lock').open('a') as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return False
            except BlockingIOError:
                return True

    def batch(self, ident):
        if not re.fullmatch(r"[a-f0-9]{32}", ident):
            raise ValueError("Invalid run ID.")
        folder = self.state / "batches" / ident
        if folder.is_symlink():
            raise ValueError("Run directories must not be symbolic links.")
        if not folder.is_dir():
            raise FileNotFoundError("Run not found.")
        return folder

    def run_folder(self, ident):
        record = self.journal.run(ident)
        if record.get('legacy'):
            rows = self.journal.attempts(1, ident)
            if not rows:
                raise FileNotFoundError('Run history is unavailable.')
            return self.attempt_path(rows[0]['id'])
        return self.batch(ident)

    def run_state(self, record):
        if not record:
            return {"live": False, "external": self.runner_busy(), "status": "idle"}
        if record['unit']:
            service = self.systemd.inspect(record['unit'])
            live = service.get('ActiveState') in ACTIVE
        else:
            service = {}
            live = bool(record.get('pid') and record.get('process_identity') and
                        process_identity(record['pid']) == record['process_identity'] and self.runner_busy())
        validation_child = {}
        if not live:
            recent = self.journal.attempts(1, record['id'])
            for check in self.journal.validation(recent[0]['id']) if recent else []:
                if check['status'] == 'running' and check['pid'] and check['process_identity'] and process_identity(check['pid']) == check['process_identity']:
                    validation_child = {'pid': check['pid'], 'process_identity': check['process_identity'], 'check_id': check['check_id']}
                    break
        outcome = record['status']
        if not live and outcome not in FINAL and outcome != 'unverified':
            outcome = 'failed' if service.get('Result') == 'exit-code' else 'interrupted'
        elif live and outcome == 'starting':
            outcome = 'running'
        if not live and not self.runner_busy() and not self.control_busy() and record['status'] in {'starting', 'running'}:
            self.journal.settle_dead(record['id'], outcome)
        return {**record, 'status': outcome, 'live': live, 'validation_child': validation_child,
                'external': not live and not validation_child and self.runner_busy(),
                'can_undo_stop': live and outcome in {'starting', 'running'} and record['stop_requested'] == STOP_AFTER_TASK,
                'interrupting': record['stop_requested'] == STOP_NOW}

    def current(self):
        return self.run_state(self.journal.latest())

    def batches(self, limit=30):
        return [self.run_state(record) for record in self.journal.runs(limit, include_legacy=True)]

    def next_task(self):
        try:
            name = runner_queue.select(self.config.repo, retry_blocked=True)
            return {'task': name, 'reason': 'Ready' if name else 'No eligible work remains.', 'ready': bool(name)}
        except (ValueError, OSError) as error:
            return {'task': runner_queue.preview(self.config.repo)['task'], 'reason': str(error), 'ready': False}

    def start(self, model, reasoning, limit, task, notes, resume='', mode='continue', resume_attempt_id=''):
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}", model):
            raise ValueError("Enter a model ID of at most 100 characters.")
        if reasoning not in {"low", "medium", "high", "xhigh"} or not 1 <= limit <= 100:
            raise ValueError("Choose a reasoning level and 1–100 tasks.")
        self.validate_notes(notes)
        if mode not in {'continue', 'queue', 'instruction'}:
            raise ValueError('Choose continue, current queue, or instruction run.')
        if mode == 'instruction':
            task, limit = '', 1
        elif mode == 'queue':
            task = ''
        with self.admission() as lock_fd:
            current = self.current()
            if resume and current.get('id') != resume:
                raise ValueError('A newer run exists. Open the latest run before continuing.')
            if current["live"]:
                raise ValueError('A run is already active. Open it, or stop it before starting another run.')
            if current.get('validation_child'):
                raise ValueError('The owned validation child is still running. Open its run or stop it there before continuing.')
            if current["external"]:
                raise ValueError("A CLI runner still owns this checkout. Watch it here or stop it in its terminal.")
            if resume_attempt_id:
                self.attempt_path(resume_attempt_id)
                source = self.journal.attempt(resume_attempt_id)
                if not source or source['legacy'] or not self.journal.session_thread(resume_attempt_id):
                    raise ValueError('That attempt has no recorded session to resume.')
                task = ''
            inherited_recovery = current.get('recovery_reason', '') if resume and current.get('kind') == 'instruction' else ''
            if resume_attempt_id:
                inherited_recovery = ''
            if mode == 'instruction' and not (notes.strip() or inherited_recovery or resume_attempt_id):
                raise ValueError('Tell the agent what to do in this instruction run.')
            if current.get('id') and not current['live'] and current['status'] in {'interrupted', 'failed'}:
                self.journal.settle_dead(current['id'], current['status'])
            pending = self.journal.pending()
            selected, recovery_reason = '', inherited_recovery if mode == 'instruction' else ''
            if resume_attempt_id and mode != 'instruction':
                selected = pending.get('task', '')
            elif mode != 'instruction':
                try:
                    if task:
                        tasks.task_path(self.config.repo, task.removeprefix('tasks/'))
                        task = 'tasks/' + task.removeprefix('tasks/')
                        limit = 1
                    if not pending and not task:
                        dirty = subprocess.check_output(['git', '-C', str(self.config.repo), 'status', '--porcelain'], text=True, timeout=10)
                        ahead = subprocess.check_output(['git', '-C', str(self.config.repo), 'log', '--oneline', '@{upstream}..HEAD'], text=True, timeout=10)
                        if dirty or ahead:
                            raise ValueError('Unassigned Git work must be inspected and reconciled before task admission.')
                    selected = runner_queue.select(self.config.repo, task, pending.get('task', '') if mode == 'continue' else '', retry_blocked=True)
                    if not selected:
                        raise ValueError('No eligible task remains in the current queue.')
                except (ValueError, OSError, subprocess.SubprocessError) as error:
                    recovery_reason = f'Manual {mode} request for {task or pending.get("task") or "the current queue"}: {error}'[:2000]
                    mode, task, limit = 'instruction', '', 1
            try:
                request = self.journal.create_run(model, reasoning, limit, selected, notes.strip(), task, unit=True,
                                                  kind='instruction' if mode == 'instruction' else 'task',
                                                  parent_run_id=current.get('id', ''), recovery_reason=recovery_reason, resume_attempt_id=resume_attempt_id,
                                                  completed=min(self.continuation_settings(resume).get('completed', 0), limit) if resume and mode != 'instruction' else 0)
            except sqlite3.IntegrityError as error:
                raise ValueError('Another run reserves this checkout. Refresh to inspect its state.') from error
            ident = request['id']
            folder = self.state / 'batches' / ident
            folder.mkdir(mode=0o700)
            try:
                self.systemd.launch(self.config, folder, request, lock_fd)
            except (RuntimeError, OSError, subprocess.TimeoutExpired) as error:
                # The unit may have started despite a lost acknowledgement. Keep its identity.
                self.journal.update_run(ident, message='Launch acknowledgement failed; inspect the owned unit before retrying.')
                raise RuntimeError('Launch acknowledgement failed. Refresh to inspect this run before starting again.') from error
            return ident

    def continuation_settings(self, ident):
        # Older dashboard versions converted task continuations into single instructions.
        # Recover the task budget only along that recorded conversation's ancestry.
        original = record = self.journal.run(ident)
        seen = set()
        while record and record['id'] not in seen and len(seen) < CONVERSATION_SEGMENTS:
            seen.add(record['id'])
            if record['kind'] == 'task':
                return {**original, 'kind': 'task', 'limit': record['limit'], 'completed': record['completed']}
            source = self.journal.attempt(record['resume_attempt_id']) if record['resume_attempt_id'] else {}
            record = self.journal.run(source['run_id']) if source else {}
        return original

    @staticmethod
    def validate_notes(notes):
        if len(notes.encode("utf-8")) > 16384:
            raise ValueError("Operator instructions must be at most 16 KiB.")

    def control(self, ident, action, notes=""):
        with self.admission():
            folder = self.batch(ident)
            current = self.current()
            if current.get("id") != ident:
                raise ValueError("A newer run exists. Open the latest run to change its instructions.")
            if action == "notes":
                self.validate_notes(notes)
                self.journal.update_run(ident, notes=notes.strip())
            elif action in {"stop", "interrupt", "cancel-stop"}:
                if action == 'interrupt' and not current['live'] and current.get('validation_child'):
                    child = current['validation_child']
                    if process_identity(child['pid']) != child['process_identity']:
                        raise ValueError('The validation child already ended. Refresh before continuing.')
                    try:
                        os.killpg(child['pid'], signal.SIGTERM)
                    except ProcessLookupError:
                        raise ValueError('The validation child already ended. Refresh before continuing.') from None
                    return
                if not current['live']:
                    raise ValueError("This run has already stopped. Continue it with new instructions.")
                if action == 'cancel-stop':
                    self.journal.cancel_stop(ident)
                    return
                requested = self.journal.request_stop(ident, interrupt=action == 'interrupt')
                if action == "interrupt" and requested:
                    self.systemd.interrupt(current["unit"])
            else:
                raise ValueError("Unknown run action.")

    def send_message(self, ident, attempt_id, turn_id, message_id, text):
        with self.admission():
            current = self.current()
            if current.get('id') != ident or not current['live']:
                raise ValueError('This run is no longer active. Refresh before sending a message.')
            return self.journal.enqueue_message(ident, attempt_id, turn_id, message_id, text)

    def resumable_attempt(self, ident):
        rows = self.journal.attempts(1, ident)
        if rows and not rows[0]['legacy']:
            thread = self.journal.session_thread(rows[0]['id'])
            if thread:
                return dict(rows[0], thread_id=thread)
        # A failed launch may not have created its new thread; retain the explicit source.
        source_id = self.journal.run(ident).get('resume_attempt_id', '')
        source = self.journal.attempt(source_id) if source_id else {}
        return source if source and not source['legacy'] and self.journal.session_thread(source_id) else {}

    def live_attempt(self, ident):
        rows = self.journal.attempts(1, ident)
        record = rows[0] if rows else {}
        return record if record.get('status') == 'running' and (record.get('turn_id') or record.get('phase') in {'validating', 'repairing', 'closing', 'delivery'}) else {}

    def attempt_path(self, ident):
        parts = ident.split("~")
        if len(parts) not in (1, 3) or (len(parts) == 3 and (parts[0] != "batches" or not re.fullmatch(r"[a-f0-9]{32}", parts[1]))):
            raise ValueError("Invalid attempt ID.")
        if not re.fullmatch(r"task-[A-Za-z0-9_-]+", parts[-1]):
            raise ValueError("Invalid attempt ID.")
        path = self.state.joinpath(*parts)
        if any(self.state.joinpath(*parts[:number]).is_symlink() for number in range(1, len(parts) + 1)):
            raise ValueError("Attempt directories must not be symbolic links.")
        path = path.resolve(strict=True)
        if not path.is_relative_to(self.state) or not path.is_dir():
            raise ValueError("Attempt must stay inside the runner log directory.")
        return path

    @staticmethod
    def result(folder):
        result_error = ""
        try:
            result = read_json(folder / "result.json")
            strings = ("status", "task_file", "summary", "commit_sha", "next_action")
            if any(not isinstance(result.get(key, ""), str) for key in strings):
                raise ValueError("Invalid result field.")
            checks = result.get("checks", [])
            if not isinstance(checks, list) or any(not isinstance(check, str) for check in checks):
                raise ValueError("Invalid checks.")
        except ValueError:
            # Codex owns this non-atomic file; interruption can leave a partial result.
            result = {}
            result_error = "Structured result is incomplete or exceeds the display limit. Inspect result.json; no success is inferred from it."
        return result, result_error

    def attempt(self, folder):
        folder = self.attempt_path("~".join(folder.relative_to(self.state).parts))
        ident = '~'.join(folder.relative_to(self.state).parts)
        record = self.journal.attempt(ident)
        if not record:
            raise FileNotFoundError('Attempt is not recorded in the execution journal.')
        result, result_error = self.result(folder)
        run = self.run_state(self.journal.run(record['run_id']))
        record = self.journal.attempt(ident)
        outcome = record['status']
        if outcome == 'running' and not run['live']:
            outcome = 'interrupted'
        summary_message = (result.get('summary', '') + '\nNext: ' + result.get('next_action', '')).strip()[:2000]
        validation = self.journal.validation(ident)
        current_generation = max((row['generation'] for row in validation), default=0)
        metadata_logs = [name for name in ('metadata-docs.log', 'metadata-queue.log', 'metadata-diff.log') if (folder / name).is_file()]
        return {'id': ident, 'folder': str(folder), 'task': record['task'] or 'Instruction run', 'kind': record['kind'],
                'task_info': self.task_info(record, folder),
                'message_in_result': bool(result and record['message'] in {result.get('summary', ''), summary_message}),
                'model': record['model'], 'reasoning': record['reasoning'],
                'permissions': 'not recorded' if record['legacy'] else 'Approve for me (workspace-write)',
                'started_at': record['started_at'], 'result': result, 'status': outcome, 'live': run['live'],
                'phase': record['phase'], 'validation': [row for row in validation if row['generation'] == current_generation],
                'validation_history': [row for row in validation if row['generation'] < current_generation],
                'validation_elapsed': sum((row['finished_at'] or time.time()) - row['started_at'] for row in validation if row['started_at']),
                'coding_turns': record['coding_turns'], 'repair_cycles': record['repair_cycles'],
                'full_gate_invocations': sum(row['check_id'] == 'complete' and row['started_at'] is not None for row in validation),
                'metadata_logs': metadata_logs,
                'message': record['message'] or result_error,
                'instructions': record['instructions'], 'commit_sha': record['commit_sha'],
                'batch': '' if record['legacy'] else record['run_id'],
                'thread_id': '' if record['legacy'] else self.journal.session_thread(ident)}

    def task_info(self, record, folder):
        name = record['task'].removeprefix('tasks/')
        reported = not bool(name)
        if reported:
            name = self.reported_task(record['id'], folder)
        if not name:
            return {}
        try:
            if name.isdecimal():
                # Old agents reported task numbers rather than the exact marker.
                matches = []
                for candidate in (self.config.repo / 'tasks').glob(name + '-*.md'):
                    matches.append(candidate.name)
                    if len(matches) == 2:
                        return {}
                if not matches:
                    return {}
                name = matches[0]
            item = tasks.metadata(self.config.repo, name)
            return {key: item[key] for key in ('name', 'title', 'number')} | {'reported': reported}
        except (FileNotFoundError, ValueError, UnicodeError):
            # A task can be removed/renamed after a historical run; keep its label.
            return {}

    def reported_task(self, ident, folder):
        """Incrementally project only agent progress, never command output or admission."""
        try:
            source = open_private(folder / 'events.jsonl')
        except FileNotFoundError:
            return ''
        with source, self._task_report_lock:
            info = os.fstat(source.fileno())
            identity = (info.st_dev, info.st_ino)
            state = self._task_reports.pop(ident, None)
            if not state or state['identity'] != identity or info.st_size < state['offset']:
                state = dict(identity=identity, offset=0, skipping=False, name='', explicit=False)
            source.seek(state['offset'])
            budget = TASK_SCAN_BYTES
            while budget > 0:
                start = source.tell()
                line = source.readline(min(TASK_LINE_BYTES + 1, budget))
                if not line:
                    break
                budget -= len(line)
                if not line.endswith(b'\n'):
                    if not state['skipping'] and len(line) <= TASK_LINE_BYTES:
                        source.seek(start)  # Incomplete record: retry after append/next chunk.
                        break
                    state['skipping'] = True
                    continue
                if state['skipping'] or len(line) > TASK_LINE_BYTES:
                    state['skipping'] = False
                    continue
                try:
                    event = json.loads(line)
                except (ValueError, UnicodeError):
                    continue
                item = event.get('item') if isinstance(event, dict) else None
                if not isinstance(event, dict) or event.get('type') != 'item.completed' or not isinstance(item, dict) or item.get('type') != 'agent_message':
                    continue
                text = item.get('text')
                if not isinstance(text, str):
                    continue
                marker = re.search(r'(?m)^TASK_SELECTED:\s*`?tasks/([0-9]+-[A-Za-z0-9_-]+\.md)`?\s*$', text)
                if marker:
                    state['name'] = marker.group(1)
                    state['explicit'] = True
                elif not state['explicit']:
                    numbers = set(re.findall(r'\btask\s+#?([0-9]+)\b', text, re.I))
                    if len(numbers) == 1:
                        state['name'] = numbers.pop()
            state['offset'] = source.tell()
            self._task_reports[ident] = state
            while len(self._task_reports) > TASK_CACHE_SIZE:
                self._task_reports.popitem(last=False)
            # Earlier progress is not presented as current while backfill is pending.
            return state['name'] if state['offset'] == info.st_size else ''

    def conversation_activity(self, ident, current_id='', agents_only=False):
        """Follow only recorded conversation continuations, within one read budget."""
        source_id = current_id or self.journal.run(ident).get('resume_attempt_id', '')
        origin = self.journal.attempt(source_id) if source_id else {}
        record = origin
        budget = AGENT_HISTORY_BYTES if agents_only else TAIL_BYTES
        entries, seen = [], set()
        truncated, unavailable = False, False
        while record and budget > 0 and len(entries) < 40 and len(seen) < CONVERSATION_SEGMENTS:
            if record['id'] in seen:
                truncated = True
                break
            seen.add(record['id'])
            try:
                folder = self.attempt_path(record['id'])
                if not (folder / 'events.jsonl').exists():
                    unavailable = True
                result, _ = self.result(folder)
                activity = self.activity(folder, result, agents_only=agents_only, byte_limit=budget)
                budget -= min(budget, activity['cursor'])
                entries = [{**entry, 'source_attempt_id': record['id']} for entry in activity['entries']] + entries
                truncated = truncated or activity['truncated'] or len(entries) > 40
            except FileNotFoundError:
                unavailable = True
            source_id = self.journal.run(record['run_id']).get('resume_attempt_id', '') if record['ordinal'] == 1 else ''
            record = self.journal.attempt(source_id) if source_id else {}
        return {'attempt': origin, 'activity': {'entries': entries[-40:], 'truncated': truncated or bool(record)},
                'unavailable': unavailable}

    def activity(self, folder, result=None, agents_only=False, byte_limit=None):
        limit = AGENT_HISTORY_BYTES if agents_only else TAIL_BYTES
        text, cursor, truncated = tail(folder / "events.jsonl", min(limit, byte_limit) if byte_limit is not None else limit)
        if truncated:
            text = text.partition("\n")[2]
        entries = []
        phase = "Waiting for agent events"
        for line in text.splitlines():
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if not isinstance(event, dict):
                continue
            item = event.get("item") or {}
            if not isinstance(item, dict):
                continue
            # Older, interrupted or malformed output is data, never a reason to break the viewer.
            if any(not isinstance(item.get(key, ""), str) for key in ("type", "text", "command", "aggregated_output")):
                continue
            kind = item.get("type")
            event_type = event.get("type", "")
            if agents_only and (kind != 'agent_message' or event_type != 'item.completed'):
                continue
            content, label, tone = "", "", "neutral"
            if kind == "agent_message" and event_type == "item.completed":
                label, content, phase = "Agent", item.get("text", ""), "Agent working"
                if result and item.get('phase') in (None, 'final_answer'):
                    try:
                        if json.loads(content) == result:
                            # The result card owns this payload; the raw event stays downloadable.
                            continue
                    except ValueError:
                        pass
                content = re.sub(r"(?m)^TASK_SELECTED:\s*`?tasks/[A-Za-z0-9_.-]+\.md`?\s*\n?", "", content).strip()
                if not content:
                    label = ""
            elif kind == "command_execution" and event_type in {"item.started", "item.completed"}:
                done = event_type == "item.completed"
                label = "Command · exit " + str(item.get("exit_code")) if done else "Command started"
                content = item.get("command", "")
                if done:
                    content += "\n\n" + item.get("aggregated_output", "")
                phase = "Agent working" if done else "Running command"
                tone = "error" if done and item.get("exit_code") != 0 else "neutral"
            elif kind == "file_change" and event_type == "item.completed":
                label = "Files changed"
                changes = item.get("changes", [])
                if not isinstance(changes, list):
                    continue
                content = "\n".join(c["path"] for c in changes if isinstance(c, dict) and isinstance(c.get("path"), str))
            elif event_type in {"turn.failed", "error"}:
                label, content, tone, phase = "Agent error", str(event.get("error") or event.get("message")), "error", "Agent error"
            elif event_type == "turn.completed":
                phase = "Agent finished · checking delivery"
            if label:
                entries.append({"key": hashlib.sha256(line.encode()).hexdigest(), "label": label, "content": content[-12000:], "truncated": len(content) > 12000, "tone": tone})
        return {"entries": entries[-40:], "cursor": cursor, "truncated": truncated or len(entries) > 40, "phase": phase}

