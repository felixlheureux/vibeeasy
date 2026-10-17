"""Runner-owned local check plans and receipts. No model-authored shell commands."""
import hashlib
import importlib
import json
import os
from pathlib import Path
import re
import signal
import stat
import subprocess
import sys
import time
from contextlib import contextmanager
from dataclasses import dataclass

from runner_journal import ValidationPlanConflict, process_identity

PLAN_MARKER = '```runner-validation\n'
MAX_LOG_EXCERPT = 4096
CHECKS = {
    'complete': ['corepack', 'pnpm', 'check', '--summarize'],
    'docs-only': ['corepack', 'pnpm', 'docs:check'],
    'runner': ['python3', '-B', 'scripts/test-vibeeasy-run.py'],
    'queue': ['python3', '-B', 'scripts/test-runner-queue.py'],
    'dashboard': ['runner-dashboard/.venv/bin/python', '-B', '-m', 'pytest', '-q', 'runner-dashboard/tests'],
    'dashboard-browser': ['runner-dashboard/.venv/bin/python', '-B', '-m', 'pytest', '-q',
                          'runner-dashboard/tests/test_dashboard.py', '-k', 'browser_stopped_recovery or browser_session_choice'],
    'cohort-typecheck': ['corepack', 'pnpm', 'tasks', 'typecheck', '--filter=@vibeeasy/config',
                         '--filter=@vibeeasy/contracts', '--filter=@vibeeasy/db', '--filter=@vibeeasy/dispatch',
                         '--filter=@vibeeasy/ui', '--summarize'],
    'cohort-test': ['corepack', 'pnpm', 'tasks', 'test', '--filter=@vibeeasy/config',
                    '--filter=@vibeeasy/contracts', '--summarize'],
    'cohort-typecheck-force': ['corepack', 'pnpm', 'tasks', 'typecheck', '--filter=@vibeeasy/config',
                               '--filter=@vibeeasy/contracts', '--filter=@vibeeasy/db', '--filter=@vibeeasy/dispatch',
                               '--filter=@vibeeasy/ui', '--force', '--summarize'],
    'cohort-test-force': ['corepack', 'pnpm', 'tasks', 'test', '--filter=@vibeeasy/config',
                          '--filter=@vibeeasy/contracts', '--force', '--summarize'],
    'lane-test': ['corepack', 'pnpm', 'exec', 'vitest', 'run', '--config', 'vitest.root.config.ts',
                  'tests/test-lanes.test.ts'],
    'native-inputs': ['corepack', 'pnpm', '--filter', '@vibeeasy/platform', 'exec', 'vitest', 'run',
                      '--config', 'vitest.sandbox-native.config.ts', 'tests/runtime/native/io.runtime.test.ts'],
    'native-builds': ['corepack', 'pnpm', '--filter', '@vibeeasy/platform', 'exec', 'vitest', 'run',
                      '--config', 'vitest.builds-native.config.ts'],
    'native-migrations': ['corepack', 'pnpm', '--filter', '@vibeeasy/platform', 'exec', 'vitest', 'run',
                          '--config', 'vitest.migrations-native.config.ts'],
    'semantic-native': ['corepack', 'pnpm', '--filter', '@vibeeasy/platform', 'exec', 'vitest', 'run',
                        '--config', 'vitest.sandbox-native.config.ts', 'tests/runtime/native/io.runtime.test.ts',
                        '-t', 'starts the actual image semantic role'],
}
TURBO_CHECKS = {'complete', 'cohort-typecheck', 'cohort-test', 'cohort-typecheck-force', 'cohort-test-force'}


@dataclass(frozen=True)
class ValidationOutcome:
    kind: str  # passed or repair
    detail: str
    candidate: str = ''


def setup_digest(repo, task):
    digest = hashlib.sha256()
    for path in (repo / task, Path(__file__)):
        try:
            digest.update(path.read_bytes())
        except FileNotFoundError:
            digest.update(b'missing')
    return digest.hexdigest()


@contextmanager
def private_log(path):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
    if not stat.S_ISREG(os.fstat(fd).st_mode):
        os.close(fd)
        raise ValueError('Validation log must be a regular file.')
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, 'wb') as output:
        yield output


