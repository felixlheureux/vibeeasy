"""Explicit local host proof: real user systemd, disposable runner, no Codex/API.

Run separately: .venv/bin/python -B -m pytest -q runner-dashboard/tests/host_smoke.py
A missing user systemd session fails this gate rather than skipping it.
"""
import json
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from runtime import Config, Controller, Systemd
from app import create_app
from fastapi.testclient import TestClient


def observed(predicate):
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.05)
    raise AssertionError('Owned systemd runner did not reach the expected state within 10 seconds.')


def test_real_systemd_launch_reconnect_stop_and_interrupt(tmp_path):
    repo = tmp_path / 'checkout with spaces'
    scripts = repo / 'scripts'
    scripts.mkdir(parents=True)
    (repo / 'tasks').mkdir()
    (repo / 'tasks/1-host.md').write_text('# Task 1\n\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    manifest = dict(version=1, context='', history='', held=[], sections=[dict(title='Host', context='', tasks=[dict(file='tasks/1-host.md', summary='Fixture', hold=None)])])
    (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
    config = Config(repo, 'fixture@example.com', 'https://fixture.example.ts.net', 'fixture', sys.executable, tmp_path / 'state')
    journal_source = str(Path(__file__).resolve().parents[2] / 'scripts')
    (scripts / 'vibeeasy-run.py').write_text(f"import sys\nsys.path.insert(0, {journal_source!r})\nstate = {str(config.state)!r}\n" + '''import fcntl, pathlib, signal, sys, time
from runner_journal import Journal
journal = Journal(state)
ident = sys.argv[sys.argv.index('--run-id') + 1]
folder = pathlib.Path(state) / 'batches' / ident
interrupted = False
def interrupt(*unused):
    global interrupted
    interrupted = True
signal.signal(signal.SIGINT, interrupt)
with (pathlib.Path(state) / 'runner.lock').open('a') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    (folder / 'ready').write_text('ready')
    print('host runner ready', flush=True)
    while not interrupted and not journal.run(ident)['stop_requested']:
        time.sleep(0.05)
    journal.update_run(ident, status='interrupted' if interrupted else 'stopped')
''')
    controller = Controller(config)
    units = []
    try:
        for action in ['stop', 'interrupt']:
            ident = controller.start('fixture-model', 'high', 1, 'tasks/1-host.md', 'Initial note')
            folder = controller.batch(ident)
            request = controller.journal.run(ident)
            units.append(request['unit'])
            observed(lambda: (folder / 'ready').exists())
            restarted = Controller(config)
            assert restarted.current()['live']
            with pytest.raises(ValueError, match='already active'):
                restarted.start('fixture-model', 'high', 1, 'tasks/1-host.md', 'Double tap')
            restarted.control(ident, 'notes', 'Pending instruction')
            assert controller.journal.run(ident)['notes'] == 'Pending instruction'
            restarted.control(ident, action)
            observed(lambda: not restarted.current()['live'])
            assert restarted.current()['status'] == ('stopped' if action == 'stop' else 'interrupted')
            assert 'host runner ready' in (folder / 'runner.log').read_text()
            assert not restarted.runner_busy()
    finally:
        for unit in units:
            subprocess.run(['systemctl', '--user', 'stop', unit], capture_output=True, timeout=10)
            state_after_stop = Systemd().inspect(unit).get('ActiveState')
            assert state_after_stop not in {'active', 'activating', 'deactivating'}
            if state_after_stop == 'failed':
                subprocess.run(['systemctl', '--user', 'reset-failed', unit], check=True, capture_output=True, timeout=10)


def test_real_runner_instruction_recovery_and_queue_handoff(tmp_path, monkeypatch):
    repo = tmp_path / 'recovery checkout'
    scripts = repo / 'scripts'
    scripts.mkdir(parents=True)
    source = Path(__file__).resolve().parents[2]
    for name in ['vibeeasy-run.py', 'runner_journal.py', 'runner_queue.py', 'runner_codex.py']:
        shutil.copyfile(source / 'scripts' / name, scripts / name)
    (repo / 'AGENTS.md').write_text('# Disposable host fixture\n')
    (repo / '.gitignore').write_text('__pycache__/\n')
    (repo / 'tasks').mkdir()
    (repo / 'tasks/9-blocked.md').write_text('# Blocked task\n**Kind:** implementation\n**Status:** blocked\n**Depends on:** none\n')
    manifest = dict(version=1, context='', history='', held=[], sections=[dict(title='Host', context='', tasks=[
        dict(file='tasks/9-blocked.md', summary='Blocked', hold='Preserve this human hold')])])
    (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
    (repo / 'tasks/README.md').write_text('# Host queue\n')
    remote = tmp_path / 'remote.git'
    subprocess.run(['git', 'init', '--bare', str(remote)], check=True, capture_output=True)
    def git(*args):
        return subprocess.check_output(['git', '-C', str(repo), *args], text=True).strip()
    git('init', '-b', 'main')
    git('config', 'user.name', 'Host fixture')
    git('config', 'user.email', 'host@example.invalid')
    git('remote', 'add', 'origin', str(remote))
    git('add', '.')
    git('commit', '-m', 'Host fixture')
    git('push', '-u', 'origin', 'main')
    binary = tmp_path / 'bin'
    binary.mkdir()
    shutil.copyfile(Path(__file__).with_name('fixtures') / 'codex-recovery.py', binary / 'codex')
    (binary / 'codex').chmod(0o755)
    (binary / 'queue.json').write_text(json.dumps(manifest))
    monkeypatch.setenv('PATH', str(binary) + os.pathsep + os.environ['PATH'])
    # Use the shipping state derivation. The real CLI must adopt the dashboard's
    # saved run, rather than a test runner that bypasses main/preflight/admission.
    state = Path.home() / '.local/state/vibeeasy-run' / hashlib.sha256(str(repo.resolve()).encode()).hexdigest()[:12]
    assert not state.exists()
    config = Config(repo, 'fixture@example.com', 'https://fixture.example.ts.net', 'fixture', sys.executable)
    assert config.state == state
    app = create_app(config)
    controller = app.state.controller
    journal = controller.journal
    units = []
    try:
        old = journal.create_run('fixture-model', 'high', 1, 'tasks/9-blocked.md', 'Original task note', 'tasks/9-blocked.md')
        folder = state / 'batches' / old['id'] / 'task-original'
        folder.mkdir(parents=True)
        old_attempt = '~'.join(folder.relative_to(state).parts)
        journal.begin_attempt(old['id'], old_attempt, 1, old['task'])
        journal.finish_attempt(old_attempt, 'blocked')
        journal.update_run(old['id'], status='blocked')
        (repo / 'tasks/queue.json').write_text('{unfinished queue edit')
        with TestClient(app, base_url=config.origin, client=('127.0.0.1', 1234),
                        headers={'Tailscale-User-Login': config.user}, follow_redirects=False) as client:
            def post(path, notes):
                return client.post(path, data={'csrf': config.csrf, 'notes': notes}, headers={'Origin': config.origin})
            response = post(f'/runs/{old["id"]}/resume', 'Repair the queue and insert prerequisite 8; preserve the held task.')
            assert response.status_code == 303, response.text
            ident = response.headers['location'].split('/')[-1]
            units.append(journal.run(ident)['unit'])
            observed(lambda: (binary / 'instruction-ready').exists() or journal.run(ident)['status'] in {'failed', 'complete'})
            assert (binary / 'instruction-ready').exists(), (controller.batch(ident) / 'runner.log').read_text()
            restarted = Controller(config)
            assert restarted.current()['live'] and restarted.runner_busy()
            rejected = post(f'/runs/{ident}/instruction', 'Keep this new prompt after rejection')
            assert rejected.status_code == 303 and '?draft=' in rejected.headers['location']
            rejected = client.get(rejected.headers['location'])
            assert rejected.status_code == 400 and 'Keep this new prompt after rejection' in rejected.text
            assert post(f'/runs/{ident}/notes', 'Pending note; do not replace the active snapshot').status_code == 303
            import uuid
            live = journal.attempts(1, ident)[0]
            message = client.post(f'/runs/{ident}/message', data={'csrf': config.csrf,
                'attempt_id': live['id'], 'turn_id': live['turn_id'], 'message_id': uuid.uuid4().hex,
                'message': 'Keep the held task intact.'}, headers={'Origin': config.origin})
            assert message.status_code == 303
            observed(lambda: journal.messages(ident)[0]['status'] == 'accepted')
            (binary / 'release-instruction').write_text('release')
            observed(lambda: journal.run(ident)['status'] in {'complete', 'failed'})
            assert journal.run(ident)['status'] == 'complete', (controller.batch(ident) / 'runner.log').read_text()
            observed(lambda: not restarted.current()['live'])
            receipt = journal.attempts(1, ident)[0]
            assert receipt['instructions'] == 'Repair the queue and insert prerequisite 8; preserve the held task.'
            assert receipt['status'] == 'complete' and receipt['commit_sha'] == git('rev-parse', 'origin/main')
            assert journal.pending()['task'] == 'tasks/9-blocked.md'
            assert journal.attempt(old_attempt)['status'] == 'blocked'
            assert json.loads((repo / 'tasks/queue.json').read_text())['sections'][0]['tasks'][1]['hold'] == 'Preserve this human hold'
            response = post(f'/runs/{ident}/queue', 'Implement prerequisite 8, preserving the held task and its work.')
            assert response.status_code == 303, response.text
            next_id = response.headers['location'].split('/')[-1]
            units.append(journal.run(next_id)['unit'])
            observed(lambda: journal.run(next_id)['status'] in {'complete', 'failed'})
            assert journal.run(next_id)['status'] == 'complete', (controller.batch(next_id) / 'runner.log').read_text()
            observed(lambda: not restarted.current()['live'])
            assert journal.run(next_id)['parent_run_id'] == ident
            assert journal.run(next_id)['task'] == 'tasks/8-prerequisite.md'
            assert journal.attempts(1, next_id)[0]['commit_sha'] == git('rev-parse', 'origin/main')
            assert '**Status:** blocked' in (repo / 'tasks/9-blocked.md').read_text()
            assert not git('status', '--porcelain')
            pending_before_resume = journal.pending()
            # Interrupt the shipping App Server worker, then Continue its exact session.
            shutil.copyfile(Path(__file__).with_name('fixtures') / 'codex-session.py', binary / 'codex')
            (binary / 'settings.json').write_text('{}')
            response = post(f'/runs/{next_id}/instruction', 'Wait for my next direction.')
            stopped_id = response.headers['location'].split('/')[-1]
            units.append(journal.run(stopped_id)['unit'])
            observed(lambda: bool(controller.live_attempt(stopped_id)))
            source_attempt = journal.attempts(1, stopped_id)[0]
            controller.control(stopped_id, 'interrupt')
            observed(lambda: not controller.current()['live'])
            assert journal.run(stopped_id)['status'] == 'interrupted'
            assert journal.attempt(source_attempt['id'])['status'] == 'interrupted'
            assert (controller.attempt_path(source_attempt['id']) / 'interrupted.txt').exists()
            assert not controller.runner_busy()
            (binary / 'settings.json').write_text(json.dumps({'finish_immediately': True}))
            response = post(f'/runs/{stopped_id}/resume', 'Resume the same conversation context.')
            resumed_id = response.headers['location'].split('/')[-1]
            units.append(journal.run(resumed_id)['unit'])
            observed(lambda: journal.run(resumed_id)['status'] in {'blocked', 'failed'})
            observed(lambda: not controller.current()['live'])
            assert journal.run(resumed_id)['status'] == 'blocked', (controller.batch(resumed_id) / 'runner.log').read_text()
            assert journal.run(resumed_id)['resume_attempt_id'] == source_attempt['id']
            assert journal.attempts(1, resumed_id)[0]['thread_id'] == source_attempt['thread_id']
            requests = [json.loads(line) for line in (binary / 'requests.jsonl').read_text().splitlines()]
            assert [r['method'] for r in requests].count('thread/start') == 1
            assert [r['method'] for r in requests].count('thread/resume') == 1
            assert [r['method'] for r in requests].count('turn/interrupt') == 1
            assert journal.pending() == pending_before_resume
            assert journal.attempt(old_attempt)['status'] == 'blocked'
            assert '**Status:** blocked' in (repo / 'tasks/9-blocked.md').read_text()
            assert not git('status', '--porcelain')
    finally:
        units.extend(record['unit'] for record in journal.runs() if record['unit'] and record['unit'] not in units)
        for unit in units:
            subprocess.run(['systemctl', '--user', 'stop', unit], capture_output=True, timeout=10)
            state_after_stop = Systemd().inspect(unit).get('ActiveState')
            assert state_after_stop not in {'active', 'activating', 'deactivating'}
            if state_after_stop == 'failed':
                subprocess.run(['systemctl', '--user', 'reset-failed', unit], check=True, capture_output=True, timeout=10)
        assert not controller.runner_busy()
        shutil.rmtree(state)
