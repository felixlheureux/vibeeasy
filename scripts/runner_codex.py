"""Owned Codex App Server process; stdio RPC, explicit turns and no effect replay.

Protocol checked against codex-cli 0.162.1's generated JSON schemas.
"""
import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import sys
import time

# Bound a single provider frame before decoding/collecting it. Logs stay on disk.
MAX_FRAME_BYTES = 4 * 1024 * 1024


class Rejected(RuntimeError):
    """An explicit RPC rejection, distinct from an unacknowledged effect."""


class AppServer:
    def __init__(self, repo, errors, events, lock_fd=None):
        # Restore the child's SIGINT mask without preexec_fn (the dashboard/tests use threads).
        launcher = ('import os,signal; signal.pthread_sigmask(signal.SIG_UNBLOCK,{signal.SIGINT}); '
                    'os.execvp("codex",["codex","app-server","--listen","stdio://"])')
        self.process = subprocess.Popen([sys.executable, '-c', launcher], cwd=repo,
                                        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errors,
                                        start_new_session=True, restore_signals=True, pass_fds=(lock_fd,) if lock_fd is not None else ())
        self.selector = selectors.DefaultSelector()
        self.selector.register(self.process.stdout, selectors.EVENT_READ)
        self.buffer = bytearray()
        self.sequence = 0
        self.events = events
        self.thread = ''
        self.turn = ''
        self.completed = None
        self.final = ''
        self.on_turn = lambda: None

    def send(self, value):
        self.process.stdin.write((json.dumps(value, ensure_ascii=False) + '\n').encode())
        self.process.stdin.flush()

    def receive(self, timeout):
        deadline = time.monotonic() + timeout
        while True:
            newline = self.buffer.find(b'\n')
            if newline > MAX_FRAME_BYTES:
                raise RuntimeError('Codex App Server frame exceeds 4 MiB.')
            if newline >= 0:
                line = bytes(self.buffer[:newline])
                del self.buffer[:newline + 1]
                if not line.strip():
                    continue
                return json.loads(line)
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not self.selector.select(remaining):
                return None
            chunk = os.read(self.process.stdout.fileno(), min(65536, MAX_FRAME_BYTES + 1 - len(self.buffer)))
            if not chunk:
                raise RuntimeError('Codex App Server disconnected; no effect replay performed. Inspect stderr.log.')
            self.buffer.extend(chunk)
            if len(self.buffer) > MAX_FRAME_BYTES and b'\n' not in self.buffer:
                raise RuntimeError('Codex App Server frame exceeds 4 MiB; inspect private diagnostics.')

    def emit(self, event):
        self.events.write(json.dumps(event, ensure_ascii=False) + '\n')
        self.events.flush()

    def dispatch(self, message):
        method = message.get('method', '')
        params = message.get('params') or {}
        if 'id' in message and method:
            # Auto review is configured in the server. Never silently grant a client approval.
            self.send({'id': message['id'], 'error': {'code': -32601, 'message': 'Interactive client requests are unsupported by this manual runner.'}})
            raise RuntimeError('Codex requested an unsupported interactive action: ' + method[:150])
        if params.get('threadId') and params['threadId'] != self.thread:
            return
        if method == 'turn/started':
            if self.turn and self.turn != params['turn']['id']:
                raise RuntimeError('Codex started an unexpected turn; no message retargeting performed.')
            self.turn = params['turn']['id']
            self.on_turn()
        elif method == 'turn/completed':
            if params['turn']['id'] == self.turn:
                self.completed = params['turn']
                self.emit({'type': 'turn.completed' if self.completed['status'] == 'completed' else 'turn.failed', 'error': self.completed.get('error')})
        elif method in {'item/started', 'item/completed'}:
            item = dict(params['item'])
            kind = item.get('type')
            item['type'] = {'agentMessage': 'agent_message', 'commandExecution': 'command_execution',
                            'fileChange': 'file_change', 'mcpToolCall': 'mcp_tool_call'}.get(kind, kind)
            if kind == 'commandExecution':
                item['aggregated_output'] = item.pop('aggregatedOutput', '') or ''
                item['exit_code'] = item.pop('exitCode', None)
            if kind == 'agentMessage' and method == 'item/completed':
                if len(item.get('text', '').encode('utf-8')) > 65536 and item.get('phase') == 'final_answer':
                    raise RuntimeError('Structured result exceeds 64 KiB.')
                if item.get('phase') in (None, 'final_answer'):
                    self.final = item.get('text', '')
            self.emit({'type': method.replace('/', '.'), 'item': item})
        elif method == 'turn/plan/updated':
            self.emit({'type': 'item.updated', 'item': {'id': 'plan', 'type': 'todo_list', 'items': [{'text': step['step'], 'completed': step['status'] == 'completed'} for step in params.get('plan', [])]}})
        elif method == 'error':
            self.emit({'type': 'error', 'message': (params.get('error') or {}).get('message', 'Codex error')})

    def request(self, method, params, timeout=30):
        self.sequence += 1
        ident = self.sequence
        self.send({'id': ident, 'method': method, 'params': params})
        deadline = time.monotonic() + timeout
        while True:
            message = self.receive(max(0, deadline - time.monotonic()))
            if message is None:
                raise TimeoutError('Codex did not acknowledge ' + method + '; no automatic retry performed.')
            if message.get('id') == ident and 'method' not in message:
                if 'error' in message:
                    raise Rejected('Codex rejected ' + method + ': ' + str(message['error'].get('message', 'Protocol error'))[:1000])
                return message['result']
            self.dispatch(message)

    def close(self):
        # All children share this owned process group, including pending commands.
        self.selector.close()
        try:
            self.process.stdin.close()
        except BrokenPipeError:
            pass
        for sig, seconds in [(signal.SIGTERM, 5), (signal.SIGKILL, 5)]:
            try:
                os.killpg(self.process.pid, sig)
            except ProcessLookupError:
                break
            try:
                self.process.wait(timeout=seconds)
            except subprocess.TimeoutExpired:
                continue
        self.process.wait(timeout=5)
        self.process.stdout.close()


