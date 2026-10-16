#!/usr/bin/env python3
"""Deterministic stdio peer for delivery/race tests; no model/account access."""
import json
import os
from pathlib import Path
import sys

if sys.argv[1:] == ['login', 'status']:
    print('Fixture authentication available')
    sys.exit(0)

root = Path(os.environ.get('SESSION_FIXTURE', str(Path(__file__).parent)))
settings = json.loads((root / 'settings.json').read_text())
thread = settings.get('thread', 'recorded-thread')
turn = 'active-turn'


def emit(value):
    print(json.dumps(value), flush=True)


def finish():
    result = dict(status='blocked', task_file='', summary='Fixture result', commit_sha='',
                  local_checks_passed=False, checks=[], next_action='Inspect the fixture')
    emit({'method': 'item/completed', 'params': {'threadId': thread, 'item': {
        'id': 'final', 'type': 'agentMessage', 'phase': 'final_answer', 'text': json.dumps(result)}}})
    emit({'method': 'turn/completed', 'params': {'threadId': thread, 'turn': {'id': turn, 'status': 'completed'}}})


for line in sys.stdin:
    request = json.loads(line)
    with (root / 'requests.jsonl').open('a') as log:
        log.write(json.dumps(request) + '\n')
    method, ident = request.get('method'), request.get('id')
    if ident is None or method is None:
        continue
    result = {}
    if method == 'thread/read':
        result = {'thread': {'id': thread, 'cwd': settings.get('cwd', str(Path.cwd())),
                             'status': {'type': settings.get('thread_status', 'idle')}}}
    elif method in {'thread/start', 'thread/resume'}:
        result = {'thread': {'id': thread}}
    elif method == 'turn/start':
        result = {'turn': {'id': turn}}
    elif method == 'turn/steer':
        if settings.get('delivery') == 'disconnect':
            sys.exit(0)  # Effect observed; acknowledgement deliberately lost.
        if settings.get('delivery') == 'reject':
            emit({'id': ident, 'error': {'code': -32000, 'message': 'Turn already ended'}})
            finish()
            continue
        result = {'turnId': 'wrong-turn' if settings.get('delivery') == 'mismatch' else turn}
    emit({'id': ident, 'result': result})
    if method == 'turn/start':
        (root / 'ready').touch()
        if settings.get('approval_request'):
            emit({'id': 'approval', 'method': 'item/commandExecution/requestApproval', 'params': {'threadId': thread, 'turnId': turn}})
        if settings.get('finish_immediately'):
            finish()
    if method == 'turn/interrupt':
        emit({'method': 'turn/completed', 'params': {'threadId': thread, 'turn': {'id': turn, 'status': 'interrupted'}}})
    if method == 'turn/steer':
        finish()
