"""Explicit local host proof: real user systemd, disposable runner, no Codex/API.

Run separately: .venv/bin/python -B -m pytest -q runner-dashboard/tests/host_smoke.py
A missing user systemd session fails this gate rather than skipping it.
"""
import json
from pathlib import Path
import subprocess
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from runtime import Config, Controller, Systemd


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
            assert restarted.start('fixture-model', 'high', 1, 'tasks/1-host.md', 'Double tap') == ident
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
            assert Systemd().inspect(unit).get('ActiveState') not in {'active', 'activating', 'deactivating'}