def plan_for(repo, task):
    """Task contract contains a bounded list of known local gates, never a command."""
    body = (repo / task).read_text()
    if body.count(PLAN_MARKER) != 1:
        raise ValueError('Task needs exactly one runner-validation declaration before managed acceptance.')
    raw = body.split(PLAN_MARKER, 1)[1].split('\n```', 1)[0]
    if len(raw.encode()) > 4096:
        raise ValueError('Validation plan exceeds 4 KiB.')
    value = json.loads(raw)
    if set(value) != {'checks'} or not isinstance(value['checks'], list) or not 1 <= len(value['checks']) <= 12:
        raise ValueError('Validation plan must have 1–12 checks.')
    ids = value['checks']
    if len(ids) != len(set(ids)) or any(not isinstance(ident, str) or not re.fullmatch(r'[a-z][a-z0-9-]{0,39}', ident) for ident in ids):
        raise ValueError('Validation plan has duplicate or invalid required check IDs.')
    docs_only = ids == ['docs-only'] and '**Kind:** documentation' in body
    if 'complete' not in ids and not docs_only:
        raise ValueError('Default complete gate is required.')
    if docs_only:
        changed = subprocess.check_output(['git', '-C', str(repo), 'diff', '--name-only', '-z', 'HEAD'])
        changed += subprocess.check_output(['git', '-C', str(repo), 'ls-files', '-z', '--others', '--exclude-standard'])
        if any(not (os.fsdecode(name).endswith(('.md', '.mdx')) or name == b'tasks/queue.json')
               for name in changed.split(b'\0') if name):
            raise ValueError('Documentation-only plan cannot accept changed executable or fixture files.')
    return [{'id': ident, 'argv': CHECKS.get(ident, [])} for ident in ids]


def candidate_digest(repo, task, plan):
    """Hash tracked and untracked inputs, including non-import fixtures and configuration."""
    paths = subprocess.check_output(['git', '-C', str(repo), 'ls-files', '-z', '--cached', '--others', '--exclude-standard']).split(b'\0')
    digest = hashlib.sha256()
    for raw in sorted(set(p for p in paths if p)):
        name = os.fsdecode(raw)
        path = repo / name
        digest.update(raw + b'\0')
        if name in {'tasks/queue.json', 'tasks/README.md'}:
            continue
        if path.is_symlink():
            digest.update(b'link\0' + os.fsencode(os.readlink(path)))
        elif path.is_file():
            if name == task:
                # Only the task's record/status/checkbox bookkeeping may change after proof.
                content = path.read_text()
                content = content.split('## Completion record', 1)[0]
                content = re.sub(r'(?m)^\*\*Status:\*\* .+$', '**Status:** <closeout>', content)
                content = re.sub(r'(?m)^- \[[ x]\]', '- [ ]', content)
                digest.update(content.encode())
            else:
                with path.open('rb') as source:
                    while chunk := source.read(1024 * 1024):
                        digest.update(chunk)
        else:
            digest.update(b'missing')
    for key in ('CI', 'NODE_ENV', 'TZ', 'VITEST_POOL', 'TURBO_ENV_MODE'):
        digest.update(key.encode() + b'=' + os.environ.get(key, '').encode() + b'\0')
    for argv in (['node', '--version'], ['corepack', '--version'], ['python3', '--version']):
        digest.update(subprocess.check_output(argv, stderr=subprocess.STDOUT))
    digest.update(json.dumps(plan, sort_keys=True).encode())
    return digest.hexdigest()


def excerpt(path):
    with path.open('rb') as source:
        source.seek(0, 2)
        source.seek(max(0, source.tell() - MAX_LOG_EXCERPT))
        return source.read(MAX_LOG_EXCERPT).decode('utf-8', 'replace')


def cases_for(check_id, text):
    if check_id == 'docs-only':
        return 1
    if check_id == 'complete':
        match = re.search(r'([1-9][0-9]*) successful', text)
    elif check_id in {'dashboard', 'dashboard-browser', 'lane-test', 'semantic-native', 'native-inputs', 'native-builds', 'native-migrations'}:
        match = re.search(r'([1-9][0-9]*) passed', text)
    else:
        match = re.search(r'Ran ([1-9][0-9]*) tests?', text)
    return int(match.group(1)) if match else 0


