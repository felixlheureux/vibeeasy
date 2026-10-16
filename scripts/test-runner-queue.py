#!/usr/bin/env python3
"""Offline admission/journal proof: python3 -B scripts/test-runner-queue.py."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest

from runner_journal import Journal
import runner_queue as queue


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.repo = Path(self.temp.name)
        (self.repo / 'tasks').mkdir()
        self.task('9-first.md')
        self.task('2-second.md', depends='[9](9-first.md)')
        self.manifest = dict(version=1, context='', history='', held=[], sections=[dict(title='Work', context='', tasks=[dict(file='tasks/' + name, summary='Work', hold=None) for name in ['9-first.md', '2-second.md']])])
        self.save()

    def task(self, name, status='planned', kind='implementation', depends='none'):
        (self.repo / 'tasks' / name).write_text(f'# Task {name}\n\n**Kind:** {kind}\n**Status:** {status}\n**Depends on:** {depends}\n\n## Evidence\n')

    def save(self):
        (self.repo / 'tasks/queue.json').write_text(json.dumps(self.manifest))

    def test_order_and_dependencies_come_from_manifest_and_task_metadata(self):
        (self.repo / 'tasks/README.md').write_text('[999](999-parent.md)\n[2](2-second.md)')
        self.assertEqual(queue.select(self.repo), 'tasks/9-first.md')
        with self.assertRaisesRegex(queue.QueueError, 'cannot skip'):
            queue.select(self.repo, 'tasks/2-second.md')
        self.task('9-first.md', status='complete')
        self.assertEqual(queue.select(self.repo), 'tasks/2-second.md')
        self.task('2-second.md', status='complete', depends='[9](9-first.md)')
        self.assertEqual(queue.select(self.repo), '')

    def test_hold_and_blocked_predecessor_stop_the_whole_sequence(self):
        self.manifest['sections'][0]['tasks'][0]['hold'] = 'Human review required'
        self.save()
        with self.assertRaisesRegex(queue.QueueError, 'Human review required'):
            queue.select(self.repo)
        with self.assertRaises(queue.QueueError):
            queue.select(self.repo, 'tasks/2-second.md')
        self.manifest['sections'][0]['tasks'][0]['hold'] = None
        self.save()
        self.task('9-first.md', status='blocked')
        with self.assertRaisesRegex(queue.QueueError, 'blocked'):
            queue.select(self.repo)

    def test_unmet_external_dependency_is_not_skipped(self):
        self.task('7-external.md')
        self.task('9-first.md', depends='[7](7-external.md)')
        with self.assertRaisesRegex(queue.QueueError, 'waits for tasks/7-external.md: planned'):
            queue.select(self.repo)

    def test_blocked_work_can_be_retried_without_advancing_or_lifting_holds(self):
        name = 'tasks/9-first.md'
        self.task('9-first.md', status='blocked')
        self.assertEqual(queue.select(self.repo, requested=name), name)
        self.assertEqual(queue.select(self.repo, resume=name), name)
        self.assertEqual(queue.select(self.repo, retry_blocked=True), name)
        with self.assertRaisesRegex(queue.QueueError, 'blocked'):
            queue.select(self.repo)
        with self.assertRaisesRegex(queue.QueueError, 'cannot skip'):
            queue.select(self.repo, requested='tasks/2-second.md')
        self.task('7-external.md')
        self.task('9-first.md', status='blocked', depends='[7](7-external.md)')
        with self.assertRaisesRegex(queue.QueueError, 'waits for'):
            queue.select(self.repo, resume=name)
        self.task('9-first.md', status='suspended')
        with self.assertRaisesRegex(queue.QueueError, 'suspended'):
            queue.select(self.repo, resume=name)
        self.task('9-first.md', status='blocked')
        self.manifest['sections'][0]['tasks'][0]['hold'] = 'Human review'
        self.save()
        for kwargs in [dict(requested=name), dict(resume=name), dict(retry_blocked=True)]:
            with self.assertRaisesRegex(queue.QueueError, 'Human review'):
                queue.select(self.repo, **kwargs)

    def test_resume_preserves_assignment_even_when_completion_needs_publication(self):
        self.task('9-first.md', status='complete')
        self.assertEqual(queue.select(self.repo, resume='tasks/9-first.md'), 'tasks/9-first.md')
        with self.assertRaisesRegex(queue.QueueError, 'must be continued'):
            queue.select(self.repo, 'tasks/2-second.md', 'tasks/9-first.md')
        self.manifest['sections'][0]['tasks'][0]['hold'] = 'Stop this task'
        self.save()
        with self.assertRaisesRegex(queue.QueueError, 'Stop this task'):
            queue.select(self.repo, resume='tasks/9-first.md')

    def test_noncanonical_or_ambiguous_metadata_never_launches(self):
        path = self.repo / 'tasks/9-first.md'
        original = path.read_text()
        for changed in [original.replace('planned', 'planned, probably'), original + '\n', original.replace('implementation', 'plan'), original.replace('**Depends on:** none', '**Depends on:** ask someone')]:
            if changed == original + '\n':
                changed = original.replace('## Evidence', '**Status:** complete\n\n## Evidence')
            path.write_text(changed)
            with self.assertRaises(queue.QueueError):
                queue.select(self.repo)

    def test_manifest_duplicates_cycles_paths_and_versions_fail_closed(self):
        path = self.repo / 'tasks/queue.json'
        self.manifest['sections'][0]['tasks'].append(self.manifest['sections'][0]['tasks'][0])
        self.save()
        with self.assertRaisesRegex(queue.QueueError, 'Duplicate queue'):
            queue.load(self.repo)
        self.manifest['sections'][0]['tasks'].pop()
        self.save()
        self.task('9-first.md', depends='[2](2-second.md)')
        with self.assertRaisesRegex(queue.QueueError, 'cycle'):
            queue.load(self.repo)
        self.task('9-first.md')
        path.write_text(path.read_text().replace('"version": 1', '"version": 1, "version": 2'))
        with self.assertRaisesRegex(queue.QueueError, 'Duplicate manifest key'):
            queue.load(self.repo)
        self.manifest['version'] = 2
        self.save()
        with self.assertRaisesRegex(queue.QueueError, 'version'):
            queue.load(self.repo)
        self.manifest['version'] = 1
        self.manifest['sections'][0]['tasks'][0]['file'] = 'tasks/../secret.md'
        self.save()
        with self.assertRaises(queue.QueueError):
            queue.load(self.repo)

    def test_generated_table_detects_order_and_hold_drift(self):
        text = queue.render(self.repo)
        self.assertLess(text.index('](9-first.md)'), text.index('](2-second.md)'))
        self.manifest['sections'][0]['tasks'][0]['hold'] = 'Wait for operator'
        self.save()
        self.assertNotEqual(queue.render(self.repo), text)
        self.assertIn('Wait for operator', queue.render(self.repo))


class JournalTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.state = Path(self.temp.name)
        self.journal = Journal(self.state)
        self.run = self.journal.create_run('fixture-model', 'high', 2, 'tasks/9-first.md', 'Original note')

    def test_restart_preserves_assignment_pending_notes_and_immutable_snapshot(self):
        row = self.journal.begin_attempt(self.run['id'], 'task-fixture', 1, 'tasks/9-first.md')
        self.journal.update_run(self.run['id'], notes='Next instruction')
        restarted = Journal(self.state)
        self.assertEqual(restarted.attempt(row['id'])['instructions'], 'Original note')
        self.assertEqual(restarted.pending()['task'], 'tasks/9-first.md')
        self.assertEqual(restarted.pending()['notes'], 'Next instruction')
        self.assertEqual(restarted.path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(list(self.state.glob('*.json')), [])

    def test_stop_commits_before_admission_and_prevents_another_attempt(self):
        self.journal.update_run(self.run['id'], stop_requested=1)
        self.assertIsNone(self.journal.begin_attempt(self.run['id'], 'task-stopped', 1, 'tasks/9-first.md'))
        self.assertEqual(self.journal.attempts(), [])

    def test_cancel_pending_stop_allows_admission_without_changing_work(self):
        self.journal.request_stop(self.run['id'])
        self.journal.cancel_stop(self.run['id'])
        self.journal.cancel_stop(self.run['id'])  # Duplicate cancellation is harmless.
        self.assertFalse(self.journal.stop_if_requested(self.run['id']))
        row = self.journal.begin_attempt(self.run['id'], 'task-continued', 1, 'tasks/9-first.md')
        self.assertEqual(row['instructions'], 'Original note')
        self.assertEqual(self.journal.run(self.run['id'])['stop_requested'], 0)

    def test_consumed_stop_cannot_be_canceled_at_either_admission_boundary(self):
        self.journal.request_stop(self.run['id'])
        self.assertTrue(self.journal.stop_if_requested(self.run['id']))
        with self.assertRaises(ValueError):
            self.journal.cancel_stop(self.run['id'])
        other = self.journal.create_run('fixture-model', 'high', 2, 'tasks/9-first.md', 'Next run')
        self.journal.request_stop(other['id'])
        self.assertIsNone(self.journal.begin_attempt(other['id'], 'task-never-started', 1, 'tasks/9-first.md'))
        with self.assertRaises(ValueError):
            self.journal.cancel_stop(other['id'])
        self.assertEqual(self.journal.run(other['id'])['status'], 'stopped')

    def test_interrupt_cannot_be_canceled_or_downgraded_to_pending_stop(self):
        self.assertTrue(self.journal.request_stop(self.run['id'], interrupt=True))
        self.assertFalse(self.journal.request_stop(self.run['id']))
        with self.assertRaises(ValueError):
            self.journal.cancel_stop(self.run['id'])
        self.assertEqual(self.journal.run(self.run['id'])['stop_requested'], 2)

    def test_cancel_and_stop_checkpoint_have_one_atomic_winner(self):
        self.journal.request_stop(self.run['id'])
        barrier = threading.Barrier(2)
        def cancel():
            barrier.wait()
            try:
                self.journal.cancel_stop(self.run['id'])
                return True
            except ValueError:
                return False
        def checkpoint():
            barrier.wait()
            return self.journal.stop_if_requested(self.run['id'])
        with ThreadPoolExecutor(max_workers=2) as executor:
            canceled = executor.submit(cancel)
            stopped = executor.submit(checkpoint)
            results = canceled.result(), stopped.result()
        self.assertIn(results, {(True, False), (False, True)})
        row = self.journal.run(self.run['id'])
        self.assertEqual((row['status'], row['stop_requested']), ('starting', 0) if results[0] else ('stopped', 1))

    def test_concurrent_attempt_admission_has_one_winner(self):
        def admit(index):
            try:
                return bool(Journal(self.state).begin_attempt(self.run['id'], f'task-{index}', 1, 'tasks/9-first.md'))
            except sqlite3.IntegrityError:
                return False
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(admit, [1, 2])), [False, True])
        self.assertEqual(len(self.journal.attempts()), 1)

    def test_concurrent_run_admission_has_one_reservation(self):
        self.journal.update_run(self.run['id'], status='complete')
        def admit(index):
            try:
                Journal(self.state).create_run('fixture', 'high', 1, 'tasks/9-first.md', '')
                return True
            except sqlite3.IntegrityError:
                return False
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(admit, [1, 2])), [False, True])
        self.assertEqual(self.journal.run(self.run['id'])['status'], 'complete')

    def test_failed_delivery_retains_assignment_and_only_verified_completion_releases_it(self):
        self.journal.begin_attempt(self.run['id'], 'task-fixture', 1, 'tasks/9-first.md')
        self.journal.finish_attempt('task-fixture', 'failed', 'Remote does not contain the commit')
        self.journal.update_run(self.run['id'], status='failed')
        self.assertEqual(Journal(self.state).pending()['task'], 'tasks/9-first.md')
        self.journal.finish_attempt('task-fixture', 'complete', commit_sha='a' * 40)
        self.assertEqual(self.journal.pending(), {})


if __name__ == '__main__':
    unittest.main(verbosity=2)
