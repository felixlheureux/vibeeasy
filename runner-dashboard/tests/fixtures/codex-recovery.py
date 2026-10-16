#!/usr/bin/env python3
"""Host-test CLI adapter. Real runner/systemd/Git; no model or account access."""
import json
from pathlib import Path
import subprocess
import sys
import time

if sys.argv[1:] == ['login', 'status']:
    print('Fixture authentication available')
    sys.exit(0)

repo = Path(sys.argv[sys.argv.index('--cd') + 1])
sys.path.insert(0, str(repo / 'scripts'))
import runner_queue

prompt = sys.stdin.read()
control = Path(__file__).parent
instruction = 'ONE operator-directed VibeEasy instruction run' in prompt
if instruction:
    (control / 'instruction-ready').write_text('ready')
    deadline = time.monotonic() + 10
    while not (control / 'release-instruction').exists():
        if time.monotonic() >= deadline:
            raise RuntimeError('Host test did not release its owned CLI fixture')
        time.sleep(0.02)
    manifest = json.loads((control / 'queue.json').read_text())
    manifest['sections'][0]['tasks'].insert(0, dict(file='tasks/8-prerequisite.md', summary='Prerequisite', hold=None))
    (repo / 'tasks/8-prerequisite.md').write_text('# Prerequisite\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n')
    (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
    task = ''
else:
    task = 'tasks/8-prerequisite.md'
    assert 'Execute exactly ' + task in prompt
    path = repo / task
    path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete'))
(repo / 'tasks/README.md').write_text(runner_queue.render(repo))

def git(*args):
    return subprocess.check_output(['git', '-C', str(repo), *args], text=True).strip()

git('add', 'tasks')
git('commit', '-m', 'Repair queue' if instruction else 'Complete host prerequisite')
git('push')
result = dict(status='complete', task_file=task, summary='Host fixture delivered',
              commit_sha=git('rev-parse', 'HEAD'), local_checks_passed=True,
              checks=['Host fixture assertions'], next_action='')
Path(sys.argv[sys.argv.index('--output-last-message') + 1]).write_text(json.dumps(result))
print(json.dumps(dict(type='item.completed', item=dict(type='agent_message', text='Host fixture delivered'))), flush=True)