def turbo_report(repo, folder, before, check_id='complete', artifact_id=''):
    reports = [p for p in (repo / '.turbo/runs').glob('*.json') if p.name not in before and p.is_file()]
    if len(reports) != 1:
        return 0, ''
    source = reports[0]
    if source.stat().st_size > 8 * 1024 * 1024:
        return 0, ''
    data = json.loads(source.read_text())
    execution = data.get('execution') or {}
    tasks = data.get('tasks') or []
    if not isinstance(tasks, list) or not tasks or execution.get('exitCode') != 0 or execution.get('failed') != 0 or execution.get('attempted') != len(tasks):
        return 0, ''
    command = execution.get('command', '')
    expected = 'check:repo' if check_id == 'complete' else 'typecheck' if 'typecheck' in check_id else 'test'
    if not isinstance(command, str) or not command.startswith('turbo run ' + expected) or not all(
            (item.get('execution') or {}).get('exitCode') == 0 for item in tasks):
        return 0, ''
    if check_id == 'complete' and not any(item.get('taskId') == '//#check:repo' for item in tasks):
        return 0, ''
    report = {'source': str(source.relative_to(repo)), 'execution': execution,
              'tasks': [{'id': item.get('taskId'), 'exit_code': (item.get('execution') or {}).get('exitCode'),
                         'cache': item.get('cache')} for item in tasks]}
    output = folder / ('validation-' + (artifact_id or check_id) + '-report.json')
    with private_log(output) as target:
        target.write(json.dumps(report, indent=2).encode())
    return len(tasks), output.name


def terminal_record(folder, item):
    prefix = 'validation-' + str(item['generation']) + '-' + item['check_id']
    path = folder / (prefix + '-terminal.json')
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return {}
    with os.fdopen(fd, 'rb') as source:
        if not stat.S_ISREG(os.fstat(source.fileno()).st_mode):
            return {}
        data = source.read(8193)
    if len(data) > 8192:
        return {}
    try:
        record = json.loads(data)
    except (ValueError, UnicodeError):
        return {}
    if not isinstance(record, dict) or record.get('check_id') != item['check_id'] or record.get('generation') != item['generation'] or record.get('input_digest') != item['input_digest']:
        return {}
    if record.get('pid') != item['pid'] or not item['process_identity'] or record.get('process_identity') != item['process_identity']:
        return {}
    if record.get('log_path') != prefix + '.log' or record.get('report_path', '') not in {'', prefix + '-report.json'}:
        return {}
    status = record.get('status')
    code = record.get('exit_code')
    cases = record.get('cases')
    if status not in {'passed', 'failed'} or not isinstance(cases, int) or cases < 0 or (status == 'passed' and
            (code != 0 or cases == 0 or record.get('start_digest') != item['input_digest'] or record.get('end_digest') != item['input_digest'])):
        return {}
    return record


def settle_terminal(journal, attempt_id, item, folder):
    record = terminal_record(folder, item)
    if not record:
        journal.update_check(attempt_id, item['check_id'], status='interrupted', finished_at=time.time())
        temporary = folder / ('validation-' + str(item['generation']) + '-' + item['check_id'] + '-terminal.tmp')
        if temporary.is_file() and not temporary.is_symlink():
            temporary.unlink()
        return {}
    journal.update_check(attempt_id, item['check_id'], status=record['status'], started_at=record['started_at'],
                         finished_at=record['finished_at'], exit_code=record['exit_code'], signal=record['signal'],
                         cases=record['cases'], log_path=record['log_path'], report_path=record['report_path'])
    return record


def reconcile_previous(journal, task):
    """Inspect prior exact children before a resumed attempt considers their proof."""
    for attempt in journal.attempts(100):
        if attempt['task'] != task or attempt['legacy']:
            continue
        parts = attempt['id'].split('~')
        if len(parts) != 3 or parts[0] != 'batches' or not re.fullmatch(r'[a-f0-9]{32}', parts[1]) or not re.fullmatch(r'task-[A-Za-z0-9_-]+', parts[2]):
            continue
        folder = journal.state.joinpath(*parts)
        if folder.is_symlink() or any(journal.state.joinpath(*parts[:n]).is_symlink() for n in range(1, 4)):
            continue
        for item in journal.validation(attempt['id']):
            if item['status'] != 'running':
                continue
            if item['pid'] and item['process_identity'] and process_identity(item['pid']) == item['process_identity']:
                continue
            settle_terminal(journal, attempt['id'], item, folder)


