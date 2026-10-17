#!/usr/bin/env python3
"""Offline runner regressions: python3 scripts/test-vibeeasy-run.py."""
import fcntl
import importlib.util
import contextlib
import io
import json
import os
from pathlib import Path
import signal
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("runner", Path(__file__).with_name("vibeeasy-run.py"))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
from runner_journal import Journal
import runner_validation
import runner_queue


class RunnerTests(unittest.TestCase):
    def test_default_complete_plan_uses_qualified_graph(self):
        self.assertEqual(runner_validation.CHECKS["complete"],
                         ["corepack", "pnpm", "check", "--summarize"])
        self.assertEqual(runner_validation.CHECKS["native-builds"],
                         ["corepack", "pnpm", "--filter", "@vibeeasy/platform", "exec", "vitest", "run", "--config", "vitest.builds-native.config.ts"])
        self.assertEqual(runner_validation.CHECKS["native-migrations"],
                         ["corepack", "pnpm", "--filter", "@vibeeasy/platform", "exec", "vitest", "run", "--config", "vitest.migrations-native.config.ts"])
        self.assertEqual(runner_validation.cases_for("native-builds", "Tests  17 passed (17)"), 17)
        self.assertEqual(runner_validation.cases_for("native-migrations", "Tests  3 passed (3)"), 3)
        self.assertEqual(runner_validation.CHECKS["native-inputs"],
                         ["corepack", "pnpm", "--filter", "@vibeeasy/platform", "exec", "vitest", "run",
                          "--config", "vitest.sandbox-native.config.ts", "tests/runtime/native/io.runtime.test.ts"])
        self.assertEqual(runner_validation.cases_for("native-inputs", "Tests  14 passed (14)"), 14)
        self.assertEqual(runner_validation.CHECKS["semantic-native"],
                         ["corepack", "pnpm", "--filter", "@vibeeasy/platform", "exec", "vitest", "run",
                          "--config", "vitest.sandbox-native.config.ts", "tests/runtime/native/io.runtime.test.ts",
                          "-t", "starts the actual image semantic role"])
        self.assertEqual(runner_validation.cases_for("semantic-native", "Tests  1 passed (1)"), 1)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / "repo"
        self.remote = self.root / "remote.git"
        self.call("git", "init", "--bare", str(self.remote))
        self.call("git", "init", "-b", "main", str(self.repo))
        self.git("config", "user.name", "Runner tests")
        self.git("config", "user.email", "runner@example.invalid")
        (self.repo / "source").write_text("base\n")
        self.git("add", "source")
        self.git("commit", "-m", "baseline")
        self.git("remote", "add", "origin", str(self.remote))
        self.git("push", "-u", "origin", "main")

    def call(self, *args, cwd=None):
        return subprocess.check_output(args, cwd=cwd, text=True, stderr=subprocess.DEVNULL).strip()

    def git(self, *args):
        return self.call("git", *args, cwd=self.repo)

    def result(self):
        return {"local_checks_passed": True, "commit_sha": self.git("rev-parse", "HEAD")}

    def test_turbo_report_preserves_executed_and_reused_nodes(self):
        runs = self.repo / '.turbo/runs'
        runs.mkdir(parents=True)
        (runs / 'sample.json').write_text(json.dumps({
            'execution': {'command': 'turbo run check:repo', 'exitCode': 0,
                          'failed': 0, 'attempted': 2},
            'tasks': [
                {'taskId': '//#check:repo', 'execution': {'exitCode': 0},
                 'cache': {'status': 'MISS', 'local': False, 'remote': False}},
                {'taskId': '@vibeeasy/config#test', 'execution': {'exitCode': 0},
                 'cache': {'status': 'HIT', 'local': True, 'remote': False}},
            ],
        }))
        count, report = runner_validation.turbo_report(self.repo, self.root, set())
        self.assertEqual(count, 2)
        result = json.loads((self.root / report).read_text())
        self.assertEqual([(item['id'], item['cache']['status']) for item in result['tasks']],
                         [('//#check:repo', 'MISS'), ('@vibeeasy/config#test', 'HIT')])

    def test_dirty_start_preserves_staged_unstaged_and_untracked_work(self):
        (self.repo / "source").write_text("staged\n")
        self.git("add", "source")
        (self.repo / "source").write_text("unstaged\n")
        extra = self.repo / "untracked"
        extra.write_bytes(b"preserve\x00bytes")
        before = (self.git("diff", "--cached"), self.git("diff"), self.git("status", "--porcelain"))
        self.assertEqual(runner.preflight(self.repo), ("main", "origin/main"))
        self.assertEqual(before, (self.git("diff", "--cached"), self.git("diff"), self.git("status", "--porcelain")))
        self.assertEqual(extra.read_bytes(), b"preserve\x00bytes")

    def test_completion_still_rejects_uncommitted_changes(self):
        (self.repo / "source").write_text("unfinished\n")
        with self.assertRaisesRegex(RuntimeError, "uncommitted"):
            runner.verify_delivery(self.repo, self.result(), "main", "origin/main")

    def test_existing_completion_commit_can_finish_publication(self):
        (self.repo / "source").write_text("complete\n")
        self.git("commit", "-am", "completed task")
        result = self.result()
        with self.assertRaises(subprocess.CalledProcessError):
            runner.verify_delivery(self.repo, result, "main", "origin/main")
        self.git("push")
        runner.verify_delivery(self.repo, result, "main", "origin/main")
        self.assertEqual(self.git("rev-parse", "HEAD"), result["commit_sha"])

    def test_failed_checks_and_wrong_commit_do_not_advance(self):
        result = self.result()
        result["local_checks_passed"] = False
        with self.assertRaisesRegex(RuntimeError, "checks"):
            runner.verify_delivery(self.repo, result, "main", "origin/main")
        result = self.result()
        result["commit_sha"] = "a" * 40
        with self.assertRaisesRegex(RuntimeError, "HEAD"):
            runner.verify_delivery(self.repo, result, "main", "origin/main")

    def validation_fixture(self):
        (self.repo / 'tasks').mkdir()
        task = 'tasks/9-fixture.md'
        (self.repo / task).write_text('# Task 9 — Fixture\n\n**Kind:** implementation\n**Status:** planned\n**Depends on:** none\n\n```runner-validation\n{"checks":["complete"]}\n```\n\n## Completion record\nPending\n')
        manifest = dict(version=1, context='', history='', held=[], sections=[dict(title='Fixtures', context='',
            tasks=[dict(file=task, summary='Fixture', hold=None)])])
        (self.repo / 'tasks/queue.json').write_text(json.dumps(manifest))
        (self.repo / 'tasks/README.md').write_text(runner_queue.render(self.repo))
        script = self.repo / 'fixture.py'
        script.write_text('''import json
from pathlib import Path
print("1 successful")
failed = Path("source").read_text() == "fail\\n"
if not failed:
    folder = Path(".turbo/runs")
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "fixture.json").write_text(json.dumps({"execution":{"command":"turbo run check:repo","exitCode":0,"failed":0,"attempted":1},"tasks":[{"taskId":"//#check:repo","execution":{"exitCode":0}}]}))
raise SystemExit(int(failed))
''')
        (self.repo / '.gitignore').write_text('.turbo/\n')
        self.git('add', 'tasks/9-fixture.md', 'tasks/queue.json', 'tasks/README.md', 'fixture.py', '.gitignore')
        state = self.root / 'state'
        journal = Journal(state)
        run = journal.create_run('fixture', 'high', 1, task, '')
        aid = 'batches~' + run['id'] + '~task-001-fixture'
        folder = state / 'batches' / run['id'] / 'task-001-fixture'
        folder.mkdir(parents=True)
        journal.begin_attempt(run['id'], aid, 1, task)
        return task, journal, aid, folder

    def test_validation_uses_real_exit_and_rejects_fabricated_success(self):
        task, journal, aid, folder = self.validation_fixture()
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']):
            (self.repo / 'source').write_text('fail\n')
            outcome = runner_validation.run_checks(self.repo, folder, journal, aid, task)
            self.assertEqual(outcome.kind, 'repair')
            self.assertIn('command failed', outcome.detail)
            self.assertEqual(journal.validation(aid)[0]['exit_code'], 1)
            self.assertEqual(journal.validation(aid)[0]['cases'], 1)
            with self.assertRaisesRegex(ValueError, 'Previously failed required|cannot be removed'):
                journal.bind_validation(aid, [{'id': 'queue', 'argv': ['python3', '-B', 'scripts/test-runner-queue.py']}], 'other')
            (self.repo / 'source').write_text('pass\n')
            outcome = runner_validation.run_checks(self.repo, folder, journal, aid, task)
            self.assertEqual(outcome.kind, 'passed')
            digest = outcome.detail
            self.assertEqual(len(journal.validation(aid)), 2)
            self.assertEqual([row['status'] for row in journal.validation(aid)], ['failed', 'passed'])
            # Completion metadata is permitted, while source drift is rejected.
            (self.repo / task).write_text((self.repo / task).read_text().replace('Pending', 'Complete'))
            self.assertEqual(runner_validation.candidate_digest(self.repo, task, runner_validation.plan_for(self.repo, task)), digest)
            (self.repo / 'fixture.py').write_text((self.repo / 'fixture.py').read_text())
            self.assertEqual(runner_validation.candidate_digest(self.repo, task, runner_validation.plan_for(self.repo, task)), digest)
            (self.repo / 'source').write_text('different\n')
            self.assertNotEqual(runner_validation.candidate_digest(self.repo, task, runner_validation.plan_for(self.repo, task)), digest)

    def test_duplicate_validation_attaches_and_stale_pid_is_not_success(self):
        task, journal, aid, folder = self.validation_fixture()
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']):
            plan = runner_validation.plan_for(self.repo, task)
            digest = runner_validation.candidate_digest(self.repo, task, plan)
            first = journal.bind_validation(aid, plan, digest)
            again = journal.bind_validation(aid, plan, digest)
            self.assertEqual(first, again)
            journal.update_check(aid, 'complete', status='running', pid=os.getpid(), process_identity='stale')
            outcome = runner_validation.run_checks(self.repo, folder, journal, aid, task)
            self.assertEqual(outcome.kind, 'repair')
            self.assertIn('lost its terminal receipt', outcome.detail)
            self.assertEqual(journal.validation(aid)[0]['status'], 'interrupted')

    def test_unknown_required_check_remains_pending(self):
        task, journal, aid, folder = self.validation_fixture()
        path = self.repo / task
        path.write_text(path.read_text().replace('"complete"', '"native-fixture","complete"'))
        outcome = runner_validation.run_checks(self.repo, folder, journal, aid, task)
        self.assertEqual(outcome.kind, 'repair')
        self.assertIn('native-fixture', outcome.detail)
        self.assertEqual([(row['check_id'], row['status']) for row in journal.validation(aid)],
                         [('native-fixture', 'pending'), ('complete', 'pending')])

    def test_missing_later_check_preflights_before_complete_and_upgrades_only_pending_receipt(self):
        task, journal, aid, folder = self.validation_fixture()
        path = self.repo / task
        path.write_text(path.read_text().replace('"complete"', '"complete","fixture-native"'))
        outcome = runner_validation.run_checks(self.repo, folder, journal, aid, task)
        self.assertEqual(outcome.kind, 'repair')
        self.assertIn('fixture-native', outcome.detail)
        self.assertFalse(list(folder.glob('validation-*.log')))
        old = journal.validation(aid)
        self.assertEqual([(row['check_id'], row['status'], row['argv']) for row in old],
                         [('complete', 'pending', json.dumps(runner_validation.CHECKS['complete'])),
                          ('fixture-native', 'pending', '[]')])
        # Older supervisors could pass complete before discovering a later ID.
        journal.update_check(aid, 'complete', status='passed', cases=1, exit_code=0)
        old = journal.validation(aid)
        resolved = [{'id': 'complete', 'argv': runner_validation.CHECKS['complete']},
                    {'id': 'fixture-native', 'argv': ['python3', '-B', 'extra.py']}]
        newer = journal.bind_validation(aid, resolved, 'repaired-candidate')
        self.assertEqual([row['generation'] for row in newer], [2, 2])
        self.assertEqual([row['argv'] for row in old], [row['argv'] for row in journal.validation(aid)[:2]])
        self.assertEqual([row['status'] for row in journal.validation(aid)[:2]], ['passed', 'pending'])
        with self.assertRaisesRegex(ValueError, 'cannot change'):
            journal.bind_validation(aid, [resolved[0], {'id': 'fixture-native', 'argv': ['python3', '-B', 'other.py']}], 'new')
        with self.assertRaisesRegex(ValueError, 'removed or reordered'):
            journal.bind_validation(aid, list(reversed(resolved)), 'new')
        with self.assertRaisesRegex(ValueError, 'removed or reordered'):
            journal.bind_validation(aid, resolved[:1], 'new')
        journal.update_check(aid, 'complete', status='running', pid=os.getpid(), process_identity=runner_validation.process_identity())
        with self.assertRaisesRegex(RuntimeError, 'Live validation'):
            journal.bind_validation(aid, resolved, 'another-candidate')

    def test_stopped_unresolved_attempt_keeps_receipt_when_next_attempt_repairs(self):
        task, journal, aid, folder = self.validation_fixture()
        path = self.repo / task
        path.write_text(path.read_text().replace('"complete"', '"complete","fixture-native"'))
        first = runner_validation.run_checks(self.repo, folder, journal, aid, task)
        self.assertEqual(first.kind, 'repair')
        journal.finish_attempt(aid, 'blocked', first.detail)
        journal.update_run(journal.attempt(aid)['run_id'], status='blocked')
        next_run = journal.create_run('fixture', 'high', 1, task, 'Continue task 9')
        next_aid = 'batches~' + next_run['id'] + '~task-001-continued'
        next_folder = journal.state / 'batches' / next_run['id'] / 'task-001-continued'
        next_folder.mkdir(parents=True)
        journal.begin_attempt(next_run['id'], next_aid, 1, task)
        (self.repo / 'extra.py').write_text('print("Ran 1 test")\n')
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py'],
                        **{'fixture-native': ['python3', '-B', 'extra.py']}):
            result = runner_validation.run_checks(self.repo, next_folder, journal, next_aid, task)
        self.assertEqual(result.kind, 'passed')
        self.assertEqual([(row['generation'], row['check_id'], row['status']) for row in journal.validation(aid)],
                         [(1, 'complete', 'pending'), (1, 'fixture-native', 'pending')])
        self.assertEqual([row['status'] for row in journal.validation(next_aid)], ['passed', 'passed'])

    def test_zero_discovered_cases_cannot_accept_validation(self):
        task, journal, aid, folder = self.validation_fixture()
        (self.repo / 'empty.py').write_text('print("no tests selected")\n')
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'empty.py']):
            result = runner_validation.run_checks(self.repo, folder, journal, aid, task)
        self.assertEqual(result.kind, 'repair')
        self.assertIn('no cases discovered', result.detail)
        self.assertEqual(journal.validation(aid)[0]['status'], 'failed')

    def test_source_changed_during_real_check_cannot_accept_stale_candidate(self):
        task, journal, aid, folder = self.validation_fixture()
        script = self.repo / 'fixture.py'
        script.write_text(script.read_text().replace('raise SystemExit(int(failed))',
                                                    'Path("source").write_text("changed during validation\\n")\nraise SystemExit(int(failed))'))
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']):
            result = runner_validation.run_checks(self.repo, folder, journal, aid, task)
        self.assertEqual(result.kind, 'repair')
        self.assertIn('candidate changed during validation', result.detail)
        self.assertEqual(journal.validation(aid)[0]['status'], 'failed')

    def test_child_does_not_launch_bound_command_for_stale_candidate(self):
        task, journal, aid, folder = self.validation_fixture()
        marker = self.repo / 'launched'
        script = self.repo / 'stale.py'
        script.write_text('from pathlib import Path\nPath("launched").touch()\nprint("Ran 1 test")\n')
        plan = [{'id': 'complete', 'argv': ['python3', '-B', 'stale.py']}]
        child = Path(runner_validation.__file__).with_name('runner_validation_child.py')
        proc = subprocess.run([sys.executable, '-B', str(child), 'complete', '1', str(self.repo), str(folder), task,
                               '0' * 64, json.dumps(plan)], cwd=self.repo, capture_output=True, text=True)
        self.assertEqual(proc.returncode, 2)
        self.assertIn('before child launch', proc.stderr)
        self.assertFalse(marker.exists())
        self.assertFalse(list(folder.glob('validation-*.log')))

    def test_fabricated_model_complete_cannot_deliver_managed_task(self):
        task, journal, aid, folder = self.validation_fixture()
        value = dict(status='complete', task_file=task, summary='fabricated', commit_sha=self.git('rev-parse', 'HEAD'),
                     local_checks_passed=True, checks=['claimed'], next_action='')
        with patch.object(runner, 'execute', return_value=value), patch.object(runner, 'verify_delivery') as delivery:
            with self.assertRaisesRegex(RuntimeError, 'no runner-owned validation'):
                runner.managed_execute(self.repo, folder, 'Fixture', 'fixture', None, 'high', journal, aid, task, 'main', 'origin/main')
            self.assertEqual(journal.validation(aid), [])
        delivery.assert_not_called()

    def test_managed_no_work_and_unchanged_repair_stop_without_acceptance(self):
        task, journal, aid, folder = self.validation_fixture()
        result_value = dict(status='no_work', task_file=task, summary='I inspected only', commit_sha='',
                            local_checks_passed=False, checks=[], next_action='')
        with patch.object(runner, 'execute', return_value=result_value) as agent:
            result = runner.managed_execute(self.repo, folder, 'Implement', 'fixture', None, 'high', journal,
                                            aid, task, 'main', 'origin/main')
        self.assertEqual(result['status'], 'blocked')
        self.assertEqual(agent.call_count, 2)
        self.assertEqual(journal.validation(aid), [])
        self.assertIn('inspection-only no_work', agent.call_args_list[1].args[2])

    def test_unchanged_missing_registration_stops_after_one_repair_turn(self):
        task, journal, aid, folder = self.validation_fixture()
        path = self.repo / task
        path.write_text(path.read_text().replace('"complete"', '"complete","fixture-native"'))
        ready = dict(status='ready_for_validation', task_file=task, summary='ready', commit_sha='',
                     local_checks_passed=False, checks=[], next_action='')
        with patch.object(runner, 'execute', return_value=ready) as agent:
            result = runner.managed_execute(self.repo, folder, 'Implement', 'fixture', None, 'high', journal,
                                            aid, task, 'main', 'origin/main')
        self.assertEqual(result['status'], 'blocked')
        self.assertEqual(agent.call_count, 2)
        self.assertEqual([row['status'] for row in journal.validation(aid)], ['pending', 'pending'])
        self.assertFalse(list(folder.glob('validation-*.log')))

    def test_reported_real_blocker_stops_without_validation_or_replay(self):
        task, journal, aid, folder = self.validation_fixture()
        result_value = dict(status='needs_cloud', task_file=task, summary='Required provider unavailable',
                            commit_sha='', local_checks_passed=False, checks=[], next_action='Inspect access')
        with patch.object(runner, 'execute', return_value=result_value) as agent:
            result = runner.managed_execute(self.repo, folder, 'Implement', 'fixture', None, 'high', journal,
                                            aid, task, 'main', 'origin/main')
        self.assertEqual(result['status'], 'needs_cloud')
        agent.assert_called_once()
        self.assertEqual(journal.validation(aid), [])

    def test_existing_valid_completion_commit_publishes_without_new_turn_or_check(self):
        task, journal, aid, folder = self.validation_fixture()
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']):
            plan = runner_validation.plan_for(self.repo, task)
            digest = runner_validation.candidate_digest(self.repo, task, plan)
            journal.bind_validation(aid, plan, digest)
            journal.update_check(aid, 'complete', status='passed', started_at=time.time(), finished_at=time.time(), exit_code=0, cases=1)
            journal.set_phase(aid, 'delivery')
            path = self.repo / task
            path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete').replace('Pending', 'Passed'))
            manifest = json.loads((self.repo / 'tasks/queue.json').read_text())
            manifest['sections'][0]['tasks'] = []
            (self.repo / 'tasks/queue.json').write_text(json.dumps(manifest))
            (self.repo / 'tasks/README.md').write_text(runner_queue.render(self.repo))
            self.assertEqual(runner_validation.candidate_digest(self.repo, task, plan), digest)
            self.git('add', '.')
            self.git('commit', '-m', '9-fixture')
            self.assertNotEqual(self.git('rev-parse', 'HEAD'), self.call('git', '--git-dir', str(self.remote), 'rev-parse', 'refs/heads/main'))
            sha = runner.recover_publication(self.repo, journal, task, 'main', 'origin/main')
            self.assertEqual(sha, self.git('rev-parse', 'HEAD'))
            self.assertEqual(sha, self.call('git', '--git-dir', str(self.remote), 'rev-parse', 'refs/heads/main'))

    def test_interrupted_closeout_reuses_exact_passed_code_receipt(self):
        task, journal, aid, folder = self.validation_fixture()
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']):
            plan = runner_validation.plan_for(self.repo, task)
            digest = runner_validation.candidate_digest(self.repo, task, plan)
            journal.bind_validation(aid, plan, digest)
            journal.update_check(aid, 'complete', status='passed', started_at=time.time(), finished_at=time.time(), exit_code=0, cases=1)
            journal.set_phase(aid, 'closing')
            journal.finish_attempt(aid, 'interrupted')
            next_folder = folder.parent / 'task-002-fixture'
            next_folder.mkdir()
            next_aid = '~'.join(next_folder.relative_to(journal.state).parts)
            run_id = journal.attempt(aid)['run_id']
            journal.begin_attempt(run_id, next_aid, 2, task)
            turns = []
            def fake_turn(repo, location, prompt, *unused):
                turns.append(prompt)
                if len(turns) == 1:
                    self.assertIn('prior runner-owned receipt passed', prompt)
                    path = self.repo / task
                    path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete'))
                    manifest = json.loads((self.repo / 'tasks/queue.json').read_text())
                    manifest['sections'][0]['tasks'] = []
                    (self.repo / 'tasks/queue.json').write_text(json.dumps(manifest))
                    (self.repo / 'tasks/README.md').write_text(runner_queue.render(self.repo))
                return dict(status='ready_for_delivery' if len(turns) == 1 else 'complete', task_file=task,
                            summary='fixture', commit_sha=self.git('rev-parse', 'HEAD'), local_checks_passed=False,
                            checks=[], next_action='')
            with patch.object(runner, 'execute', side_effect=fake_turn), patch.object(runner, 'run_checks') as checks, \
                 patch.object(runner, 'metadata_closeout', return_value=(True, 'passed')), \
                 patch.object(runner, 'verify_delivery') as delivery:
                result = runner.managed_execute(self.repo, next_folder, 'Continue', 'fixture', None, 'high', journal,
                                                next_aid, task, 'main', 'origin/main')
            self.assertEqual(result['status'], 'complete')
            checks.assert_not_called()
            delivery.assert_called_once()
            self.assertEqual(journal.validation(next_aid)[0]['status'], 'reused')

    def test_supervisor_death_retains_child_and_reconciles_terminal_receipt(self):
        task, journal, aid, folder = self.validation_fixture()
        script = self.repo / 'fixture.py'
        script.write_text('''import json, os, time
from pathlib import Path
root = Path(os.environ["RUNNER_TEST_DIR"])
(root / "validation-ready").touch()
while not (root / "validation-release").exists():
    time.sleep(0.02)
folder = Path(".turbo/runs")
folder.mkdir(parents=True, exist_ok=True)
(folder / "fixture.json").write_text(json.dumps({"execution":{"command":"turbo run check:repo","exitCode":0,"failed":0,"attempted":1},"tasks":[{"taskId":"//#check:repo","execution":{"exitCode":0}}]}))
print("1 successful")
''')
        journal.set_phase(aid, 'validating')
        driver = self.root / 'validation-driver.py'
        driver.write_text('''import fcntl, pathlib, sys
sys.path.insert(0, sys.argv[1])
from runner_journal import Journal
import runner_validation
repo, state, folder, task, aid, lock_path = pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4]), sys.argv[5], sys.argv[6], pathlib.Path(sys.argv[7])
runner_validation.CHECKS['complete'] = ['python3', '-B', 'fixture.py']
with lock_path.open('a') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    runner_validation.run_checks(repo, folder, Journal(state), aid, task, lock.fileno())
''')
        lock_path = self.root / 'validation.lock'
        env = dict(os.environ, RUNNER_TEST_DIR=str(self.root))
        driver_process = subprocess.Popen([sys.executable, '-B', str(driver), str(Path(runner_validation.__file__).parent),
                                           str(self.repo), str(journal.state), str(folder), task, aid, str(lock_path)],
                                          env=env, stderr=subprocess.PIPE)
        try:
            deadline = time.monotonic() + 8
            while not (self.root / 'validation-ready').exists() or not journal.validation(aid) or journal.validation(aid)[0]['status'] != 'running':
                if driver_process.poll() is not None or time.monotonic() > deadline:
                    self.fail('Validation child did not start: ' + driver_process.stderr.read().decode())
                time.sleep(0.02)
            driver_process.kill()
            driver_process.wait(timeout=3)
            with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']):
                with self.assertRaisesRegex(RuntimeError, 'still running'):
                    runner_validation.run_checks(self.repo, folder, journal, aid, task)
            self.assertEqual(len(list(folder.glob('validation-1-complete-terminal.json'))), 0)
            with lock_path.open('a') as lock:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                (self.root / 'validation-release').touch()
                deadline = time.monotonic() + 8
                while True:
                    try:
                        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        break
                    except BlockingIOError:
                        if time.monotonic() > deadline:
                            self.fail('Validation child did not settle its inherited lock.')
                        time.sleep(0.02)
            runner_validation.reconcile_previous(journal, task)
            row = journal.validation(aid)[0]
            self.assertEqual(row['status'], 'passed')
            self.assertEqual(row['cases'], 1)
            self.assertEqual(journal.accepted_attempt(task, row['input_digest'], ['complete']), aid)
        finally:
            (self.root / 'validation-release').touch()
            rows = journal.validation(aid)
            if rows and rows[0]['pid'] and runner_validation.process_identity(rows[0]['pid']) == rows[0]['process_identity']:
                try:
                    os.killpg(rows[0]['pid'], signal.SIGTERM)
                except ProcessLookupError:
                    pass
            if driver_process.poll() is None:
                driver_process.kill()
                driver_process.wait()
            driver_process.stderr.close()

    def test_failed_local_check_repairs_then_closes_and_delivers_same_attempt(self):
        task, journal, aid, folder = self.validation_fixture()
        (self.repo / 'source').write_text('fail\n')
        turns = []
        def fake_turn(repo, location, prompt, *unused):
            self.assertEqual(location, folder)
            turns.append(prompt)
            if len(turns) == 1:
                status = 'ready_for_validation'
            elif len(turns) == 2:
                self.assertIn('command failed', prompt)
                (repo / 'source').write_text('pass\n')
                status = 'ready_for_validation'
            elif len(turns) == 3:
                self.assertIn('validation passed', prompt)
                path = repo / task
                path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete').replace('Pending', 'Passed'))
                manifest = json.loads((repo / 'tasks/queue.json').read_text())
                manifest['sections'][0]['tasks'] = []
                (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
                (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
                status = 'ready_for_delivery'
            else:
                self.assertIn('Commit only this task-owned candidate', prompt)
                self.git('add', '.')
                self.git('commit', '-m', '9-fixture')
                self.git('push')
                status = 'complete'
            return dict(status=status, task_file=task, summary='fixture', commit_sha=self.git('rev-parse', 'HEAD'),
                        local_checks_passed=False, checks=[], next_action='')
        with patch.dict(runner_validation.CHECKS, complete=['python3', '-B', 'fixture.py']), \
             patch.object(runner, 'execute', side_effect=fake_turn), \
             patch.object(runner, 'metadata_closeout', return_value=(True, 'passed')):
            result = runner.managed_execute(self.repo, folder, 'Implement', 'fixture', None, 'high', journal,
                                            aid, task, 'main', 'origin/main')
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(len(turns), 4)
        self.assertEqual([row['status'] for row in journal.validation(aid)], ['failed', 'passed'])
        self.assertEqual(journal.attempt(aid)['coding_turns'], 2)
        self.assertEqual(journal.attempt(aid)['repair_cycles'], 1)
        self.assertEqual(self.git('rev-parse', 'HEAD'), self.call('git', '--git-dir', str(self.remote), 'rev-parse', 'refs/heads/main'))

    def test_missing_registration_repairs_on_disk_then_runs_real_checks_and_delivers(self):
        task, journal, aid, folder = self.validation_fixture()
        path = self.repo / task
        path.write_text(path.read_text().replace('"complete"', '"complete","fixture-native"'))
        (self.repo / 'extra.py').write_text('print("Ran 1 test")\n')
        scripts = self.repo / 'scripts'
        scripts.mkdir()
        shutil.copyfile(Path(runner_queue.__file__), scripts / 'runner_queue.py')
        registry_file = self.root / 'runner_validation_fixture.py'
        registry_file.write_text(Path(runner_validation.__file__).read_text() +
                                 "\nCHECKS['complete'] = ['python3', '-B', 'fixture.py']\n")
        shutil.copyfile(Path(runner_validation.__file__).with_name('runner_validation_child.py'),
                        self.root / 'runner_validation_child.py')
        sys.path.insert(0, str(self.root))
        self.addCleanup(lambda: sys.path.remove(str(self.root)))
        spec = importlib.util.spec_from_file_location('runner_validation_fixture', registry_file)
        registry = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = registry
        self.addCleanup(lambda: sys.modules.pop(spec.name, None))
        spec.loader.exec_module(registry)
        binary = self.root / 'bin'
        binary.mkdir()
        corepack = binary / 'corepack'
        corepack.write_text('#!/bin/sh\nif [ "$1" = --version ]; then echo fixture-corepack; exit 0; fi\n[ "$1" = pnpm ] && [ "$2" = docs:check ]\n')
        corepack.chmod(0o755)
        turns = []
        def agent_turn(repo, location, message, *unused):
            turns.append(message)
            if len(turns) == 1:
                status = 'ready_for_validation'
            elif len(turns) == 2:
                self.assertIn('fixture-native', message)
                self.assertFalse(list(folder.glob('validation-*.log')))
                registry_file.write_text(registry_file.read_text() +
                                         "CHECKS['fixture-native'] = ['python3', '-B', 'extra.py']\n")
                status = 'ready_for_validation'
            elif len(turns) == 3:
                self.assertIn('validation passed', message, (folder / 'validation-2-complete-child.log').read_text() if (folder / 'validation-2-complete-child.log').exists() else '')
                path.write_text(path.read_text().replace('**Status:** planned', '**Status:** complete'))
                manifest = json.loads((repo / 'tasks/queue.json').read_text())
                manifest['sections'][0]['tasks'] = []
                (repo / 'tasks/queue.json').write_text(json.dumps(manifest))
                (repo / 'tasks/README.md').write_text(runner_queue.render(repo))
                status = 'ready_for_delivery'
            else:
                self.assertIn('Commit only this task-owned candidate', message)
                self.git('add', '.')
                self.git('commit', '-m', '9-fixture')
                self.git('push')
                status = 'complete'
            return dict(status=status, task_file=task, summary='fixture', commit_sha=self.git('rev-parse', 'HEAD'),
                        local_checks_passed=False, checks=[], next_action='')
        with patch.dict(os.environ, PATH=str(binary) + os.pathsep + os.environ['PATH'],
                        PYTHONPATH=str(Path(runner_validation.__file__).parent)), \
             patch.object(runner, 'execute', side_effect=agent_turn), \
             patch.object(runner, 'plan_for', side_effect=registry.plan_for), \
             patch.object(runner, 'run_checks', side_effect=registry.run_checks):
            result = runner.managed_execute(self.repo, folder, 'Implement', 'fixture', None, 'high', journal,
                                            aid, task, 'main', 'origin/main')
            registry_file.write_text(registry_file.read_text() +
                                     "CHECKS['complete'] = ['python3', '-B', 'other.py']\n")
            changed = registry.run_checks(self.repo, folder, journal, aid, task)
            self.assertEqual(changed.kind, 'repair')
            self.assertIn('bound validation command cannot change', changed.detail)
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(len(turns), 4)
        self.assertEqual([(row['generation'], row['check_id'], row['status']) for row in journal.validation(aid)],
                         [(1, 'complete', 'pending'), (1, 'fixture-native', 'pending'),
                          (2, 'complete', 'passed'), (2, 'fixture-native', 'passed')])
        self.assertTrue((folder / 'metadata-docs.log').exists())
        self.assertEqual(self.git('rev-parse', 'HEAD'), self.call('git', '--git-dir', str(self.remote), 'rev-parse', 'refs/heads/main'))

    def test_watcher_displays_recorded_settings_and_keeps_legacy_unknown(self):
        try:
            import rich
        except ImportError:
            self.skipTest("Install python3-rich for the display regression")
        folder = self.root / "display"
        folder.mkdir()
        events = folder / "events.jsonl"
        events.write_text(json.dumps({"type": "thread.started", "thread_id": "fixture"}) + "\n")
        metadata = folder / "display.json"
        for recorded in (True, False):
            value = {"model": "fixture-model", "task": "tasks/521-platform-owned-database-lifetimes.md"}
            if recorded:
                value.update(reasoning_effort=runner.REASONING_EFFORT, permission_mode=runner.PERMISSION_MODE)
            metadata.write_text(json.dumps(value))
            output = io.StringIO()
            stop = threading.Event()
            stop.set()
            with contextlib.redirect_stdout(output):
                runner.watch_events(stop, fixed_file=events)
            text = output.getvalue()
            self.assertIn("fixture-model", text)
            self.assertIn("Reasoning", text)
            self.assertIn("Permissions", text)
            if recorded:
                self.assertIn("high", text)
                self.assertIn("Approve for me", text)
                self.assertIn("workspace-write", text)
            else:
                self.assertIn("not recorded", text)
                self.assertNotIn("Approve for me", text)

    def test_launched_child_keeps_lock_if_runner_dies(self):
        # A real child process stands in for the CLI; no model/API is called.
        binary = self.root / "bin"
        binary.mkdir()
        fake = binary / "codex"
        fake.write_text("""#!/usr/bin/env python3
import json, os, pathlib, sys, time
root = pathlib.Path(os.environ['RUNNER_TEST_DIR'])
# The app-server process retains the inherited runner lock even before handshake.
(root / 'child.pid').write_text(str(os.getpid()))
while not (root / 'release').exists(): time.sleep(0.02)
""")
        fake.chmod(0o700)
        folder = self.root / "logs"
        folder.mkdir()
        driver = self.root / "driver.py"
        driver.write_text("""import fcntl, importlib.util, pathlib, sys
spec=importlib.util.spec_from_file_location('runner', sys.argv[1]); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
root=pathlib.Path(sys.argv[2])
with (root/'lock').open('w') as lock:
 fcntl.flock(lock, fcntl.LOCK_EX)
 m.execute(root/'repo', root/'logs', 'fixture', 'fixture', lock.fileno())
""")
        env = dict(os.environ, PATH=str(binary) + ":" + os.environ["PATH"], RUNNER_TEST_DIR=str(self.root))
        driver_process = subprocess.Popen([sys.executable, "-B", str(driver), str(Path(runner.__file__).resolve()), str(self.root)],
                                          env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        child_pid = None
        try:
            deadline = time.monotonic() + 8
            while not (self.root / "child.pid").exists():
                if driver_process.poll() is not None:
                    self.fail(driver_process.stderr.read().decode())
                if time.monotonic() > deadline:
                    self.fail("Fixture CLI did not start")
                time.sleep(0.02)
            child_pid = int((self.root / "child.pid").read_text())
            driver_process.kill()
            driver_process.wait(timeout=3)
            with (self.root / "lock").open("a") as lock:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                (self.root / "release").touch()
                deadline = time.monotonic() + 5
                while True:
                    try:
                        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        break
                    except BlockingIOError:
                        if time.monotonic() > deadline:
                            self.fail("Lock remained held after the CLI exited")
                        time.sleep(0.02)
        finally:
            if driver_process.poll() is None:
                driver_process.kill()
                driver_process.wait()
            driver_process.stderr.close()
            if child_pid:
                try:
                    os.kill(child_pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass


if __name__ == "__main__":
    unittest.main(verbosity=2)