def execute_turn(repo, folder, prompt, model, reasoning, schema, lock_fd=None, journal=None, attempt_id='', resume_current=False):
    with (folder / 'events.jsonl').open('a') as events, (folder / 'stderr.log').open('a') as errors:
        server = None
        try:
            # Do not lose the child identity to SIGINT between spawn and cleanup registration.
            previous_mask = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGINT})
            try:
                server = AppServer(repo, errors, events, lock_fd)
            finally:
                signal.pthread_sigmask(signal.SIG_SETMASK, previous_mask)
            server.request('initialize', {'clientInfo': {'name': 'vibeeasy_runner', 'version': '1.0.0'}})
            server.send({'method': 'initialized', 'params': {}})
            settings = dict(cwd=str(repo.resolve()), model=model, approvalPolicy='on-request',
                            approvalsReviewer='auto_review', sandbox='workspace-write')
            source = ''
            if journal:
                attempt = journal.attempt(attempt_id)
                source = attempt_id if resume_current else (journal.run(attempt['run_id'])['resume_attempt_id'] if attempt['ordinal'] == 1 else '')
            if source:
                thread_id = journal.attempt(source)['thread_id'] or journal.session_thread(source)
                if not thread_id:
                    raise ValueError('The previous attempt has no recorded Codex session to resume.')
                metadata = server.request('thread/read', {'threadId': thread_id, 'includeTurns': False})['thread']
                if Path(metadata['cwd']).resolve() != repo.resolve():
                    raise ValueError('Saved conversation belongs to a different checkout.')
                if metadata.get('status', {}).get('type') == 'active':
                    raise ValueError('Saved conversation is still active. Stop its owner before resuming.')
                thread = server.request('thread/resume', dict(settings, threadId=thread_id, excludeTurns=True))['thread']
            else:
                thread = server.request('thread/start', settings)['thread']
            if source and thread['id'] != thread_id:
                raise RuntimeError('Codex resumed a different thread than requested.')
            server.thread = thread['id']
            server.emit({'type': 'thread.started', 'thread_id': server.thread})
            if journal:
                journal.bind_session(attempt_id, server.thread)
                server.on_turn = lambda: journal.bind_session(attempt_id, server.thread, server.turn)
            response = server.request('turn/start', {'threadId': server.thread, 'input': [{'type': 'text', 'text': prompt}],
                                                    'effort': reasoning, 'outputSchema': schema})
            if server.turn and server.turn != response['turn']['id']:
                raise RuntimeError('Codex returned a different turn than announced.')
            server.turn = response['turn']['id']
            server.on_turn()
            while server.completed is None:
                message = journal.claim_message(attempt_id) if journal else {}
                if message:
                    try:
                        acknowledgement = server.request('turn/steer', {'threadId': message['thread_id'], 'expectedTurnId': message['turn_id'],
                                                     'clientUserMessageId': message['id'], 'input': [{'type': 'text', 'text': message['text']}]})
                        if acknowledgement.get('turnId') != message['turn_id']:
                            raise RuntimeError('Codex acknowledged a different turn; delivery is unknown.')
                    except Rejected as error:
                        journal.settle_message(message['id'], 'rejected', str(error))
                    except Exception:
                        journal.settle_message(message['id'], 'unknown', 'Delivery acknowledgement lost; no automatic replay.')
                        raise
                    else:
                        journal.settle_message(message['id'], 'accepted', 'Codex accepted this message for the targeted turn.')
                    continue
                notification = server.receive(0.2)
                if notification:
                    server.dispatch(notification)
            if server.completed['status'] != 'completed':
                error = server.completed.get('error') or {}
                raise RuntimeError('Codex turn ' + server.completed['status'] + ': ' + str(error.get('message', 'No successful turn receipt.'))[:1000])
            if len(server.final.encode('utf-8')) > 65536:
                raise RuntimeError('Structured result exceeds 64 KiB.')
            (folder / 'result.json').write_text(server.final)
            if journal:
                journal.end_turn(attempt_id)
            return json.loads(server.final)
        except KeyboardInterrupt:
            if server and server.thread and server.turn:
                try:
                    server.request('turn/interrupt', {'threadId': server.thread, 'turnId': server.turn}, timeout=5)
                    deadline = time.monotonic() + 10
                    while server.completed is None and time.monotonic() < deadline:
                        message = server.receive(0.2)
                        if message:
                            server.dispatch(message)
                except Exception:
                    # Process-group cleanup below is still required if the RPC outcome is unknown.
                    pass
            (folder / 'interrupted.txt').write_text('Interrupted. Inspect source, owned processes and resources before resuming.\n')
            raise
        finally:
            if server:
                primary = sys.exc_info()[1]
                try:
                    server.close()
                except Exception as cleanup:
                    if primary is None:
                        raise
                    primary.add_note('App Server cleanup also failed: ' + str(cleanup)[:1000])
                    try:
                        errors.write('App Server cleanup also failed: ' + str(cleanup)[:1000] + '\n')
                        errors.flush()
                    except OSError as observation:
                        primary.add_note('Cleanup diagnostics failed: ' + str(observation)[:1000])