def run_checks(repo, folder, journal, attempt_id, task, lock_fd=None):
    # Reload fixed registrations only if their owning source changed since import.
    # This includes changes to an existing command, which the journal must reject.
    try:
        if hashlib.sha256(Path(__file__).read_bytes()).hexdigest() != REGISTRY_SOURCE_DIGEST:
            importlib.reload(sys.modules[__name__])
    except (OSError, ImportError, SyntaxError) as error:
        return ValidationOutcome('repair', 'Repair the fixed validation registry before checks can run: ' + str(error)[:1000], setup_digest(repo, task))
    try:
        plan = plan_for(repo, task)
    except (ValueError, FileNotFoundError) as error:
        return ValidationOutcome('repair', 'Repair the required validation declaration: ' + str(error)[:1000], setup_digest(repo, task))
    try:
        identity = candidate_digest(repo, task, plan)
    except (OSError, subprocess.SubprocessError) as error:
        return ValidationOutcome('repair', 'Validation candidate setup failed before checks: ' + type(error).__name__ + ': ' + str(error)[:1000], setup_digest(repo, task))
    try:
        receipts = journal.bind_validation(attempt_id, plan, identity)
    except ValidationPlanConflict as error:
        return ValidationOutcome('repair', str(error), identity)
    missing = [item['id'] for item in plan if not item['argv']]
    if missing:
        return ValidationOutcome('repair', 'Register fixed runner commands and result counting for required checks: ' + ', '.join(missing), identity)
    for item in receipts:
        if item['status'] in {'passed', 'reused'}:
            continue
        if item['status'] == 'running':
            if item['pid'] and item['process_identity'] and process_identity(item['pid']) == item['process_identity']:
                raise RuntimeError('Owned validation child is still running; attach to its receipt before retrying.')
            settled = settle_terminal(journal, attempt_id, item, folder)
            if settled.get('status') == 'passed':
                continue
            return ValidationOutcome('repair', item['check_id'] + (' failed in its recovered terminal receipt.' if settled else ' lost its terminal receipt; no success inferred.'), identity)
        if item['status'] != 'pending':
            return ValidationOutcome('repair', item['check_id'] + ' needs repair before validation resumes.', identity)
        check_id = item['check_id']
        log_name = 'validation-' + str(item['generation']) + '-' + check_id + '.log'
        log = folder / log_name
        child_log = folder / ('validation-' + str(item['generation']) + '-' + check_id + '-child.log')
        command = [sys.executable, '-B', str(Path(__file__).with_name('runner_validation_child.py')),
                   check_id, str(item['generation']), str(repo), str(folder), task, identity, json.dumps(plan)]
        with private_log(child_log) as output:
            proc = subprocess.Popen(command, cwd=repo, stdout=output, stderr=subprocess.STDOUT,
                                    start_new_session=True, pass_fds=(lock_fd,) if lock_fd is not None else ())
        journal.update_check(attempt_id, check_id, status='running', started_at=time.time(), pid=proc.pid,
                             process_identity=process_identity(proc.pid), log_path=log_name)
        try:
            code = proc.wait()
        except BaseException:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                proc.wait()
            journal.update_check(attempt_id, check_id, status='interrupted', finished_at=time.time(),
                                 exit_code=proc.returncode if proc.returncode >= 0 else None,
                                 signal=-proc.returncode if proc.returncode < 0 else None)
            raise
        current = next(row for row in journal.validation(attempt_id)
                       if row['check_id'] == check_id and row['generation'] == item['generation'])
        record = settle_terminal(journal, attempt_id, current, folder)
        if not record:
            return ValidationOutcome('repair', f'{check_id}: child exited {code} without a valid terminal receipt; no success inferred; private diagnostics {child_log}', identity)
        if record['status'] != 'passed' or code != 0:
            reason = ('candidate changed during validation' if record['end_digest'] != identity
                      else 'no cases discovered' if not record['cases'] and record['exit_code'] == 0 else 'command failed')
            return ValidationOutcome('repair', f'{check_id}: {reason}; exit {code}; {record["cases"]} discovered; command {json.loads(item["argv"])}; private log {log}', identity)
    return ValidationOutcome('passed', identity, identity)


REGISTRY_SOURCE_DIGEST = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
