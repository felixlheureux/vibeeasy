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
import subprocess
import sys
import tempfile
import threading
import time
import unittest

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("runner", Path(__file__).with_name("vibeeasy-run.py"))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class RunnerTests(unittest.TestCase):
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
sys.stdin.read()
(root / 'child.pid').write_text(str(os.getpid()))
while not (root / 'release').exists(): time.sleep(0.02)
path = pathlib.Path(sys.argv[sys.argv.index('--output-last-message') + 1])
path.write_text(json.dumps({'status':'blocked','task_file':'','summary':'fixture','commit_sha':'','local_checks_passed':False,'checks':[],'next_action':'fixture'}))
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
