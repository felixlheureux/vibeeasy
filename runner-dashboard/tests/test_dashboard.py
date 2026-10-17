import fcntl
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import shutil
import signal
import sys
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from jinja2 import UndefinedError
from starlette.requests import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import create_app
from runtime import Config, Controller, Systemd, tail
from runner_journal import process_identity
import runner_queue
import tasks

spec = importlib.util.spec_from_file_location('runner', Path(__file__).resolve().parents[2] / 'scripts/vibeeasy-run.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class FakeSystemd:
    """Only the host process adapter is fake; HTTP, files and locks are real."""
    def __init__(self):
        self.units = {}
        self.launches = []
        self.interrupts = []
        self.uncertain = False

    def inspect(self, unit):
        return {'ActiveState': self.units.get(unit, 'inactive'), 'LoadState': 'loaded'}

    def launch(self, config, folder, request, lock_fd):
        self.launches.append(request)
        self.units[request['unit']] = 'active'
        if self.uncertain:
            raise subprocess.TimeoutExpired('systemd-run', 20)

    def interrupt(self, unit):
        self.interrupts.append(unit)


@pytest.fixture
def environment(tmp_path):
    repo = tmp_path / 'repo'
    (repo / 'tasks').mkdir(parents=True)
    (repo / 'tasks/README.md').write_text('# Queue\n\n| Task | Outcome |\n|---|---|\n| [9](9-first.md) | First |\n| [2](2-second.md) | Second |\n[9](9-first.md)\n')
    for name in ['9-first.md', '2-second.md']:
        (repo / 'tasks' / name).write_text(f'# Task {name}\n\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n\nSome work.\n')
    manifest = dict(version=1, context='', history='', held=[], sections=[dict(title='Work', context='', tasks=[dict(file='tasks/' + name, summary='Work', hold=None) for name in ['9-first.md', '2-second.md']])])
    (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
    (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
    subprocess.run(['git', 'init', '-b', 'main', str(repo)], check=True, capture_output=True)
    for key, value in [('user.name', 'Fixture'), ('user.email', 'fixture@example.invalid')]:
        subprocess.run(['git', '-C', str(repo), 'config', key, value], check=True)
    subprocess.run(['git', '-C', str(repo), 'add', '.'], check=True)
    subprocess.run(['git', '-C', str(repo), 'commit', '-m', 'fixture'], check=True, capture_output=True)
    subprocess.run(['git', '-C', str(repo), 'config', 'branch.main.remote', '.'], check=True)
    subprocess.run(['git', '-C', str(repo), 'config', 'branch.main.merge', 'refs/heads/main'], check=True)
    config = Config(repo, 'felix@example.com', 'https://codex-vm.example.ts.net', 'test-csrf-token', sys.executable, tmp_path / 'state')
    systemd = FakeSystemd()
    app = create_app(config, systemd)
    client = TestClient(app, base_url=config.origin, client=('127.0.0.1', 1234), headers={'Tailscale-User-Login': config.user}, follow_redirects=False)
    return SimpleNamespace(config=config, systemd=systemd, app=app, controller=app.state.controller, client=client)


def write(path, value):
    path.write_text(json.dumps(value))


def post(env, path='/start', **fields):
    response = env.client.post(path, data={'csrf': env.config.csrf, **fields}, headers={'Origin': env.config.origin})
    # Validation content is now a safe GET. Raw POST redirect behavior is checked
    # independently; these behavioral assertions inspect the resulting form.
    if response.status_code == 303 and '?draft=' in response.headers['location']:
        return env.client.get(response.headers['location'])
    return response


def launch(env, **kw):
    return env.controller.start('gpt-6-sol', 'high', 20, '', kw.get('notes', 'Inspect the diff first.'))


def attempt(env, ident, number=1, status='running'):
    folder = env.controller.batch(ident) / f'task-{number:03d}-fixture'
    folder.mkdir()
    env.controller.journal.begin_attempt(ident, '~'.join(folder.relative_to(env.config.state).parts), number,
                                         '' if env.controller.journal.run(ident)['kind'] == 'instruction' else 'tasks/9-first.md')
    if status != 'running':
        env.controller.journal.finish_attempt('~'.join(folder.relative_to(env.config.state).parts), status)
    return folder


def test_task_order_filter_and_safe_markdown(environment):
    env = environment
    assert [t['number'] for t in tasks.queue(env.config.repo)] == ['9', '2']
    assert len(tasks.queue(env.config.repo, 'second', 'planned')) == 1
    text = '<script>alert(1)</script> [bad](javascript:alert(1))'
    html = tasks.render(text)
    assert '<script>' not in html and 'href="javascript:' not in html
    assert env.client.get('/tasks').status_code == 200
    assert env.client.get('/tasks/9-first.md').status_code == 200


@pytest.mark.parametrize('headers,client_host', [({}, '127.0.0.1'), ({'Tailscale-User-Login': 'someone-else'}, '127.0.0.1'), ({'Tailscale-User-Login': 'felix@example.com'}, '100.64.0.10')])
def test_identity_and_proxy_peer_required(environment, headers, client_host):
    env = environment
    with TestClient(env.app, base_url=env.config.origin, client=(client_host, 123), headers=headers) as client:
        assert client.get('/').status_code == 403
        assert client.post('/start').status_code == 403


def test_host_origin_csrf_and_size(environment):
    env = environment
    assert env.client.get('/', headers={'Host': 'evil.example'}).status_code == 403
    assert env.client.post('/start', data={'csrf': env.config.csrf}).status_code == 403
    assert env.client.post('/start', headers={'Origin': 'https://evil.example'}, data={'csrf': env.config.csrf}).status_code == 403
    assert env.client.post('/start', headers={'Origin': env.config.origin}, data={'csrf': 'wrong'}).status_code == 403
    assert env.client.post('/start', headers={'Origin': env.config.origin}, content=b'x' * 65537).status_code == 413
    assert post(env, notes='x' * 16385).status_code == 400
    assert post(env, model='gpt; touch /tmp/no').status_code == 400
    assert post(env, limit='0').status_code == 400
    assert not env.systemd.launches


def test_double_start_is_rejected_and_notes_are_private(environment):
    env = environment
    first = post(env, model='gpt-6-sol', notes='Use this instruction.')
    second = post(env, notes='Should not replace the active note.')
    assert first.status_code == 303
    assert second.status_code == 400 and 'already active' in second.text
    assert len(env.systemd.launches) == 1
    ident = first.headers['location'].split('/')[-1]
    assert env.controller.journal.run(ident)['notes'] == 'Use this instruction.'
    assert env.controller.journal.run(ident)['reasoning'] == 'medium'
    assert env.controller.journal.run(ident)['limit'] == 20
    assert env.controller.journal.path.stat().st_mode & 0o777 == 0o600
    assert not (env.config.repo / 'instructions.txt').exists()
    assert env.client.get(first.headers['location']).status_code == 200


def test_controller_restart_and_uncertain_launch_do_not_duplicate(environment):
    env = environment
    env.systemd.uncertain = True
    with pytest.raises(RuntimeError, match='acknowledgement'):
        launch(env)
    restarted = Controller(env.config, env.systemd)
    current = restarted.current()
    assert current['live']
    with pytest.raises(ValueError, match='already active'):
        restarted.start('gpt-6-sol', 'high', 1, '', '')
    assert len(env.systemd.launches) == 1


def test_external_cli_lock_and_control_lock_block_start(environment):
    env = environment
    for filename in ['runner.lock', 'control.lock']:
        with (env.config.state / filename).open('a') as handle:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with pytest.raises(ValueError):
                launch(env)
    assert not env.systemd.launches


def test_stop_then_interrupt_targets_only_owned_unit(environment):
    env = environment
    ident = launch(env)
    assert post(env, f'/runs/{ident}/stop').status_code == 303
    assert env.controller.journal.run(ident)['stop_requested']
    assert env.systemd.interrupts == []
    assert post(env, f'/runs/{ident}/interrupt').status_code == 303
    assert env.systemd.interrupts == [env.systemd.launches[0]['unit']]
    env.systemd.units[env.systemd.launches[0]['unit']] = 'inactive'
    assert post(env, f'/runs/{ident}/interrupt').status_code == 400


def test_notes_are_pending_and_history_retains_exact_snapshot(environment):
    env = environment
    ident = launch(env, notes='First note')
    folder = attempt(env, ident)
    (folder / 'operator-instructions.txt').write_text('First note')
    assert post(env, f'/runs/{ident}/notes', notes='Second note').status_code == 303
    assert env.controller.journal.run(ident)['notes'] == 'Second note'
    assert (folder / 'operator-instructions.txt').read_text() == 'First note'
    env.systemd.units[env.systemd.launches[0]['unit']] = 'inactive'
    response = env.client.get('/?resume=' + ident)
    assert 'Second note' not in response.text
    assert 'First note' in env.client.get('/runs/' + ident).text
    assert 'Second note' not in env.client.get('/runs/' + ident).text
    assert env.controller.current()['status'] == 'interrupted'
    assert len(env.systemd.launches) == 1  # Read/reboot never replays a task.


def test_paths_symlinks_and_log_allowlist(environment, tmp_path):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    attempt_id = env.controller.attempt(folder)['id']
    secret = tmp_path / 'secret'
    secret.write_text('PRIVATE')
    (env.config.repo / 'tasks/3-escape.md').symlink_to(secret)
    with pytest.raises(ValueError):
        tasks.task_path(env.config.repo, '3-escape.md')
    with pytest.raises(ValueError):
        env.controller.attempt_path('../secret')
    (folder / 'prompt.txt').symlink_to(secret)
    assert env.client.get(f'/attempts/{attempt_id}/files/prompt.txt').status_code == 400
    assert env.client.get(f'/attempts/{attempt_id}/files/request.json').status_code == 400
    assert env.client.get('/runs/not-a-run').status_code == 400


def test_activity_is_escaped_bounded_and_result_is_not_verification(environment):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    events = [dict(type='item.completed', item=dict(type='agent_message', text='<img src=x onerror=alert(1)>')),
              dict(type='item.completed', item=dict(type='command_execution', command='echo test', aggregated_output='x' * 20000, exit_code=1))]
    (folder / 'events.jsonl').write_text('\n'.join(map(json.dumps, events)) + '\n')
    result = dict(status='complete', task_file='tasks/9-first.md', summary='Agent says done', checks=['fixture check'], commit_sha='a'*40)
    write(folder / 'result.json', result)
    data = env.controller.activity(folder)
    assert data['entries'][-1]['truncated']
    assert len(data['entries'][-1]['content']) == 12000
    response = env.client.get('/runs/' + ident + '?task=' + env.controller.attempt(folder)['id'])
    assert response.status_code == 200
    assert '<img src=x' not in response.text
    assert 'Publication verified' not in response.text
    assert 'Agent outcome: complete' in response.text
    assert "script-src 'self'" in response.headers['content-security-policy']
    assert response.headers['cache-control'] == 'no-store'
    (folder / 'result.json').write_text('{"status":')
    response = env.client.get('/runs/' + ident + '?task=' + env.controller.attempt(folder)['id'])
    assert response.status_code == 200
    assert 'Structured result is incomplete' in response.text
    (folder / 'events.jsonl').write_bytes(b'z' * (128 * 1024 + 1))
    assert tail(folder / 'events.jsonl')[2]


def test_legacy_logs_stay_unverified(environment):
    env = environment
    folder = env.config.state / 'task-001-old'
    folder.mkdir()
    write(folder / 'result.json', dict(task_file='tasks/9-first.md', status='complete'))
    env.controller.journal.import_legacy()
    row = env.controller.journal.attempts()[0]
    item = env.controller.attempt(env.controller.attempt_path(row['id']))
    assert item['status'] == 'unverified'
    assert item['model'] == item['reasoning'] == item['permissions'] == 'not recorded'
    run_id = env.controller.journal.attempt(item['id'])['run_id']
    assert '/runs/' + run_id in env.client.get('/history').text
    page = env.client.get('/runs/' + run_id)
    assert page.status_code == 200 and 'unverified' in page.text
    assert 'Not recorded' in page.text and 'Publication verified' not in page.text


@pytest.mark.asyncio
async def test_sse_emits_an_identified_snapshot(environment):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    (folder / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Working now'))) + '\n')
    route = next(r for r in env.app.routes if getattr(r, 'path', '') == '/runs/{ident}/events')
    async def receive():
        return {'type': 'http.request', 'body': b'', 'more_body': False}
    request = Request({'type': 'http', 'method': 'GET', 'path': '/', 'headers': [], 'query_string': b''}, receive)
    response = await route.endpoint(request, ident)
    event = await anext(response.body_iterator)
    assert event.startswith('id: batches~')
    assert 'Working now' in event and 'data:' in event
    env.controller.journal.finish_attempt('~'.join(folder.relative_to(env.config.state).parts), 'complete', commit_sha='a' * 40)
    next_folder = attempt(env, ident, number=2)
    (next_folder / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Next task now'))) + '\n')
    next_event = await anext(response.body_iterator)
    assert 'task-002-fixture' in next_event and 'Next task now' in next_event
    await response.body_iterator.aclose()


def test_systemd_adapter_uses_argv_not_a_shell(environment, monkeypatch):
    env = environment
    ident = launch(env)
    folder = env.controller.batch(ident)
    calls = []
    def run(command, **kwargs):
        calls.append((command, kwargs))
        return SimpleNamespace(returncode=0)
    monkeypatch.setattr(subprocess, 'run', run)
    with (env.config.state / 'control.lock').open('a') as handle:
        Systemd().launch(env.config, folder, env.systemd.launches[0], handle.fileno())
    command, kwargs = calls[0]
    assert command[0] == 'systemd-run'
    assert '--property=Restart=no' in command
    assert '--run-id' in command
    assert '--instructions-file' not in command
    assert 'shell' not in kwargs
    assert kwargs['pass_fds']


def test_operator_precedence_and_utf8_limit(tmp_path):
    note = 'Use the current diff. This replaces the default task selection.'
    prompt = runner.compose_prompt('Next eligible task', 'main', tmp_path, note)
    assert prompt.endswith(note + '\n')
    assert 'supersede' in prompt
    assert 'git diff --cached' in prompt and 'untracked files' in prompt
    assert 'structured-result/completion checks still apply' in prompt
    path = tmp_path / 'note.txt'
    path.write_text('é' * 8193)
    with pytest.raises(ValueError, match='16 KiB'):
        runner.operator_instructions(path=path)
    path.write_text(' latest note ')
    assert runner.operator_instructions(path=path) == 'latest note'


def test_runner_reads_notes_fresh_and_advances_only_after_verification(environment, monkeypatch):
    env = environment
    ident = launch(env, notes='First note')
    args = SimpleNamespace(run_id=ident, task=None, max_tasks=2, model='fixture-model', reasoning_effort='medium', instructions=None, instructions_file=None)
    monkeypatch.setattr(runner, 'preflight', lambda *a, **kw: ('main', 'origin/main'))
    monkeypatch.setattr(runner, 'git', lambda *a: '')
    verified = []
    monkeypatch.setattr(runner, 'verify_delivery', lambda *a, **kw: verified.append(a[1]['task_file']))
    monkeypatch.setattr(runner, 'run_checks', lambda *a: (True, 'fixture-digest'))
    monkeypatch.setattr(runner, 'candidate_digest', lambda *a: 'fixture-digest')
    monkeypatch.setattr(runner, 'plan_for', lambda *a: [])
    monkeypatch.setattr(runner, 'metadata_closeout', lambda *a: (True, 'passed'))
    prompts = []
    def execute(repo, folder, prompt, *unused):
        row = env.controller.journal.attempt('~'.join(folder.relative_to(env.config.state).parts))
        if 'This is a fresh execution run' in prompt:
            assert env.controller.journal.run(ident)['completed'] == len(prompts)
            prompts.append(prompt)
            env.controller.journal.update_run(ident, notes='Second note')
            status = 'ready_for_validation'
        elif 'Update the exact task completion evidence' in prompt:
            path = env.config.repo / row['task']
            path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete'))
            manifest = json.loads((repo / 'tasks/queue.json').read_text())
            for section in manifest['sections']:
                section['tasks'] = [item for item in section['tasks'] if item['file'] != row['task']]
            write(repo / 'tasks/queue.json', manifest)
            (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
            status = 'ready_for_delivery'
        else:
            status = 'complete'
        return dict(status=status, task_file=row['task'], summary='fixture', commit_sha='a'*40, checks=['fixture'], local_checks_passed=False, next_action='')
    monkeypatch.setattr(runner, 'execute', execute)
    assert runner.run_queue(args, env.config.repo, env.config.state) == 0
    assert 'First note\n' in prompts[0] and 'Second note\n' in prompts[1]
    assert verified == ['tasks/9-first.md', 'tasks/2-second.md']
    assert env.controller.journal.run(ident)['completed'] == 2
    assert all(row['status'] == 'complete' for row in env.controller.journal.attempts())


def test_runner_explicit_task_validation_records_failed_attempt(environment, monkeypatch):
    env = environment
    ident = launch(env)
    args = SimpleNamespace(run_id=ident, task=None, max_tasks=1, model='fixture-model', reasoning_effort='high', instructions=None, instructions_file=None)
    monkeypatch.setattr(runner, 'preflight', lambda *a, **kw: ('main', 'origin/main'))
    monkeypatch.setattr(runner, 'execute', lambda *a: dict(status='complete', task_file='tasks/2-second.md', summary='fixture', checks=[], local_checks_passed=True, commit_sha='a'*40, next_action=''))
    with pytest.raises(RuntimeError, match='different task'):
        runner.run_queue(args, env.config.repo, env.config.state)
    assert env.controller.journal.attempts()[0]['status'] == 'failed'
    assert env.controller.journal.pending()['task'] == 'tasks/9-first.md'


def test_installer_renders_a_valid_private_user_service(tmp_path):
    source = (Path(__file__).resolve().parents[1] / 'install.sh').read_text().split("<<'PY'\n", 1)[1].split('\nPY\n', 1)[0]
    repo = tmp_path / 'checkout with spaces'
    binary = repo / 'runner-dashboard/.venv/bin/python'
    binary.parent.mkdir(parents=True)
    binary.symlink_to(sys.executable)
    status = tmp_path / 'tailscale.json'
    status.write_text(json.dumps({'BackendState': 'Running', 'Self': {'DNSName': 'codex-vm.test.ts.net.', 'UserID': 77}, 'User': {'77': {'LoginName': 'owner@example.com'}}}))
    env = {**os.environ, 'HOME': str(tmp_path)}
    subprocess.run([sys.executable, '-', str(repo), 'felix@example.com', str(status), os.environ['PATH']], input=source, text=True, env=env, check=True, capture_output=True)
    config = tmp_path / '.config/vibeeasy-dashboard/config.json'
    value = json.loads(config.read_text())
    assert config.stat().st_mode & 0o777 == 0o600
    assert value['origin'] == 'https://codex-vm.test.ts.net'
    assert len(value['csrf']) == 64
    subprocess.run([sys.executable, '-', str(repo), '', str(status), os.environ['PATH']], input=source, text=True, env=env, check=True, capture_output=True)
    assert json.loads(config.read_text())['user'] == 'felix@example.com'  # Preserve explicit login on update.
    config.unlink()
    subprocess.run([sys.executable, '-', str(repo), '', str(status), os.environ['PATH']], input=source, text=True, env=env, check=True, capture_output=True)
    assert json.loads(config.read_text())['user'] == 'owner@example.com'
    unit = tmp_path / '.config/systemd/user/vibeeasy-dashboard.service'
    assert 'Restart=on-failure' in unit.read_text()
    if shutil.which('systemd-analyze'):
        check = subprocess.run(['systemd-analyze', 'verify', str(unit)], capture_output=True, text=True)
        assert check.returncode == 0, check.stderr


def test_startup_failures_remain_in_run_history(environment):
    env = environment
    ident = launch(env)
    unit = env.systemd.launches[0]['unit']
    env.systemd.units[unit] = 'inactive'
    env.controller.journal.update_run(ident, status='failed', message='Preflight failed')
    assert env.controller.journal.attempts() == []
    assert env.controller.batches()[0]['status'] == 'failed'
    response = env.client.get('/history')
    assert response.status_code == 200 and ident[:8] in response.text
    assert 'failed' in response.text


def test_real_cli_events_update_exact_task_and_keep_emitted_output(environment, tmp_path, monkeypatch):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    binary = tmp_path / 'bin'
    binary.mkdir()
    fake = binary / 'codex'
    fake.write_text('''#!/usr/bin/env python3
import json, sys

def emit(value): print(json.dumps(value), flush=True)
for line in sys.stdin:
 request=json.loads(line); method=request['method']; ident=request.get('id')
 if ident is None: continue
 result={}
 if method=='thread/start': result={'thread':{'id':'fixture-thread'}}
 if method=='turn/start': result={'turn':{'id':'fixture-turn'}}
 emit({'id':ident,'result':result})
 if method=='turn/start':
  emit({'method':'item/completed','params':{'threadId':'fixture-thread','item':{'type':'commandExecution','id':'cmd','command':'cat tasks/2-second.md','exitCode':0,'aggregatedOutput':'read a reference'}}})
  emit({'method':'item/completed','params':{'threadId':'fixture-thread','item':{'type':'agentMessage','id':'comment','phase':'commentary','text':'TASK_SELECTED: tasks/9-first.md'}}})
  value=dict(status='blocked',task_file='tasks/9-first.md',summary='fixture',commit_sha='',local_checks_passed=False,checks=[],next_action='fixture')
  emit({'method':'item/completed','params':{'threadId':'fixture-thread','item':{'type':'agentMessage','id':'final','phase':'final_answer','text':json.dumps(value)}}})
  emit({'method':'turn/completed','params':{'threadId':'fixture-thread','turn':{'id':'fixture-turn','status':'completed'}}})
  print('diagnostic fixture',file=sys.stderr,flush=True)
''')
    fake.chmod(0o755)
    monkeypatch.setenv('PATH', str(binary) + os.pathsep + os.environ['PATH'])
    result = runner.execute(env.config.repo, folder, 'Operator instruction fixture', 'fixture-model', reasoning='medium')
    assert result['status'] == 'blocked'
    assert env.controller.journal.attempt('~'.join(folder.relative_to(env.config.state).parts))['task'] == 'tasks/9-first.md'
    assert not (folder / 'display.json').exists()
    assert 'read a reference' in (folder / 'events.jsonl').read_text()
    assert env.controller.journal.attempt('~'.join(folder.relative_to(env.config.state).parts))['thread_id'] == 'fixture-thread'
    assert 'diagnostic fixture' in (folder / 'stderr.log').read_text()
    assert (folder / 'prompt.txt').read_text() == 'Operator instruction fixture'


def test_preview_reads_refuse_symlinks_and_nonregular_files(environment, tmp_path):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    attempt_id = env.controller.attempt(folder)['id']
    secret = tmp_path / 'private.txt'
    secret.write_text('MUST_NOT_RENDER')
    for filename in ['events.jsonl', 'stderr.log']:
        path = folder / filename
        path.unlink(missing_ok=True)
        path.symlink_to(secret)
        response = env.client.get('/runs/' + ident + '?task=' + attempt_id)
        assert response.status_code == 400
        assert 'MUST_NOT_RENDER' not in response.text
        path.unlink()
    os.mkfifo(folder / 'events.jsonl')
    assert env.client.get('/runs/' + ident + '?task=' + attempt_id).status_code == 400
    (folder / 'operator-instructions.txt').symlink_to(secret)
    assert env.client.get(f'/attempts/{attempt_id}/files/operator-instructions.txt').status_code == 400
    alias = 'a' * 32
    (env.config.state / 'batches' / alias).symlink_to(folder, target_is_directory=True)
    assert env.client.get('/runs/' + alias).status_code == 400
    (env.config.state / 'task-alias').symlink_to(folder, target_is_directory=True)
    assert env.client.get('/attempts/task-alias/files/events.jsonl').status_code == 400


def test_malformed_event_fields_and_result_fields_keep_the_view_available(environment):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    events = [None, [], {'type': 'item.completed', 'item': []},
              {'type': 'item.completed', 'item': {'type': 'agent_message', 'text': {'bad': True}}},
              {'type': 'item.completed', 'item': {'type': 'command_execution', 'command': 'ls', 'aggregated_output': None}},
              {'type': 'item.completed', 'item': {'type': 'file_change', 'changes': None}},
              {'type': 'item.completed', 'item': {'type': 'file_change', 'changes': [None, {'path': []}]}},
              {'type': 'item.completed', 'item': {'type': 'agent_message', 'text': 'Still readable'}}]
    (folder / 'events.jsonl').write_text('\n'.join(map(json.dumps, events)) + '\n')
    for result in [{'checks': 123}, {'summary': []}, {'commit_sha': None}]:
        write(folder / 'result.json', result)
        response = env.client.get('/runs/' + ident + '?task=' + env.controller.attempt(folder)['id'])
        assert response.status_code == 200
        assert 'Still readable' in response.text
        assert 'Structured result is incomplete' in response.text


def test_queue_does_not_retain_full_task_documents(environment):
    assert all('text' not in task for task in tasks.queue(environment.config.repo))


def test_dead_cli_attempt_is_interrupted_not_running(environment):
    env = environment
    run = env.controller.journal.create_run('fixture', 'high', 1, 'tasks/9-first.md', '')
    folder = env.config.state / 'batches' / run['id'] / 'task-old-cli'
    folder.mkdir(parents=True)
    env.controller.journal.begin_attempt(run['id'], '~'.join(folder.relative_to(env.config.state).parts), 1, 'tasks/9-first.md')
    env.controller.journal.update_run(run['id'], status='running', pid=os.getpid(), process_identity=process_identity())
    with (env.config.state / 'runner.lock').open('a') as handle:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        assert env.controller.attempt(folder)['status'] == 'running'
    env.controller.journal.update_run(run['id'], pid=None, process_identity=None)
    assert env.controller.attempt(folder)['status'] == 'interrupted'
    assert env.controller.journal.attempt('~'.join(folder.relative_to(env.config.state).parts))['status'] == 'interrupted'



@pytest.mark.asyncio
async def test_sse_refreshes_when_only_verification_evidence_changes(environment):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident, status='failed')
    route = next(r for r in env.app.routes if getattr(r, 'path', '') == '/runs/{ident}/events')
    async def receive():
        return {'type': 'http.request', 'body': b'', 'more_body': False}
    request = Request({'type': 'http', 'method': 'GET', 'path': '/', 'headers': [], 'query_string': b''}, receive)
    response = await route.endpoint(request, ident)
    await anext(response.body_iterator)
    env.controller.journal.finish_attempt('~'.join(folder.relative_to(env.config.state).parts), 'failed', 'Publication rejected')
    event = await anext(response.body_iterator)
    assert 'Publication rejected' in event
    await response.body_iterator.aclose()


def test_assignment_is_visible_before_any_agent_event_and_cannot_be_skipped(environment):
    env = environment
    response = post(env, notes='Keep this task')
    assert response.status_code == 303
    ident = response.headers['location'].split('/')[-1]
    assert 'tasks/9-first.md' in env.client.get(response.headers['location']).text
    assert not env.controller.journal.attempts()
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    task = env.config.repo / 'tasks/9-first.md'
    task.write_text(task.read_text().replace('planned', 'complete'))
    response = post(env, task='tasks/2-second.md')
    assert response.status_code == 303
    recovery = env.controller.journal.latest()
    assert recovery['kind'] == 'instruction' and 'must be continued' in recovery['recovery_reason']
    env.systemd.units[recovery['unit']] = 'inactive'
    env.controller.journal.update_run(recovery['id'], status='no_work')
    resumed = env.client.get('/?resume=' + ident)
    assert 'Keep this task' not in resumed.text
    response = post(env, notes='Keep this task')
    new_ident = response.headers['location'].split('/')[-1]
    assert env.controller.journal.run(new_ident)['task'] == 'tasks/9-first.md'


def test_unassigned_dirty_work_starts_recovery_without_assigning_the_diff(environment):
    env = environment
    (env.config.repo / 'unassigned.txt').write_text('Preserve this work')
    response = post(env)
    assert response.status_code == 303
    assert env.controller.journal.latest()['kind'] == 'instruction'
    assert 'Unassigned Git work' in env.controller.journal.latest()['recovery_reason']
    assert len(env.systemd.launches) == 1
    assert (env.config.repo / 'unassigned.txt').read_text() == 'Preserve this work'


def test_blocked_run_continues_with_new_prompt_through_cli_admission(environment, monkeypatch):
    env = environment
    ident = launch(env, notes='Original instructions')
    folder = attempt(env, ident, status='blocked')
    env.controller.journal.update_run(ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    task = env.config.repo / 'tasks/9-first.md'
    task.write_text(task.read_text().replace('planned', 'blocked'))
    response = post(env, f'/runs/{ident}/notes', notes='Saved after stopping')
    assert response.status_code == 303
    assert env.controller.journal.run(ident)['notes'] == 'Saved after stopping'
    response = post(env, f'/runs/{ident}/resume', notes='Resolve the blocker using this direction')
    assert response.status_code == 303
    next_id = response.headers['location'].split('/')[-1]
    saved = env.controller.journal.run(next_id)
    assert saved['task'] == 'tasks/9-first.md'
    assert saved['notes'] == 'Resolve the blocker using this direction'
    assert env.controller.journal.attempt('~'.join(folder.relative_to(env.config.state).parts))['instructions'] == 'Original instructions'
    prompts = []
    def execute(repo, attempt_folder, prompt, *args):
        prompts.append(prompt)
        assert (attempt_folder / 'operator-instructions.txt').read_text() == saved['notes']
        return dict(status='blocked', task_file=saved['task'], summary='Still needs work', next_action='Inspect', checks=[])
    monkeypatch.setattr(runner, 'execute', execute)
    args = SimpleNamespace(run_id=next_id, task=None, instructions=None, instructions_file=None)
    assert runner.run_queue(args, env.config.repo, env.config.state) == 2
    assert len(prompts) == 1 and saved['notes'] in prompts[0]
    assert env.controller.journal.run(next_id)['status'] == 'blocked'
    assert post(env, f'/runs/{ident}/resume', notes='Stale page').status_code == 400
    assert post(env, f'/runs/{ident}/notes', notes='Stale page').status_code == 400
    assert len(env.systemd.launches) == 2


@pytest.mark.parametrize('transport', ['cli', 'web'])
def test_manual_start_retries_first_blocked_task_without_a_saved_assignment(environment, monkeypatch, transport):
    env = environment
    task = env.config.repo / 'tasks/9-first.md'
    task.write_text(task.read_text().replace('planned', 'blocked'))
    (env.config.repo / 'tasks/README.md').write_text(runner_queue.render(env.config.repo))
    subprocess.run(['git', '-C', str(env.config.repo), 'add', '.'], check=True)
    subprocess.run(['git', '-C', str(env.config.repo), 'commit', '-m', 'record blocker'], check=True, capture_output=True)
    assert env.controller.next_task()['ready']
    assert not env.controller.journal.pending()
    if transport == 'cli':
        args = SimpleNamespace(run_id=None, task=None, instructions='Try again with this direction', instructions_file=None,
                               model='fixture', reasoning_effort='high', max_tasks=1)
        monkeypatch.setattr(runner, 'execute', lambda *a: dict(status='blocked', task_file='tasks/9-first.md',
                                                            summary='Fixture', next_action='Inspect', checks=[]))
        assert runner.run_queue(args, env.config.repo, env.config.state) == 2
    else:
        response = post(env, notes='Try again with this direction')
        assert response.status_code == 303
    saved = env.controller.journal.latest()
    assert saved['task'] == 'tasks/9-first.md'
    assert saved['notes'] == 'Try again with this direction'


def test_continue_refuses_live_run_and_stopped_notes_keep_byte_bound(environment):
    env = environment
    ident = launch(env)
    assert post(env, f'/runs/{ident}/resume', notes='Do not duplicate').status_code == 400
    assert len(env.systemd.launches) == 1
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    assert post(env, f'/runs/{ident}/notes', notes='é' * 8193).status_code == 400
    assert post(env, f'/runs/{ident}/resume', notes='é' * 8193).status_code == 400
    assert len(env.systemd.launches) == 1


def test_start_rejection_preserves_prompt_and_settings_and_guards_old_settings_form(environment):
    env = environment
    path = env.config.repo / 'tasks/queue.json'
    manifest = json.loads(path.read_text())
    manifest['sections'][0]['tasks'][0]['hold'] = 'Wait for review'
    path.write_text(json.dumps(manifest))
    response = post(env, task='tasks/9-first.md', model='chosen model!', reasoning='medium', limit='3', notes='<Keep my prompt>')
    assert response.status_code == 400
    assert '&lt;Keep my prompt&gt;' in response.text
    assert 'value="chosen model!"' in response.text
    assert 'value="3"' in response.text
    assert 'Enter a model ID' in response.text
    manifest['sections'][0]['tasks'][0]['hold'] = None
    path.write_text(json.dumps(manifest))
    ident = launch(env)
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    new_id = launch(env)
    response = post(env, resume=ident, notes='Old settings form')
    assert response.status_code == 400 and 'newer run' in response.text
    assert env.controller.journal.latest()['id'] == new_id
    assert len(env.systemd.launches) == 2


def test_browser_stopped_recovery_preserves_prompt_and_task_list_layout(environment):
    import socket
    import threading
    import uvicorn

    env = environment
    ident, active_aid, active_folder = active_session(env)
    (active_folder / 'prompt.txt').write_text('Disposable browser prompt')
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        env.config.origin = f'http://127.0.0.1:{listener.getsockname()[1]}'

        log_serial = 0
        @env.app.post('/fixture/validation-phase')
        def validation_phase(request: Request):
            phase = request.query_params.get('phase')
            if phase not in {'validating', 'repairing', 'closing', 'implementing'}:
                raise ValueError('Invalid fixture phase')
            journal = env.controller.journal
            if phase == 'validating':
                journal.bind_validation(active_aid, [{'id': 'complete', 'argv': ['corepack', 'pnpm', 'check']}], 'fixture')
                (active_folder / 'validation-complete.log').write_text('Fixture validation log')
                journal.update_check(active_aid, 'complete', status='running', started_at=1.0, log_path='validation-complete.log')
            elif phase == 'repairing':
                journal.update_check(active_aid, 'complete', status='failed', exit_code=1, finished_at=2.0)
            journal.set_phase(active_aid, phase)
            return {'phase': phase}

        @env.app.post('/fixture/events')
        def log_events(request: Request):
            nonlocal log_serial
            log_serial += 1
            content = (f'Reading message {log_serial}\n'
                       '<img src=x onerror="document.body.dataset.unsafeLog=1">\n'
                       + '\n'.join(f'Line {i}: Read this message without live activity moving it.' for i in range(120)))
            events = [dict(type='item.completed', item=dict(type='agent_message', text=content)),
                      dict(type='item.completed', item=dict(type='command_execution', command=f'fixture command {log_serial}',
                           aggregated_output='x' * 13000 + '\nCommand output to read separately.', exit_code=0))]
            if request.state.form.get('rollout'):
                events.extend(dict(type='item.completed', item=dict(type='agent_message', text=f'Later activity {i}')) for i in range(45))
            with (active_folder / 'events.jsonl').open('a') as output:
                for event in events:
                    output.write(json.dumps(event) + '\n')
            return {'serial': log_serial}

        @env.app.post('/fixture/ack')
        def acknowledge():
            message = env.controller.journal.claim_message(active_aid)
            env.controller.journal.settle_message(message['id'], 'accepted', 'Fixture peer accepted the message.')
            return {'status': 'accepted'}

        @env.app.post('/fixture/finish')
        def finish():
            (env.controller.batch(ident) / 'runner.log').write_text('Disposable runner diagnostics')
            env.controller.journal.finish_attempt(active_aid, 'blocked')
            env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
            env.controller.journal.update_run(ident, status='blocked')
            task = env.config.repo / 'tasks/9-first.md'
            task.write_text(task.read_text().replace('planned', 'blocked'))
            path = env.config.repo / 'tasks/queue.json'
            manifest = json.loads(path.read_text())
            manifest['sections'][0]['tasks'][0]['hold'] = 'Needs a scoped redesign decision'
            path.write_text(json.dumps(manifest))
            return {'status': 'blocked'}

        @env.app.post('/fixture/continued-events')
        def continued_events():
            current = env.controller.journal.latest()
            folder = env.controller.batch(current['id']) / 'task-001-continued'
            folder.mkdir()
            aid = '~'.join(folder.relative_to(env.config.state).parts)
            env.controller.journal.begin_attempt(current['id'], aid, 1, '')
            env.controller.journal.bind_session(aid, 'recorded-thread', 'continued-turn')
            (folder / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(
                type='agent_message', text='Continued live update'))) + '\n')
            return {'status': 'working'}

        @env.app.post('/fixture/replan')
        def replan():
            current = env.controller.journal.latest()
            env.systemd.units[current['unit']] = 'inactive'
            env.controller.journal.update_run(current['id'], status='no_work')
            (env.config.repo / 'tasks/8-prerequisite.md').write_text('# Prerequisite\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
            path = env.config.repo / 'tasks/queue.json'
            manifest = json.loads(path.read_text())
            manifest['sections'][0]['tasks'].insert(0, dict(file='tasks/8-prerequisite.md', summary='Prerequisite', hold=None))
            path.write_text(json.dumps(manifest))
            return {'status': 'replanned'}

        server = uvicorn.Server(uvicorn.Config(env.app, log_level='error'))
        thread = threading.Thread(target=server.run, kwargs={'sockets': [listener]}, daemon=True)
        thread.start()
        try:
            subprocess.run(['node', str(Path(__file__).with_name('browser-check.mjs')), env.config.origin, ident],
                           check=True, timeout=60)
            latest = env.controller.journal.latest()
            assert latest['id'] != ident
            assert latest['kind'] == 'task' and latest['task'] == 'tasks/8-prerequisite.md'
            assert env.controller.journal.run(ident)['status'] == 'blocked'
            assert latest['notes'] == 'Implement prerequisite 8 and preserve the held task.'
            assert latest['limit'] == 3 and latest['explicit_task'] == ''
            assert env.systemd.launches[1]['resume_attempt_id'] == active_aid
            assert len(env.systemd.launches) == 3
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            assert not thread.is_alive()


def test_waiting_reason_comes_from_manifest_hold(environment):
    env = environment
    path = env.config.repo / 'tasks/queue.json'
    manifest = json.loads(path.read_text())
    manifest['sections'][0]['tasks'][0]['hold'] = 'Wait for explicit human review'
    path.write_text(json.dumps(manifest))
    response = env.client.get('/')
    assert response.status_code == 200
    assert 'Wait for explicit human review' in response.text
    assert 'tasks/9-first.md' in response.text
    assert post(env, task='tasks/9-first.md').status_code == 303
    assert env.controller.journal.latest()['kind'] == 'instruction'
    assert 'Wait for explicit human review' in env.controller.journal.latest()['recovery_reason']


def test_late_launch_cannot_reopen_or_downgrade_a_verified_run(environment, monkeypatch):
    env = environment
    ident = launch(env)
    env.controller.journal.update_run(ident, status='complete')
    newer = env.controller.journal.create_run('fixture', 'high', 1, 'tasks/2-second.md', '')
    args = SimpleNamespace(run_id=ident, task=None, instructions=None, instructions_file=None)
    monkeypatch.setattr(runner, 'preflight', lambda *a, **kw: ('main', 'origin/main'))
    with pytest.raises(RuntimeError, match='already started'):
        runner.run_queue(args, env.config.repo, env.config.state)
    assert env.controller.journal.run(ident)['status'] == 'complete'
    assert env.controller.journal.latest()['id'] == newer['id']


@pytest.mark.parametrize('blocker', ['hold', 'dependency', 'malformed_queue', 'missing_task', 'metadata'])
def test_instruction_run_reaches_agent_despite_task_admission_blockers(environment, monkeypatch, blocker):
    env = environment
    ident = launch(env, notes='Original task instructions')
    folder = attempt(env, ident, status='blocked')
    env.controller.journal.update_run(ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    task = env.config.repo / 'tasks/9-first.md'
    manifest_path = env.config.repo / 'tasks/queue.json'
    if blocker == 'hold':
        manifest = json.loads(manifest_path.read_text())
        manifest['sections'][0]['tasks'][0]['hold'] = 'Owner must authorize this scope'
        manifest_path.write_text(json.dumps(manifest))
    elif blocker == 'dependency':
        (env.config.repo / 'tasks/8-prerequisite.md').write_text('# Task 8\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
        task.write_text(task.read_text().replace('**Depends on:** none', '**Depends on:** [8](8-prerequisite.md)'))
    elif blocker == 'malformed_queue':
        manifest_path.write_text('{unfinished edit')
    elif blocker == 'missing_task':
        task.unlink()
    else:
        task.write_text(task.read_text().replace('**Status:** planned', '**Status:** awaiting_review'))
    note = '<Inspect and repair this blocker; preserve the unfinished diff.>'
    response = post(env, f'/runs/{ident}/resume', notes=note)
    assert response.status_code == 303
    next_id = response.headers['location'].split('/')[-1]
    saved = env.controller.journal.run(next_id)
    assert saved['kind'] == 'instruction' and saved['limit'] == 1 and saved['task'] == ''
    assert saved['recovery_reason']
    assert saved['parent_run_id'] == ident
    prompts = []
    def execute(repo, attempt_folder, prompt, *unused):
        prompts.append(prompt)
        assert (attempt_folder / 'operator-instructions.txt').read_text() == note
        return dict(status='no_work', task_file='', summary='Inspected; decision recorded in report', next_action='Choose next action', checks=[])
    monkeypatch.setattr(runner, 'execute', execute)
    assert runner.run_queue(SimpleNamespace(run_id=next_id, task=None, instructions=None, instructions_file=None), env.config.repo, env.config.state) == 0
    assert len(prompts) == 1 and prompts[0].endswith(note + '\n')
    assert 'independent of task queue admission' in prompts[0]
    assert 'tasks/9-first.md' in prompts[0]
    assert env.controller.journal.pending()['task'] == 'tasks/9-first.md'
    assert env.controller.journal.attempt('~'.join(folder.relative_to(env.config.state).parts))['instructions'] == 'Original task instructions'
    assert 'Instruction run' in env.client.get('/history').text


def test_instruction_run_preserves_unassigned_work_and_requires_an_explicit_prompt(environment, monkeypatch):
    env = environment
    (env.config.repo / 'unfinished.txt').write_text('Do not lose this')
    assert post(env, mode='instruction', notes=' ').status_code == 400
    assert not env.systemd.launches
    response = post(env, mode='instruction', limit='20', task='not-a-task', notes='Inspect the unfinished work')
    assert response.status_code == 303
    ident = env.controller.journal.latest()['id']
    assert env.controller.journal.latest()['limit'] == 1
    assert post(env, mode='instruction', notes='Do not duplicate').status_code == 400
    assert len(env.systemd.launches) == 1
    assert (env.config.repo / 'unfinished.txt').read_text() == 'Do not lose this'
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    env.controller.journal.update_run(ident, status='stopped')
    assert post(env, mode='instruction', notes='é' * 8193).status_code == 400


def test_instruction_completion_verifies_real_git_and_preserves_pending_task_then_queue_handoff(environment, monkeypatch, tmp_path):
    env = environment
    ident = launch(env)
    attempt(env, ident, status='blocked')
    env.controller.journal.update_run(ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    remote = tmp_path / 'remote.git'
    subprocess.run(['git', 'init', '--bare', str(remote)], check=True, capture_output=True)
    def git(*args):
        return subprocess.check_output(['git', '-C', str(env.config.repo), *args], text=True).strip()
    git('remote', 'add', 'origin', str(remote))
    git('push', '-u', 'origin', 'main')
    response = post(env, f'/runs/{ident}/instruction', notes='Split the prerequisite, preserve 9 as unfinished, commit the plan.')
    next_id = response.headers['location'].split('/')[-1]
    def execute(repo, folder, prompt, *unused):
        (repo / 'tasks/8-prerequisite.md').write_text('# Task 8\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
        manifest = json.loads((repo / 'tasks/queue.json').read_text())
        manifest['sections'][0]['tasks'].insert(0, dict(file='tasks/8-prerequisite.md', summary='Prerequisite', hold=None))
        (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
        task = repo / 'tasks/9-first.md'
        task.write_text(task.read_text().replace('**Depends on:** none', '**Depends on:** [8](8-prerequisite.md)'))
        (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
        git('add', '.')
        git('commit', '-m', 'Split prerequisite before task 9')
        git('push')
        return dict(status='complete', task_file='', summary='Plan updated', next_action='', checks=['queue check'],
                    local_checks_passed=True, commit_sha=git('rev-parse', 'HEAD'))
    monkeypatch.setattr(runner, 'execute', execute)
    assert runner.run_queue(SimpleNamespace(run_id=next_id, task=None, instructions=None, instructions_file=None), env.config.repo, env.config.state) == 0
    assert env.controller.journal.run(next_id)['status'] == 'complete'
    assert env.controller.journal.pending()['task'] == 'tasks/9-first.md'
    assert runner_queue.metadata(env.config.repo, 'tasks/9-first.md')['status'] == 'planned'
    env.systemd.units[env.controller.journal.run(next_id)['unit']] = 'inactive'
    response = post(env, f'/runs/{next_id}/queue', notes='')
    assert response.status_code == 303
    newest = env.controller.journal.latest()
    assert newest['task'] == 'tasks/8-prerequisite.md' and newest['parent_run_id'] == next_id
    assert env.controller.journal.run(ident)['status'] == 'blocked'


def test_instruction_cli_does_not_need_a_valid_queue_or_existing_upstream(environment, monkeypatch):
    env = environment
    (env.config.repo / 'tasks/queue.json').unlink()
    subprocess.run(['git', '-C', str(env.config.repo), 'branch', '--unset-upstream'], check=True)
    prompts = []
    def execute(repo, folder, prompt, *unused):
        prompts.append(prompt)
        return dict(status='no_work', task_file='', summary='Inspected local state', next_action='', checks=[])
    monkeypatch.setattr(runner, 'execute', execute)
    args = SimpleNamespace(run_id=None, mode='instruction', task=None, instructions='Inspect the queue and Git configuration',
                           instructions_file=None, model='fixture', reasoning_effort='high', max_tasks=1)
    assert runner.run_queue(args, env.config.repo, env.config.state) == 0
    assert len(prompts) == 1 and env.controller.journal.latest()['kind'] == 'instruction'


def test_existing_journal_upgrade_preserves_task_assignment_and_instruction_snapshots(environment):
    from runner_journal import Journal
    env = environment
    ident = launch(env)
    folder = attempt(env, ident, status='blocked')
    with env.controller.journal.connect() as db:
        db.execute('ALTER TABLE runs DROP COLUMN kind')
        db.execute('ALTER TABLE runs DROP COLUMN parent_run_id')
        db.execute('PRAGMA user_version=1')
    restarted = Journal(env.config.state)
    assert restarted.run(ident)['kind'] == 'task'
    assert restarted.pending()['task'] == 'tasks/9-first.md'
    assert restarted.attempt('~'.join(folder.relative_to(env.config.state).parts))['instructions'] == 'Inspect the diff first.'
    with restarted.connect() as db:
        assert db.execute('PRAGMA user_version').fetchone()[0] == 4


def test_cli_launches_instruction_work_before_task_specific_docker_setup(environment, monkeypatch, tmp_path):
    env = environment
    (env.config.repo / 'AGENTS.md').write_text('# Instructions\n')
    (env.config.repo / 'tasks/queue.json').unlink()
    monkeypatch.setattr(sys, 'argv', ['vibeeasy-run', '--repo', str(env.config.repo), '--mode', 'instruction',
                                    '--instructions', 'Inspect and start configured Docker if needed.'])
    monkeypatch.setattr(os, 'geteuid', lambda: 1000)
    monkeypatch.setattr(Path, 'home', lambda: tmp_path)
    monkeypatch.setattr(runner.shutil, 'which', lambda program: '/fixture/' + program if program in {'git', 'codex'} else None)
    commands, launches = [], []
    monkeypatch.setattr(runner.subprocess, 'run', lambda command, **kw: commands.append(command))
    def launch(args, repo, state):
        launches.append(args.mode)
        assert args.instructions == 'Inspect and start configured Docker if needed.'
        return 0
    monkeypatch.setattr(runner, 'run_queue', launch)
    assert runner.main() == 0
    assert commands == [['codex', 'login', 'status']] and launches == ['instruction']


def test_cleared_instruction_before_launch_stops_without_invoking_agent(environment, monkeypatch):
    env = environment
    response = post(env, mode='instruction', notes='Inspect the blocker')
    ident = response.headers['location'].split('/')[-1]
    assert post(env, f'/runs/{ident}/notes', notes='').status_code == 303
    def unexpected(*args):
        pytest.fail('Agent must not launch without an instruction outcome')
    monkeypatch.setattr(runner, 'execute', unexpected)
    with pytest.raises(ValueError, match='no instructions'):
        runner.run_queue(SimpleNamespace(run_id=ident, task=None, instructions=None, instructions_file=None), env.config.repo, env.config.state)
    assert env.controller.journal.run(ident)['status'] == 'failed'
    assert not env.controller.journal.attempts()
    env.controller.journal.import_legacy()
    assert not env.controller.journal.attempts()


@pytest.mark.parametrize('transport', ['web', 'cli'])
def test_current_queue_mode_ignores_previous_explicit_assignment(environment, monkeypatch, transport):
    env = environment
    ident = env.controller.start('fixture', 'high', 7, 'tasks/9-first.md', 'Original assignment')
    attempt(env, ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    env.controller.journal.update_run(ident, status='blocked')
    path = env.config.repo / 'tasks/queue.json'
    manifest = json.loads(path.read_text())
    (env.config.repo / 'tasks/8-prerequisite.md').write_text('# Prerequisite\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    manifest['sections'][0]['tasks'].insert(0, dict(file='tasks/8-prerequisite.md', summary='Prerequisite', hold=None))
    path.write_text(json.dumps(manifest))
    if transport == 'web':
        response = post(env, mode='queue', resume=ident, task='tasks/9-first.md', limit='7', notes='Implement the inserted prerequisite; preserve task 9.')
        assert response.status_code == 303
    else:
        args = SimpleNamespace(run_id=None, mode='queue', task='tasks/9-first.md', instructions='Implement the inserted prerequisite; preserve task 9.',
                               instructions_file=None, model='fixture', reasoning_effort='high', max_tasks=7)
        monkeypatch.setattr(runner, 'execute', lambda *a: dict(status='blocked', task_file='tasks/8-prerequisite.md',
                                                            summary='Fixture', next_action='Inspect', checks=[]))
        assert runner.run_queue(args, env.config.repo, env.config.state) == 2
    newest = env.controller.journal.latest()
    assert newest['task'] == 'tasks/8-prerequisite.md'
    assert newest['explicit_task'] == '' and newest['limit'] == 7
    assert env.controller.journal.run(ident)['status'] == 'blocked'


def test_home_uses_fresh_defaults_and_model_but_explicit_saved_settings_are_preserved(environment):
    env = environment
    initial = env.client.get('/').text
    assert '<option selected>medium</option>' in initial and 'value="20"' in initial
    ident = env.controller.start('selected-model', 'high', 1, '', 'Inspect this checkout', mode='instruction')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    env.controller.journal.update_run(ident, status='no_work')
    assert not env.controller.journal.pending()
    response = env.client.get('/')
    assert response.status_code == 200
    assert 'value="selected-model"' in response.text
    assert '<option selected>medium</option>' in response.text and 'value="20"' in response.text
    saved = env.client.get('/?resume=' + ident).text
    assert '<option selected>high</option>' in saved and 'value="1"' in saved
    assert 'value="queue" selected' in response.text
    assert 'Inspect this checkout' not in response.text
    assert 'Inspect this checkout' not in env.client.get('/?resume=' + ident).text
    assert 'Inspect this checkout' not in env.client.get('/runs/' + ident).text
    assert env.controller.journal.run(ident)['notes'] == 'Inspect this checkout'


@pytest.mark.parametrize('notes', ['', 'Resolve the prerequisite and preserve the existing work.'])
@pytest.mark.parametrize('endpoint', ['start', 'resume'])
def test_496_waiting_for_530_starts_recovery_without_changing_task_state(environment, monkeypatch, notes, endpoint):
    env = environment
    (env.config.repo / 'tasks/530-short-workspace-database-phases.md').write_text('# Task 530\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    (env.config.repo / 'tasks/496-single-owner-workspace-admission.md').write_text('# Task 496\n**Kind:** implementation\n**Status:** blocked\n**Depends on:** [530](530-short-workspace-database-phases.md)\n')
    path = env.config.repo / 'tasks/queue.json'
    manifest = json.loads(path.read_text())
    manifest['sections'][0]['tasks'] = [dict(file='tasks/' + name, summary='Work', hold=None) for name in [
        '530-short-workspace-database-phases.md', '496-single-owner-workspace-admission.md']]
    path.write_text(json.dumps(manifest))
    journal = env.controller.journal
    old = journal.create_run('fixture', 'high', 1, 'tasks/496-single-owner-workspace-admission.md', '')
    (env.config.state / 'batches' / old['id']).mkdir()
    journal.update_run(old['id'], status='blocked')
    response = post(env, '/start' if endpoint == 'start' else f'/runs/{old["id"]}/resume', notes=notes)
    assert response.status_code == 303
    saved = journal.latest()
    assert saved['kind'] == 'instruction' and saved['task'] == '' and saved['limit'] == 1
    assert 'waits for tasks/530-short-workspace-database-phases.md: planned' in saved['recovery_reason']
    assert saved['notes'] == notes
    prompts = []
    def execute(repo, folder, prompt, *unused):
        prompts.append(prompt)
        return dict(status='no_work', task_file='', summary='Inspected prerequisite', checks=[], next_action='')
    monkeypatch.setattr(runner, 'execute', execute)
    assert runner.run_queue(SimpleNamespace(run_id=saved['id'], task=None, instructions_file=None), env.config.repo, env.config.state) == 0
    assert len(prompts) == 1 and 'Runner recovery objective' in prompts[0]
    if notes:
        assert prompts[0].endswith(notes + '\n')
    else:
        assert 'Current operator instructions' not in prompts[0]
    assert journal.run(old['id'])['status'] == 'blocked'
    assert runner_queue.metadata(env.config.repo, old['task'])['status'] == 'blocked'
    assert journal.pending()['task'] == old['task']
    env.systemd.units[saved['unit']] = 'inactive'
    assert post(env, f'/runs/{saved["id"]}/resume', notes='').status_code == 303
    assert journal.latest()['recovery_reason'] == saved['recovery_reason']


def test_rejected_start_redirects_to_refresh_safe_private_form(environment):
    env = environment
    response = env.client.post('/start', data={'csrf': env.config.csrf, 'model': 'bad model', 'notes': '<Keep my prompt>'},
                               headers={'Origin': env.config.origin})
    assert response.status_code == 303
    location = response.headers['location']
    assert location.startswith('/?draft=') and 'Keep' not in location and env.config.csrf not in location
    for unused in range(3):
        page = env.client.get(location)
        assert page.status_code == 400 and page.request.method == 'GET'
        assert '&lt;Keep my prompt&gt;' in page.text and 'Enter a model ID' in page.text
    assert not env.controller.journal.latest() and not env.systemd.launches
    with env.controller.journal.connect() as db:
        payload = db.execute('SELECT payload FROM form_drafts').fetchone()[0]
        assert env.config.csrf not in payload
    assert env.client.get('/start').headers['location'] == '/'


def test_form_drafts_are_bounded_and_scoped_to_their_get_page(environment):
    journal = environment.controller.journal
    first = journal.save_form('/', {'notes': 'Private note'}, 'Invalid model')
    with pytest.raises(ValueError, match='expired'):
        journal.form('/runs/' + 'a' * 32, first)
    for unused in range(30):
        last = journal.save_form('/', {'notes': 'Private note'}, 'Invalid model')
    with pytest.raises(ValueError, match='expired'):
        journal.form('/', first)
    assert journal.form('/', last)['form']['notes'] == 'Private note'
    with journal.connect() as db:
        assert db.execute('SELECT count(*) FROM form_drafts').fetchone()[0] == 30
    with pytest.raises(ValueError, match='128 KiB'):
        journal.save_form('/', {'notes': 'x' * 131072}, 'Invalid model')


@pytest.mark.parametrize('mode', ['continue', 'queue', 'instruction'])
def test_every_start_mode_is_rejected_while_a_run_is_active(environment, mode):
    env = environment
    ident = launch(env, notes='Original run note')
    response = post(env, mode=mode, notes='Do not start this')
    assert response.status_code == 400 and 'already active' in response.text
    assert env.controller.journal.latest()['id'] == ident
    assert env.controller.journal.run(ident)['notes'] == 'Original run note'
    assert len(env.systemd.launches) == 1



def active_session(env):
    ident = launch(env)
    folder = attempt(env, ident)
    aid = '~'.join(folder.relative_to(env.config.state).parts)
    env.controller.journal.update_run(ident, status='running')
    env.controller.journal.bind_session(aid, 'recorded-thread', 'active-turn')
    return ident, aid, folder


def session_peer(tmp_path, monkeypatch, **settings):
    root = tmp_path / 'session-peer'
    root.mkdir()
    (root / 'settings.json').write_text(json.dumps(settings))
    shutil.copyfile(Path(__file__).with_name('fixtures') / 'codex-session.py', root / 'codex')
    (root / 'codex').chmod(0o700)
    monkeypatch.setenv('SESSION_FIXTURE', str(root))
    monkeypatch.setenv('PATH', str(root) + os.pathsep + os.environ['PATH'])
    return root


def test_managed_turn_reuses_same_attempt_thread_and_retains_events(environment, tmp_path, monkeypatch):
    env = environment
    ident, aid, folder = active_session(env)
    peer = session_peer(tmp_path, monkeypatch, finish_immediately=True)
    assert runner.execute(env.config.repo, folder, 'Implement', 'fixture-model')['status'] == 'blocked'
    first_events = (folder / 'events.jsonl').read_text()
    assert runner.execute(env.config.repo, folder, 'Repair', 'fixture-model', resume_current=True)['status'] == 'blocked'
    requests = [json.loads(line) for line in (peer / 'requests.jsonl').read_text().splitlines()]
    methods = [entry['method'] for entry in requests]
    assert methods.count('thread/start') == 1
    assert methods.count('thread/resume') == 1
    assert methods.count('turn/start') == 2
    assert (folder / 'events.jsonl').read_text().startswith(first_events)
    assert env.controller.journal.attempt(aid)['thread_id'] == 'recorded-thread'


def test_live_message_http_guards_deduplication_and_bounds(environment):
    env = environment
    ident, aid, folder = active_session(env)
    import uuid
    fields = dict(attempt_id=aid, turn_id='active-turn', message_id=uuid.uuid4().hex, message='New direction')
    assert env.client.post(f'/runs/{ident}/message', data=fields).status_code == 403
    assert post(env, f'/runs/{ident}/message', **{**fields, 'turn_id': 'old-turn'}).status_code == 400
    assert post(env, f'/runs/{ident}/message', **fields).status_code == 303
    assert post(env, f'/runs/{ident}/message', **fields).status_code == 303
    assert len(env.controller.journal.messages(ident)) == 1
    assert post(env, f'/runs/{ident}/message', **{**fields, 'message': 'Changed payload'}).status_code == 400
    for number in range(19):
        env.controller.send_message(ident, aid, 'active-turn', uuid.uuid4().hex, 'Pending')
    assert post(env, f'/runs/{ident}/message', **{**fields, 'message_id': uuid.uuid4().hex}).status_code == 400
    assert len(env.controller.journal.messages(ident)) == 20
    env.controller.journal.finish_attempt(aid, 'blocked')
    assert all(m['status'] == 'rejected' for m in env.controller.journal.messages(ident))
    assert post(env, f'/runs/{ident}/message', **{**fields, 'message_id': uuid.uuid4().hex}).status_code == 400


@pytest.mark.parametrize('stop_pending', [False, True])
@pytest.mark.parametrize('delivery,outcome', [('accept', 'accepted'), ('reject', 'rejected'), ('disconnect', 'unknown'), ('mismatch', 'unknown')])
def test_shipping_app_server_message_acknowledgement_is_not_replayed(environment, tmp_path, monkeypatch, delivery, outcome, stop_pending):
    import uuid
    from concurrent.futures import ThreadPoolExecutor
    env = environment
    ident, aid, folder = active_session(env)
    peer = session_peer(tmp_path, monkeypatch, delivery=delivery)
    if stop_pending:
        assert post(env, f'/runs/{ident}/stop').status_code == 303
    message_id = uuid.uuid4().hex
    assert post(env, f'/runs/{ident}/message', attempt_id=aid, turn_id='active-turn', message_id=message_id, message='Steer this exact turn').status_code == 303
    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(runner.execute, env.config.repo, folder, 'Fixture prompt', 'fixture-model')
        if delivery in {'disconnect', 'mismatch'}:
            with pytest.raises(RuntimeError, match='disconnected|different turn'):
                future.result(timeout=8)
        else:
            assert future.result(timeout=8)['status'] == 'blocked'
    assert env.controller.journal.messages(ident)[0]['status'] == outcome
    assert env.controller.journal.run(ident)['stop_requested'] == int(stop_pending)
    # A lost HTTP response/repeated POST is the same submission, never a second steer.
    assert post(env, f'/runs/{ident}/message', attempt_id=aid, turn_id='active-turn', message_id=message_id, message='Steer this exact turn').status_code == 303
    requests = [json.loads(line) for line in (peer / 'requests.jsonl').read_text().splitlines()]
    steers = [r for r in requests if r['method'] == 'turn/steer']
    assert len(steers) == 1
    assert steers[0]['params']['expectedTurnId'] == 'active-turn'
    assert steers[0]['params']['threadId'] == 'recorded-thread'
    assert steers[0]['params']['clientUserMessageId'] == message_id
    assert env.controller.journal.claim_message(aid) == {}


def test_turn_completion_closes_queued_and_unacknowledged_messages(environment):
    import uuid
    env = environment
    ident, aid, folder = active_session(env)
    for number in range(2):
        env.controller.send_message(ident, aid, 'active-turn', uuid.uuid4().hex, f'Message {number}')
    env.controller.journal.claim_message(aid)
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    env.controller.current()  # Reconcile a killed worker after inspecting its OS owner.
    assert {m['status'] for m in env.controller.journal.messages(ident)} == {'unknown', 'rejected'}
    assert not env.controller.live_attempt(ident)


def test_message_between_managed_turns_is_queued_for_next_turn(environment):
    import uuid
    env = environment
    ident, aid, folder = active_session(env)
    journal = env.controller.journal
    journal.set_phase(aid, 'validating')
    journal.end_turn(aid)
    message_id = uuid.uuid4().hex
    assert post(env, f'/runs/{ident}/message', attempt_id=aid, turn_id='', message_id=message_id,
                message='Keep this direction').status_code == 303
    queued = journal.messages(ident)[0]
    assert queued['status'] == 'queued' and queued['turn_id'] == ''
    journal.bind_session(aid, 'recorded-thread', 'next-turn')
    claimed = journal.claim_message(aid)
    assert claimed['id'] == message_id and journal.messages(ident)[0]['turn_id'] == 'next-turn'


def test_dashboard_projects_runner_check_phase_and_private_receipts(environment):
    env = environment
    ident, aid, folder = active_session(env)
    journal = env.controller.journal
    journal.set_phase(aid, 'validating')
    journal.bind_validation(aid, [{'id': 'complete', 'argv': ['corepack', 'pnpm', 'check']}], 'fixture-digest')
    (folder / 'validation-complete.log').write_text('Private validation output')
    journal.update_check(aid, 'complete', status='running', started_at=1.0, log_path='validation-complete.log')
    page = env.client.get('/runs/' + ident).text
    assert 'validating' in page and 'complete · running' in page
    assert '/attempts/' + aid + '/files/validation-complete.log' in page
    assert env.client.get('/attempts/' + aid + '/files/validation-complete.log').text == 'Private validation output'
    assert env.client.get('/attempts/' + aid + '/files/validation-other.log').status_code == 400


def test_dashboard_stops_exact_orphan_validation_child_without_ssh(environment):
    env = environment
    ident, aid, folder = active_session(env)
    journal = env.controller.journal
    child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'], start_new_session=True)
    try:
        journal.bind_validation(aid, [{'id': 'complete', 'argv': ['corepack', 'pnpm', 'check']}], 'fixture')
        journal.update_check(aid, 'complete', status='running', pid=child.pid, process_identity=process_identity(child.pid))
        journal.set_phase(aid, 'validating')
        env.systemd.units[journal.run(ident)['unit']] = 'inactive'
        current = env.controller.current()
        assert current['validation_child']['pid'] == child.pid
        assert 'Stop owned validation' in env.client.get('/runs/' + ident).text
        with pytest.raises(ValueError, match='owned validation child'):
            env.controller.start('fixture', 'high', 1, '', 'Continue')
        assert post(env, f'/runs/{ident}/interrupt').status_code == 303
        child.wait(timeout=3)
        assert not env.controller.current()['validation_child']
    finally:
        if child.poll() is None:
            os.killpg(child.pid, signal.SIGTERM)
            child.wait(timeout=3)


@pytest.mark.parametrize('mode', ['continue', 'queue', 'instruction'])
def test_continue_selects_and_resumes_owned_previous_conversation(environment, tmp_path, monkeypatch, mode):
    env = environment
    ident, aid, folder = active_session(env)
    # Exercise adoption of a real old exec receipt without inventing a session.
    with env.controller.journal.connect() as db:
        db.execute("UPDATE attempts SET thread_id='',turn_id='' WHERE id=?", (aid,))
    (folder / 'events.jsonl').write_text(json.dumps({'type': 'thread.started', 'thread_id': 'recorded-thread'}) + '\n')
    env.controller.journal.finish_attempt(aid, 'interrupted')
    env.controller.journal.update_run(ident, status='interrupted')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    response = post(env, '/start', mode=mode, limit='20', resume_attempt_id=aid, notes='Continue with my updated direction')
    next_id = response.headers['location'].split('/')[-1]
    new = env.controller.journal.run(next_id)
    assert new['resume_attempt_id'] == aid
    assert (new['kind'], new['limit']) == (('instruction', 1) if mode == 'instruction' else ('task', 20))
    assert env.controller.journal.attempt(aid)['status'] == 'interrupted'
    assert env.controller.journal.pending()['task'] == 'tasks/9-first.md'
    new_folder = env.controller.batch(next_id) / 'task-001-resume'
    new_folder.mkdir()
    next_aid = '~'.join(new_folder.relative_to(env.config.state).parts)
    env.controller.journal.begin_attempt(next_id, next_aid, 1, '')
    peer = session_peer(tmp_path, monkeypatch, finish_immediately=True)
    assert runner.execute(env.config.repo, new_folder, 'New direction', 'fixture-model')['status'] == 'blocked'
    requests = [json.loads(line) for line in (peer / 'requests.jsonl').read_text().splitlines()]
    methods = [r['method'] for r in requests]
    assert 'thread/start' not in methods
    assert methods.index('thread/read') < methods.index('thread/resume') < methods.index('turn/start')
    resumed = next(r['params'] for r in requests if r['method'] == 'thread/resume')
    assert resumed['threadId'] == 'recorded-thread' and resumed['excludeTurns'] is True
    assert resumed['approvalsReviewer'] == 'auto_review' and resumed['sandbox'] == 'workspace-write'
    if mode != 'instruction':
        env.controller.journal.finish_attempt(next_aid, 'complete')
        later = env.controller.batch(next_id) / 'task-002-fresh'
        later.mkdir()
        later_aid = '~'.join(later.relative_to(env.config.state).parts)
        env.controller.journal.begin_attempt(next_id, later_aid, 2, 'tasks/9-first.md')
        before = len(requests)
        runner.execute(env.config.repo, later, 'Next queued task', 'fixture-model')
        later_methods = [json.loads(line)['method'] for line in (peer / 'requests.jsonl').read_text().splitlines()[before:]]
        assert 'thread/start' in later_methods and 'thread/resume' not in later_methods


@pytest.mark.parametrize('settings', [{'cwd': '/different/checkout'}, {'thread_status': 'active'}])
def test_resume_rejects_wrong_checkout_or_active_conversation(environment, tmp_path, monkeypatch, settings):
    env = environment
    ident, aid, folder = active_session(env)
    env.controller.journal.finish_attempt(aid, 'blocked')
    env.controller.journal.update_run(ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    next_id = env.controller.start('fixture', 'high', 1, '', 'Continue', resume_attempt_id=aid)
    target = env.controller.batch(next_id) / 'task-001-resume'
    target.mkdir()
    next_aid = '~'.join(target.relative_to(env.config.state).parts)
    env.controller.journal.begin_attempt(next_id, next_aid, 1, '')
    peer = session_peer(tmp_path, monkeypatch, **settings)
    with pytest.raises(ValueError, match='different checkout|still active'):
        runner.execute(env.config.repo, target, 'Continue', 'fixture')
    methods = [json.loads(line)['method'] for line in (peer / 'requests.jsonl').read_text().splitlines()]
    assert 'turn/start' not in methods and 'thread/resume' not in methods


def test_app_server_interactive_approval_never_defaults_to_accept(environment, tmp_path, monkeypatch):
    env = environment
    ident, aid, folder = active_session(env)
    peer = session_peer(tmp_path, monkeypatch, approval_request=True)
    with pytest.raises(RuntimeError, match='unsupported interactive action'):
        runner.execute(env.config.repo, folder, 'Fixture prompt', 'fixture-model')
    replies = [json.loads(line) for line in (peer / 'requests.jsonl').read_text().splitlines()]
    assert not any(r.get('result', {}).get('decision') == 'accept' for r in replies)


def test_shipping_dashboard_shutdown_with_open_event_stream_is_bounded(environment, tmp_path):
    import hashlib
    import socket
    import time
    from urllib.request import Request, urlopen
    from urllib.error import URLError
    from runner_journal import Journal
    env = environment
    with socket.socket() as reservation:
        reservation.bind(('127.0.0.1', 0))
        port = reservation.getsockname()[1]
    state = Path.home() / '.local/state/vibeeasy-run' / hashlib.sha256(str(env.config.repo).encode()).hexdigest()[:12]
    assert not state.exists()
    journal = Journal(state)
    run = journal.create_run('fixture', 'high', 1, '', 'Shutdown proof', kind='instruction')
    journal.update_run(run['id'], status='no_work')
    (state / 'batches' / run['id']).mkdir(parents=True)
    config = tmp_path / 'dashboard-config.json'
    config.write_text(json.dumps(dict(repo=str(env.config.repo), user=env.config.user,
        origin=env.config.origin, csrf='fixture', python=sys.executable, port=port)))
    process = None
    stream = None
    try:
        with (tmp_path / 'dashboard.log').open('w') as log:
            process = subprocess.Popen([sys.executable, str(Path(__file__).resolve().parents[1] / 'app.py')],
                env=dict(os.environ, VIBEEASY_DASHBOARD_CONFIG=str(config)), stdout=log, stderr=log)
            deadline = time.monotonic() + 5
            while True:
                try:
                    stream = urlopen(Request(f'http://127.0.0.1:{port}/runs/{run["id"]}/events',
                        headers={'Host': 'codex-vm.example.ts.net', 'Tailscale-User-Login': env.config.user}), timeout=2)
                    break
                except URLError:
                    if process.poll() is not None or time.monotonic() >= deadline:
                        raise AssertionError((tmp_path / 'dashboard.log').read_text())
                    time.sleep(0.02)
            assert stream.readline().startswith(b'id: waiting')
            process.terminate()
            process.wait(timeout=8)  # The client deliberately leaves its SSE response open.
            assert journal.run(run['id'])['status'] == 'no_work'
    finally:
        if stream:
            stream.close()
        if process and process.poll() is None:
            process.kill()
            process.wait(timeout=3)
        shutil.rmtree(state)


def test_new_run_defaults_fresh_and_preserves_an_explicit_rejected_session(environment):
    import re
    env = environment
    ident, aid, folder = active_session(env)
    env.controller.journal.finish_attempt(aid, 'interrupted')
    env.controller.journal.update_run(ident, status='interrupted')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    for path in ['/', '/?resume=' + ident]:
        html = env.client.get(path).text
        select = re.search(r'<select name="resume_attempt_id">(.*?)</select>', html, re.S).group(1)
        assert f'value="{aid}" selected' not in select
        assert 'Start a new conversation' in select
    rejected = post(env, model='invalid model!', mode='continue', resume_attempt_id=aid, notes='Keep this new direction')
    assert rejected.status_code == 400
    assert f'value="{aid}" selected' in rejected.text
    assert 'Keep this new direction' in rejected.text
    started = post(env, mode='continue', notes='Start fresh')
    assert started.status_code == 303
    assert env.controller.journal.latest()['resume_attempt_id'] == ''


@pytest.mark.asyncio
async def test_live_stream_reports_stopped_run_before_an_attempt_exists(environment):
    env = environment
    ident = launch(env)
    route = next(r for r in env.app.routes if getattr(r, 'path', '') == '/runs/{ident}/events')
    async def receive():
        return {'type': 'http.request', 'body': b'', 'more_body': False}
    request = Request({'type': 'http', 'method': 'GET', 'path': '/', 'headers': [], 'query_string': b''}, receive)
    response = await route.endpoint(request, ident)
    event = await anext(response.body_iterator)
    assert '"run_live": true' in event
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    env.controller.journal.update_run(ident, status='interrupted')
    event = await anext(response.body_iterator)
    assert '"run_live": false' in event
    await response.body_iterator.aclose()


def test_history_and_home_link_only_to_the_single_run_view(environment):
    env = environment
    old = launch(env)
    folder = attempt(env, old, status='blocked')
    aid = env.controller.attempt(folder)['id']
    env.controller.journal.update_run(old, status='blocked')
    env.systemd.units[env.controller.journal.run(old)['unit']] = 'inactive'
    current = launch(env)
    history = env.client.get('/history')
    assert history.status_code == 200
    assert f'href="/runs/{old}"' in history.text and f'href="/runs/{current}"' in history.text
    assert 'Task attempts' not in history.text and '/attempts/' not in history.text
    assert 'Current run' in history.text and 'Start a run' not in history.text
    home = env.client.get('/').text
    assert 'Recent runs' in home and '/attempts/' not in home
    page = env.client.get('/runs/' + old).text
    assert 'Run history' in page and f'href="/runs/{current}"' in page
    assert 'Continue a conversation' not in page and 'Full attempt' not in page
    assert 'Start a run</a>' not in page
    assert env.client.get('/attempts/' + aid).status_code == 404
    assert env.client.get('/attempts/' + aid + '/events').status_code == 404
    assert post(env, '/attempts/' + aid + '/resume').status_code == 404


def test_previous_tasks_are_readable_inside_their_own_run_only(environment):
    env = environment
    ident = launch(env)
    first = attempt(env, ident, status='complete')
    first_id = env.controller.attempt(first)['id']
    (first / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='First task output'))) + '\n')
    second = attempt(env, ident, number=2)
    (second / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Second task output'))) + '\n')
    current_page = env.client.get('/runs/' + ident)
    assert 'Second task output' in current_page.text
    assert f'/runs/{ident}?task={first_id}' in current_page.text
    previous_page = env.client.get(f'/runs/{ident}?task={first_id}')
    assert previous_page.status_code == 200 and 'First task output' in previous_page.text
    assert 'Second task output' not in previous_page.text
    assert f'data-stream="/runs/{ident}/events?task={first_id}"' in previous_page.text
    env.controller.journal.finish_attempt(env.controller.attempt(second)['id'], 'interrupted')
    env.controller.journal.update_run(ident, status='interrupted')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    other = launch(env)
    assert env.client.get(f'/runs/{other}?task={first_id}').status_code == 400
    assert env.client.get(f'/runs/{other}/events?task={first_id}').status_code == 400


def test_next_task_preview_and_default_follow_the_current_queue(environment):
    env = environment
    ident = launch(env)
    attempt(env, ident, status='blocked')
    env.controller.journal.update_run(ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    (env.config.repo / 'tasks/8-prerequisite.md').write_text('# Prerequisite\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    manifest = json.loads((env.config.repo / 'tasks/queue.json').read_text())
    manifest['sections'][0]['tasks'].insert(0, dict(file='tasks/8-prerequisite.md', summary='Prerequisite', hold=None))
    (env.config.repo / 'tasks/queue.json').write_text(json.dumps(manifest))
    assert env.controller.next_task()['task'] == 'tasks/8-prerequisite.md'
    for path in ['/', '/?resume=' + ident]:
        assert 'value="queue" selected' in env.client.get(path).text
    response = post(env, mode='queue', notes='Implement the prerequisite and preserve unfinished work.')
    assert response.status_code == 303
    assert env.controller.journal.latest()['task'] == 'tasks/8-prerequisite.md'


def test_history_offers_start_only_when_checkout_is_idle(environment):
    env = environment
    ident = launch(env)
    active = env.client.get('/history')
    assert 'Current run' in active.text and 'Start a run' not in active.text
    env.controller.journal.update_run(ident, status='interrupted')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    idle = env.client.get('/history')
    assert 'Start a run' in idle.text and 'Current run' not in idle.text
    with (env.config.state / 'runner.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        external = env.client.get('/history')
        assert 'Start a run' not in external.text
        assert 'Work is running from the terminal' in external.text


def test_running_dashboard_keeps_all_templates_until_restart(tmp_path):
    source = Path(__file__).resolve().parents[1]
    snapshot = tmp_path / 'dashboard'
    snapshot.mkdir()
    shutil.copyfile(source / 'app.py', snapshot / 'app.py')
    shutil.copytree(source / 'templates', snapshot / 'templates')
    def load_snapshot():
        spec = importlib.util.spec_from_file_location('dashboard_template_snapshot', snapshot / 'app.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    loaded = load_snapshot()
    # Even an unvisited page must retain the template compiled with its Python code.
    (snapshot / 'templates/history.html').write_text('{{ missing_from_old_code.value }}')
    html = loaded.templates.get_template('history.html').render(
        request=SimpleNamespace(), current={}, batches=[], nav='history', user='fixture')
    assert 'Run history' in html
    restarted = load_snapshot()
    with pytest.raises(UndefinedError, match='missing_from_old_code'):
        restarted.templates.get_template('history.html').render()


def test_blocked_run_can_continue_its_session_with_new_instructions(environment):
    env = environment
    ident, aid, folder = active_session(env)
    result = dict(status='blocked', task_file='', summary='Native promotion needs repair.',
                  next_action='Fix staging ownership.', checks=['Focused checks passed'])
    write(folder / 'result.json', result)
    (folder / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(
        type='agent_message', phase='final_answer', text=json.dumps(result)))) + '\n')
    message = result['summary'] + '\nNext: ' + result['next_action']
    env.controller.journal.finish_attempt(aid, 'blocked', message)
    env.controller.journal.update_run(ident, status='blocked', message=message)
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    page = env.client.get('/runs/' + ident)
    assert page.status_code == 200
    assert 'Continue with instructions' in page.text
    assert f'action="/runs/{ident}/resume"' in page.text
    assert f'name="resume_attempt_id" value="{aid}"' in page.text
    assert page.text.count(result['summary']) == 1
    assert page.text.count(result['next_action']) == 1
    env.controller.journal.finish_attempt(aid, 'blocked', 'Separate runner verification failure.')
    env.controller.journal.update_run(ident, message='Separate runner verification failure.')
    different = env.client.get('/runs/' + ident).text
    assert different.count('Separate runner verification failure.') == 1
    assert different.count(result['summary']) == 1
    # A failed submission keeps its instructions through refresh (PRG).
    rejected = post(env, f'/runs/{ident}/resume', resume_attempt_id=aid, notes='é' * 8193)
    assert rejected.status_code == 400 and 'é' * 8193 in rejected.text
    continued = post(env, f'/runs/{ident}/resume', resume_attempt_id=aid, notes='Continue and repair the native failure.')
    assert continued.status_code == 303
    new = env.controller.journal.latest()
    assert new['resume_attempt_id'] == aid and new['kind'] == 'task' and new['limit'] == 20
    assert new['notes'] == 'Continue and repair the native failure.'
    assert env.controller.journal.run(ident)['status'] == 'blocked'
    assert post(env, f'/runs/{new["id"]}/resume', notes='No duplicate').status_code == 400
    assert len(env.systemd.launches) == 2


def test_task_link_uses_assignment_or_agent_progress_without_changing_admission(environment):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    assert 'href="/tasks/9-first.md"' in env.client.get('/runs/' + ident).text
    env.controller.journal.finish_attempt(env.controller.attempt(folder)['id'], 'blocked')
    env.controller.journal.update_run(ident, status='blocked')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    ident = env.controller.start('fixture', 'high', 1, '', 'Investigate prerequisite work', mode='instruction')
    folder = attempt(env, ident)
    aid = '~'.join(folder.relative_to(env.config.state).parts)
    assert env.controller.journal.attempt(aid)['task'] == ''
    path = folder / 'events.jsonl'
    def emit(text, kind='agent_message'):
        with path.open('a') as output:
            output.write(json.dumps(dict(type='item.completed', item=dict(type=kind, text=text))) + '\n')
    emit('Reading task 2', 'command_execution')
    assert not env.controller.attempt(folder)['task_info']
    emit('I am reviewing the remaining task 9 acceptance evidence.')
    page = env.client.get('/runs/' + ident)
    assert 'href="/tasks/9-first.md"' in page.text and 'Task reported in agent progress' in page.text
    emit('Task 2 depends on task 9.')
    assert env.controller.attempt(folder)['task_info']['number'] == '9'
    emit('TASK_SELECTED: tasks/2-second.md')
    emit('Reading task 9 for context.')
    assert env.controller.attempt(folder)['task_info']['number'] == '2'
    assert env.controller.journal.attempt(aid)['task'] == ''
    assert env.controller.journal.run(ident)['task'] == ''
    emit('TASK_SELECTED: tasks/9-first.md')
    assert env.controller.attempt(folder)['task_info']['number'] == '9'
    assert 'TASK_SELECTED:' in runner.compose_prompt('', 'main', env.config.state, 'Inspect', kind='instruction')


def test_reported_task_backfill_is_bounded_and_handles_log_rotation(environment):
    import runtime
    env = environment
    ident = env.controller.start('fixture', 'high', 1, '', 'Inspect', mode='instruction')
    folder = attempt(env, ident)
    path = folder / 'events.jsonl'
    marker = json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='TASK_SELECTED: tasks/9-first.md'))) + '\n'
    # An oversized command frame must not erase progress or be retained in memory.
    path.write_text(marker + 'x' * (runtime.TASK_SCAN_BYTES + 100) + '\n' + 'null\n')
    aid = '~'.join(folder.relative_to(env.config.state).parts)
    assert not env.controller.attempt(folder)['task_info']  # Backfill is still behind.
    assert env.controller._task_reports[aid]['offset'] <= runtime.TASK_SCAN_BYTES
    assert env.controller.attempt(folder)['task_info']['number'] == '9'
    assert env.controller.attempt(folder)['task_info']['number'] == '9'  # Tail no longer contains marker.
    path.write_text(marker.replace('9-first', '2-second').rstrip('\n'))
    assert not env.controller.attempt(folder)['task_info']  # A partial JSON line is not a report.
    with path.open('a') as output:
        output.write('\n')
    assert env.controller.attempt(folder)['task_info']['number'] == '2'
    path.unlink()
    path.write_text(marker)
    assert env.controller.attempt(folder)['task_info']['number'] == '9'
    # A number reference must resolve to exactly one confined numbered task file.
    path.write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Working on task 2.'))) + '\n')
    (env.config.repo / 'tasks/2-ambiguous.md').write_text('# Ambiguous')
    assert not env.controller.attempt(folder)['task_info']


@pytest.mark.parametrize('mode', ['queue', 'instruction'])
def test_start_never_discards_an_unavailable_selected_session(environment, mode):
    env = environment
    ident = launch(env)
    folder = attempt(env, ident, status='interrupted')
    aid = '~'.join(folder.relative_to(env.config.state).parts)
    env.controller.journal.update_run(ident, status='interrupted')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    response = post(env, mode=mode, resume_attempt_id=aid, notes='Keep my selected conversation')
    assert response.status_code == 400 and 'no recorded session' in response.text
    assert 'Keep my selected conversation' in response.text
    assert env.controller.journal.latest()['id'] == ident and len(env.systemd.launches) == 1


def test_browser_session_choice_from_default_mode_survives_rejection_and_starts_selected_thread(environment):
    import socket
    import threading
    import uvicorn
    env = environment
    ident, aid, folder = active_session(env)
    env.controller.journal.finish_attempt(aid, 'interrupted')
    env.controller.journal.update_run(ident, status='interrupted')
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    task = env.config.repo / 'tasks/9-first.md'
    (env.config.repo / 'tasks/8-prerequisite.md').write_text('# Task 8\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    task.write_text(task.read_text().replace('**Depends on:** none', '**Depends on:** [8](8-prerequisite.md)'))
    assert 'planned' in env.controller.next_task()['reason']
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        env.config.origin = f'http://127.0.0.1:{listener.getsockname()[1]}'
        server = uvicorn.Server(uvicorn.Config(env.app, log_level='error'))
        thread = threading.Thread(target=server.run, kwargs={'sockets': [listener]}, daemon=True)
        thread.start()
        try:
            subprocess.run(['node', str(Path(__file__).with_name('session-check.mjs')), env.config.origin, aid], check=True, timeout=30)
            resumed = env.controller.journal.latest()
            assert resumed['id'] != ident and resumed['resume_attempt_id'] == aid
            assert resumed['kind'] == 'task' and resumed['task'] == 'tasks/9-first.md' and resumed['limit'] == 20
            assert resumed['notes'] == 'Continue this selected conversation, preserving its context.'
            assert len(env.systemd.launches) == 2
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            assert not thread.is_alive()


def test_recent_agent_messages_outlast_command_bursts_and_preserve_text_bounds(environment):
    from runtime import AGENT_HISTORY_BYTES, TAIL_BYTES
    env = environment
    ident = launch(env)
    folder = attempt(env, ident)
    aid = '~'.join(folder.relative_to(env.config.state).parts)
    result = dict(status='blocked', task_file='tasks/9-first.md', summary='Structured result only', checks=[], next_action='')
    write(folder / 'result.json', result)
    def agent(text):
        return dict(type='item.completed', item=dict(type='agent_message', text=text))
    def command(size):
        return dict(type='item.completed', item=dict(type='command_execution', command='PRIVATE_COMMAND_OUTPUT', aggregated_output='x' * size))
    events = [agent('Earlier useful agent update'), command(TAIL_BYTES + 1000),
              agent('Latest update <script>not HTML</script>'), agent('TASK_SELECTED: tasks/9-first.md'), agent(json.dumps(result)),
              dict(type='error', message='Command failure is not an agent message')]
    path = folder / 'events.jsonl'
    path.write_text('\n'.join(map(json.dumps, events)) + '\n')
    assert 'Earlier useful agent update' not in env.client.get('/runs/' + ident).text
    response = env.client.get('/runs/' + ident + '/agent-messages')
    assert response.status_code == 200
    assert 'Earlier useful agent update' in response.text
    assert response.text.index('Latest update') < response.text.index('Earlier useful agent update')
    assert '&lt;script&gt;not HTML&lt;/script&gt;' in response.text and '<script>' not in response.text
    for hidden in ['PRIVATE_COMMAND_OUTPUT', 'TASK_SELECTED', 'Structured result only', 'Command failure']:
        assert hidden not in response.text
    path.write_text('\n'.join(map(json.dumps, [agent(f'Message {i}') for i in range(45)])) + '\n')
    response = env.client.get(f'/runs/{ident}/agent-messages?task={aid}')
    assert response.text.count('class="agent-message"') == 40
    assert 'Message 0<' not in response.text and 'Message 44<' in response.text
    path.write_text('\n'.join(map(json.dumps, [agent('Older than byte window'), command(AGENT_HISTORY_BYTES + 1000), agent('z' * 13000)])) + '\n')
    response = env.client.get('/runs/' + ident + '/agent-messages')
    assert 'Older than byte window' not in response.text and 'z' * 12000 in response.text
    assert 'z' * 12001 not in response.text and 'Recent 12,000 characters' in response.text
    assert 'recent 2 MiB of logs' in response.text
    assert env.client.get(f'/runs/{"f" * 32}/agent-messages?task={aid}').status_code == 404
    assert env.client.get(f'/runs/{ident}/agent-messages?task=task-unowned').status_code == 400


def test_pending_stop_keeps_live_messages_and_undo_does_not_start_another_run(environment):
    import uuid
    env = environment
    ident, aid, folder = active_session(env)
    original = env.controller.journal.run(ident)
    assert post(env, f'/runs/{ident}/stop').status_code == 303
    page = env.client.get('/runs/' + ident).text
    assert 'Undo stop' in page and f'action="/runs/{ident}/cancel-stop"' in page
    fields = dict(attempt_id=aid, turn_id='active-turn', message_id=uuid.uuid4().hex, message='Keep working')
    assert f'data-active-turn="active-turn"' in page
    assert post(env, f'/runs/{ident}/message', **fields).status_code == 303
    assert env.controller.journal.run(ident)['stop_requested'] == 1
    for _ in range(2):
        assert post(env, f'/runs/{ident}/cancel-stop').status_code == 303
    assert 'Undo stop' not in env.client.get('/runs/' + ident).text
    assert post(env, f'/runs/{ident}/message', **fields).status_code == 303
    current = env.controller.journal.run(ident)
    assert current['id'] == original['id'] and current['notes'] == original['notes'] and current['stop_requested'] == 0
    assert len(env.systemd.launches) == 1 and not env.systemd.interrupts
    assert env.controller.journal.attempt(aid)['thread_id'] == 'recorded-thread'


def test_undo_stop_refuses_interruption_consumed_stop_and_historical_run(environment):
    env = environment
    ident = launch(env)
    assert post(env, f'/runs/{ident}/interrupt').status_code == 303
    assert post(env, f'/runs/{ident}/stop').status_code == 303  # Stale graceful-stop form cannot downgrade it.
    assert post(env, f'/runs/{ident}/cancel-stop').status_code == 400
    assert 'Undo stop' not in env.client.get('/runs/' + ident).text
    assert env.controller.journal.run(ident)['stop_requested'] == 2
    assert len(env.systemd.interrupts) == 1
    assert env.controller.journal.stop_if_requested(ident)
    assert post(env, f'/runs/{ident}/cancel-stop').status_code == 400
    env.systemd.units[env.controller.journal.run(ident)['unit']] = 'inactive'
    newer = launch(env)
    assert post(env, f'/runs/{ident}/cancel-stop').status_code == 400
    assert env.controller.journal.latest()['id'] == newer and len(env.systemd.launches) == 2


def test_continuation_keeps_conversation_logs_without_inheriting_unrelated_runs(environment):
    env = environment
    journal = env.controller.journal
    def message(folder, text):
        path = folder / 'events.jsonl'
        path.write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text=text))) + '\n')
        return path.read_bytes()
    def stop(ident, aid):
        journal.finish_attempt(aid, 'blocked')
        journal.update_run(ident, status='blocked')
        env.systemd.units[journal.run(ident)['unit']] = 'inactive'
    original, aid, folder = active_session(env)
    original_bytes = message(folder, 'Original conversation <script>private text</script>')
    stop(original, aid)
    unrelated = launch(env)
    other_folder = attempt(env, unrelated)
    other_aid = env.controller.attempt(other_folder)['id']
    message(other_folder, 'Unrelated conversation')
    stop(unrelated, other_aid)
    continued = env.controller.start('fixture', 'high', 20, '', 'Continue', resume_attempt_id=aid)
    html = env.client.get('/runs/' + continued).text
    assert 'id="earlier-activity"' in html and 'Original conversation' in html
    assert '&lt;script&gt;private text&lt;/script&gt;' in html and '<script>private' not in html
    assert 'Unrelated conversation' not in html
    assert f'/runs/{original}?task={aid}#timeline' in html
    assert 'Original conversation' in env.client.get(f'/runs/{continued}/agent-messages').text
    next_folder = attempt(env, continued)
    next_aid = env.controller.attempt(next_folder)['id']
    journal.bind_session(next_aid, 'recorded-thread', 'next-turn')
    message(next_folder, 'New conversation update')
    html = env.client.get('/runs/' + continued).text
    assert html.count('Original conversation') == 1 and html.count('New conversation update') == 1
    updates = env.client.get(f'/runs/{continued}/agent-messages').text
    assert updates.index('New conversation update') < updates.index('Original conversation')
    assert env.client.get(f'/runs/{continued}?task={aid}').status_code == 400
    stop(continued, next_aid)
    third = env.controller.start('fixture', 'high', 20, '', 'Again', resume_attempt_id=next_aid)
    html = env.client.get('/runs/' + third).text
    assert html.count('Original conversation') == 1 and html.count('New conversation update') == 1
    assert 'Unrelated conversation' not in html
    assert (folder / 'events.jsonl').read_bytes() == original_bytes
    assert env.client.get(f'/attempts/{aid}/files/events.jsonl').content == original_bytes
    journal.update_run(third, status='interrupted')
    env.systemd.units[journal.run(third)['unit']] = 'inactive'
    fresh = launch(env)
    assert 'id="earlier-activity"' not in env.client.get('/runs/' + fresh).text
    assert 'Original conversation' not in env.client.get(f'/runs/{fresh}/agent-messages').text


def test_continuation_history_uses_shared_read_budget_and_reports_missing_logs(environment, monkeypatch):
    import runtime
    env = environment
    journal = env.controller.journal
    original, aid, folder = active_session(env)
    (folder / 'events.jsonl').write_text(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Older update'))) + '\n')
    journal.finish_attempt(aid, 'blocked')
    journal.update_run(original, status='blocked')
    env.systemd.units[journal.run(original)['unit']] = 'inactive'
    ident = env.controller.start('fixture', 'high', 20, '', '', resume_attempt_id=aid)
    current_folder = attempt(env, ident)
    current_aid = env.controller.attempt(current_folder)['id']
    event = json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Latest update'))) + '\n'
    path = current_folder / 'events.jsonl'
    path.write_text(' ' * (runtime.TAIL_BYTES // 2) + '\n' + event)
    reads = []
    real_tail = runtime.tail
    def observed_tail(path, limit=runtime.TAIL_BYTES):
        result = real_tail(path, limit)
        reads.append(min(limit, result[1]))
        return result
    monkeypatch.setattr(runtime, 'tail', observed_tail)
    history = env.controller.conversation_activity(ident, current_aid)
    assert [e['content'] for e in history['activity']['entries']] == ['Older update', 'Latest update']
    assert sum(reads) <= runtime.TAIL_BYTES
    path.write_text(' ' * runtime.TAIL_BYTES + '\n' + event)
    reads.clear()
    history = env.controller.conversation_activity(ident, current_aid)
    assert [e['content'] for e in history['activity']['entries']] == ['Latest update']
    assert history['activity']['truncated'] and sum(reads) <= runtime.TAIL_BYTES
    path.write_text(event)
    monkeypatch.setattr(runtime, 'CONVERSATION_SEGMENTS', 1)
    assert env.controller.conversation_activity(ident, current_aid)['activity']['truncated']
    monkeypatch.setattr(runtime, 'CONVERSATION_SEGMENTS', 20)
    with journal.connect() as db:
        db.execute('UPDATE runs SET resume_attempt_id=? WHERE id=?', (current_aid, original))
    cycle = env.controller.conversation_activity(ident, current_aid)['activity']
    assert cycle['truncated'] and len(cycle['entries']) == 2
    with journal.connect() as db:
        db.execute("UPDATE runs SET resume_attempt_id='' WHERE id=?", (original,))
    (folder / 'events.jsonl').unlink()
    assert 'Some earlier log files are unavailable' in env.client.get('/runs/' + ident).text
    (folder / 'events.jsonl').symlink_to(path)
    assert env.client.get('/runs/' + ident).status_code == 400


def test_continue_restores_task_budget_and_progress_from_old_instruction_conversion(environment):
    env = environment
    journal = env.controller.journal
    original, aid, folder = active_session(env)
    journal.finish_attempt(aid, 'blocked')
    journal.update_run(original, status='blocked', completed=4)
    env.systemd.units[journal.run(original)['unit']] = 'inactive'
    old = env.controller.start('fixture', 'high', 1, '', '', mode='instruction', resume_attempt_id=aid)
    old_folder = attempt(env, old)
    old_aid = env.controller.attempt(old_folder)['id']
    journal.bind_session(old_aid, 'recorded-thread', 'old-turn')
    journal.finish_attempt(old_aid, 'blocked')
    journal.update_run(old, status='blocked')
    env.systemd.units[journal.run(old)['unit']] = 'inactive'
    assert 'value="20"' in env.client.get('/').text
    response = post(env, f'/runs/{old}/resume', notes='Keep going')
    assert response.status_code == 303
    continued = journal.latest()
    assert (continued['kind'], continued['limit'], continued['completed']) == ('task', 20, 4)
    assert continued['resume_attempt_id'] == old_aid
    assert '4 / 20 verified tasks' in env.client.get(response.headers['location']).text


def test_continuation_recovery_then_remaining_task_budget_uses_real_delivery(environment, monkeypatch, tmp_path):
    env = environment
    journal = env.controller.journal
    original, aid, folder = active_session(env)
    journal.finish_attempt(aid, 'blocked')
    journal.update_run(original, status='blocked', completed=18)
    env.systemd.units[journal.run(original)['unit']] = 'inactive'
    repo = env.config.repo
    (repo / 'tasks/8-prerequisite.md').write_text('# Prerequisite\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    task = repo / 'tasks/9-first.md'
    task.write_text(task.read_text().replace('**Depends on:** none', '**Depends on:** [8](8-prerequisite.md)'))
    manifest = json.loads((repo / 'tasks/queue.json').read_text())
    manifest['sections'][0]['tasks'].insert(0, dict(file='tasks/8-prerequisite.md', summary='Prerequisite', hold=None))
    write(repo / 'tasks/queue.json', manifest)
    (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
    remote = tmp_path / 'continuation-remote.git'
    subprocess.run(['git', 'init', '--bare', str(remote)], check=True, capture_output=True)
    def git(*args):
        return subprocess.check_output(['git', '-C', str(repo), *args], text=True).strip()
    git('remote', 'add', 'origin', str(remote))
    git('push', '-u', 'origin', 'main')
    with pytest.raises(ValueError, match='waits for'):
        runner_queue.select(repo, resume='tasks/9-first.md')
    response = post(env, f'/runs/{original}/resume', notes='Repair the prerequisite and continue the queue.')
    ident = response.headers['location'].split('/')[-1]
    assert journal.run(ident)['limit'] == 20 and journal.run(ident)['completed'] == 18
    calls = []
    monkeypatch.setattr(runner, 'run_checks', lambda *a: (True, 'fixture-digest'))
    monkeypatch.setattr(runner, 'candidate_digest', lambda *a: 'fixture-digest')
    monkeypatch.setattr(runner, 'plan_for', lambda *a: [])
    monkeypatch.setattr(runner, 'metadata_closeout', lambda *a: (True, 'passed'))
    def execute(repo, folder, prompt, *unused):
        record = journal.attempt('~'.join(folder.relative_to(env.config.state).parts))
        if not record['task']:
            calls.append('')
            assert record['task'] == '' and 'This resumes a previous conversation' in prompt
            assert journal.pending()['task'] == 'tasks/9-first.md'
            (repo / 'reconciliation.txt').write_text('Reconciled retained work.')
            status = 'complete'
        elif 'This is a fresh execution run' in prompt:
            calls.append(record['task'])
            assert 'This is a fresh execution run' in prompt
            status = 'ready_for_validation'
        elif 'Update the exact task completion evidence' in prompt:
            path = repo / record['task']
            path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete'))
            manifest = json.loads((repo / 'tasks/queue.json').read_text())
            for section in manifest['sections']:
                section['tasks'] = [item for item in section['tasks'] if item['file'] != record['task']]
            write(repo / 'tasks/queue.json', manifest)
            (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
            status = 'ready_for_delivery'
        else:
            status = 'complete'
        if status == 'complete':
            git('add', '.')
            git('commit', '-m', f'Continuation delivery {len(calls)}')
            git('push')
        return dict(status=status, task_file=record['task'], summary='Delivered', next_action='', checks=['Focused fixture'],
                    local_checks_passed=status == 'complete', commit_sha=git('rev-parse', 'HEAD'))
    monkeypatch.setattr(runner, 'execute', execute)
    assert runner.run_queue(SimpleNamespace(run_id=ident, task=None, instructions=None, instructions_file=None), repo, env.config.state) == 0
    assert calls == ['', 'tasks/8-prerequisite.md', 'tasks/9-first.md']
    assert journal.run(ident)['completed'] == 20 and journal.run(ident)['status'] == 'complete'
    assert runner_queue.metadata(repo, 'tasks/2-second.md')['status'] == 'planned'
    assert journal.run(original)['completed'] == 18 and journal.attempt(aid)['status'] == 'blocked'


def test_blocked_continuation_does_not_advance_or_reset_progress(environment, monkeypatch):
    env = environment
    journal = env.controller.journal
    original, aid, folder = active_session(env)
    journal.finish_attempt(aid, 'blocked')
    journal.update_run(original, status='blocked', completed=3)
    env.systemd.units[journal.run(original)['unit']] = 'inactive'
    ident = post(env, f'/runs/{original}/resume', notes='Fix it').headers['location'].split('/')[-1]
    monkeypatch.setattr(runner_queue, 'select', lambda *args, **kw: pytest.fail('Recovery must run before task admission'))
    monkeypatch.setattr(runner, 'execute', lambda *args: dict(status='blocked', task_file='', summary='Needs repair', next_action='Repair first'))
    assert runner.run_queue(SimpleNamespace(run_id=ident, task=None, instructions_file=None), env.config.repo, env.config.state) == 2
    assert (journal.run(ident)['limit'], journal.run(ident)['completed']) == (20, 3)
    assert journal.pending()['task'] == 'tasks/9-first.md'
    assert len(journal.attempts(100, ident)) == 1
    journal.update_run(ident, status='no_work')
    assert journal.pending()['task'] == 'tasks/9-first.md'


@pytest.mark.parametrize('ending', ['interrupt', 'checkpoint', 'finished', 'new-turn'])
def test_stop_pending_messages_reject_interruptions_ended_and_stale_turns(environment, ending):
    import uuid
    env = environment
    ident, aid, folder = active_session(env)
    assert post(env, f'/runs/{ident}/stop').status_code == 303
    if ending == 'interrupt':
        assert post(env, f'/runs/{ident}/interrupt').status_code == 303
    elif ending == 'checkpoint':
        assert env.controller.journal.stop_if_requested(ident)
    elif ending == 'finished':
        env.controller.journal.finish_attempt(aid, 'complete')
    else:
        env.controller.journal.bind_session(aid, 'recorded-thread', 'new-turn')
    response = post(env, f'/runs/{ident}/message', attempt_id=aid, turn_id='active-turn',
                    message_id=uuid.uuid4().hex, message='Do not send to an ended turn')
    assert response.status_code == 400
    assert not env.controller.journal.messages(ident)
    assert env.controller.journal.run(ident)['stop_requested'] == (2 if ending == 'interrupt' else 1)
    if ending == 'interrupt':
        summary = env.client.get(f'/runs/{ident}/summary').text
        assert 'data-active-turn=""' in summary


def test_prompt_during_pending_stop_does_not_admit_another_task(environment):
    import uuid
    env = environment
    ident, aid, folder = active_session(env)
    assert post(env, f'/runs/{ident}/stop').status_code == 303
    response = post(env, f'/runs/{ident}/message', attempt_id=aid, turn_id='active-turn',
                    message_id=uuid.uuid4().hex, message='Finish the current task carefully')
    assert response.status_code == 303
    queued = env.controller.journal.claim_message(aid)
    assert queued['turn_id'] == 'active-turn' and queued['thread_id'] == 'recorded-thread'
    env.controller.journal.settle_message(queued['id'], 'accepted')
    env.controller.journal.finish_attempt(aid, 'complete')
    assert env.controller.journal.begin_attempt(ident, 'task-not-admitted', 2, 'tasks/2-second.md') is None
    assert env.controller.journal.run(ident)['status'] == 'stopped'
    assert len(env.controller.journal.attempts(100, ident)) == 1
    assert len(env.systemd.launches) == 1
