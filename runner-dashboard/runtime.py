"""Local run ownership, systemd adapter and bounded private log projections."""
from contextlib import contextmanager
from dataclasses import dataclass
import fcntl
import hashlib
import heapq
import json
import os
from pathlib import Path
import re
import subprocess
import time
import uuid

import tasks

ACTIVE = {"active", "activating", "deactivating", "reloading"}
FINAL = {"complete", "failed", "interrupted", "stopped", "blocked", "needs_cloud", "no_work"}
TAIL_BYTES = 128 * 1024


def read_json(path):
    try:
        with path.open("rb") as source:
            data = source.read(65537)
        if len(data) > 65536:
            raise ValueError(f"Record exceeds 64 KiB: {path.name}")
        value = json.loads(data)
        if not isinstance(value, dict):
            raise ValueError(f"Expected an object record: {path.name}")
        return value
    except FileNotFoundError:
        return {}


def write(path, value):
    temporary = path.with_name(path.name + ".new")
    temporary.write_text(json.dumps(value, indent=2))
    temporary.chmod(0o600)
    temporary.replace(path)


def write_text(path, value):
    temporary = path.with_name(path.name + ".new")
    temporary.write_text(value)
    temporary.chmod(0o600)
    temporary.replace(path)


def tail(path, limit=TAIL_BYTES):
    try:
        with path.open("rb") as source:
            size = source.seek(0, 2)
            source.seek(max(0, size - limit))
            data = source.read(limit)
        return data.decode("utf-8", errors="replace"), size, size > limit
    except FileNotFoundError:
        return "", 0, False


@dataclass
class Config:
    repo: Path
    user: str
    origin: str
    csrf: str
    python: str
    state: Path | None = None
    port: int = 8080

    def __post_init__(self):
        self.repo = self.repo.resolve(strict=True)
        if self.state is None:
            key = hashlib.sha256(str(self.repo).encode()).hexdigest()[:12]
            self.state = Path.home() / ".local/state/vibeeasy-run" / key
        self.state = self.state.resolve()
        self.state.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.state.chmod(0o700)
        (self.state / "batches").mkdir(exist_ok=True, mode=0o700)


class Systemd:
    def inspect(self, unit):
        result = subprocess.run(["systemctl", "--user", "show", unit,
                                 "--property=LoadState,ActiveState,SubState,Result,ExecMainStatus"],
                                capture_output=True, text=True, timeout=10)
        fields = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
        if result.returncode and fields.get("LoadState") != "not-found":
            raise RuntimeError("Cannot inspect user systemd. Check journalctl --user -u vibeeasy-dashboard.")
        return fields

    def launch(self, config, folder, request, lock_fd):
        command = ["systemd-run", "--user", "--quiet", "--expand-environment=no", "--unit=" + request["unit"],
                   "--property=Type=exec", "--property=Restart=no", "--property=KillMode=mixed",
                   "--property=TimeoutStopSec=60s", "--property=UMask=0077",
                   "--property=StandardOutput=append:" + str(folder / "runner.log"),
                   "--property=StandardError=append:" + str(folder / "runner.log"),
                   "--working-directory=" + str(config.repo),
                   "--setenv=PATH=" + os.environ["PATH"],
                   config.python, str(config.repo / "scripts/vibeeasy-run.py"),
                   "--repo", str(config.repo), "--max-tasks", str(request["limit"]),
                   "--model", request["model"], "--reasoning-effort", request["reasoning"],
                   "--batch-dir", str(folder), "--instructions-file", str(folder / "instructions.txt"),
                   "--stop-file", str(folder / "stop-after-task")]
        if request["task"]:
            command += ["--task", request["task"]]
        # Keep the admission lock through launch acknowledgement even if the web process dies.
        result = subprocess.run(command, capture_output=True, text=True, timeout=20, pass_fds=(lock_fd,))
        if result.returncode:
            raise RuntimeError("User systemd could not launch the runner. Check the user journal.")

    def interrupt(self, unit):
        result = subprocess.run(["systemctl", "--user", "kill", "--kill-whom=main", "--signal=SIGINT", unit],
                                capture_output=True, timeout=10)
        if result.returncode and self.inspect(unit).get("ActiveState") in ACTIVE:
            raise RuntimeError("Could not interrupt the owned runner unit.")


class Controller:
    def __init__(self, config, systemd=None):
        self.config = config
        self.state = config.state
        self.systemd = systemd or Systemd()

    @contextmanager
    def admission(self):
        with (self.state / "control.lock").open("a") as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise ValueError("Another control request is finishing. Refresh in a moment.")
            yield handle.fileno()

    def runner_busy(self):
        with (self.state / "runner.lock").open("a") as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return False
            except BlockingIOError:
                return True

    def batch(self, ident):
        if not re.fullmatch(r"[a-f0-9]{32}", ident):
            raise ValueError("Invalid run ID.")
        folder = self.state / "batches" / ident
        if not folder.is_dir():
            raise FileNotFoundError("Run not found.")
        return folder

    def current(self):
        pointer = read_json(self.state / "active.json")
        if pointer:
            folder = self.batch(pointer["id"])
            request = read_json(folder / "request.json")
            service = self.systemd.inspect(request["unit"])
            status = read_json(folder / "status.json")
            live = service.get("ActiveState") in ACTIVE
            # A dead unit without a verified outcome is interrupted, never successful.
            outcome = status.get("status", "starting")
            if not live and outcome not in FINAL:
                outcome = "failed" if service.get("Result") == "exit-code" else "interrupted"
            elif live and outcome == "starting":
                outcome = "running"
            return {**request, **status, "status": outcome, "live": live,
                    "stop_requested": (folder / "stop-after-task").exists(),
                    "external": not live and self.runner_busy()}
        return {"live": False, "external": self.runner_busy(), "status": "idle"}

    def batches(self):
        folders = heapq.nlargest(30, (p for p in (self.state / "batches").iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime)
        result = []
        for folder in folders:
            request = read_json(folder / "request.json")
            if not request:
                continue
            status = read_json(folder / "status.json")
            outcome = status.get("status", "starting")
            if outcome not in FINAL:
                service = self.systemd.inspect(request["unit"])
                outcome = "running" if service.get("ActiveState") in ACTIVE else "interrupted"
            result.append({**request, **status, "status": outcome})
        return result

    def start(self, model, reasoning, limit, task, notes):
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}", model):
            raise ValueError("Enter a model ID of at most 100 characters.")
        if reasoning not in {"low", "medium", "high", "xhigh"} or not 1 <= limit <= 100:
            raise ValueError("Choose a reasoning level and 1–100 tasks.")
        self.validate_notes(notes)
        if task:
            tasks.task_path(self.config.repo, task.removeprefix("tasks/"))
            task = "tasks/" + task.removeprefix("tasks/")
            limit = 1
        with self.admission() as lock_fd:
            current = self.current()
            if current["live"]:
                return current["id"]  # A double tap returns the same active run.
            if current["external"]:
                raise ValueError("A CLI runner still owns this checkout. Watch it here or stop it in its terminal.")
            ident = uuid.uuid4().hex
            folder = self.state / "batches" / ident
            folder.mkdir(mode=0o700)
            request = {"id": ident, "unit": "vibeeasy-runner-" + ident + ".service",
                       "model": model, "reasoning": reasoning, "limit": limit, "task": task,
                       "created_at": time.time()}
            write(folder / "request.json", request)
            write_text(folder / "instructions.txt", notes.strip())
            write(self.state / "active.json", {"id": ident})
            try:
                self.systemd.launch(self.config, folder, request, lock_fd)
            except (RuntimeError, OSError, subprocess.TimeoutExpired):
                # The unit may have started despite a lost acknowledgement. Keep its identity.
                raise RuntimeError("Launch acknowledgement failed. Refresh to inspect this run before starting again.")
            return ident

    @staticmethod
    def validate_notes(notes):
        if len(notes.encode("utf-8")) > 16384:
            raise ValueError("Operator instructions must be at most 16 KiB.")

    def control(self, ident, action, notes=""):
        with self.admission():
            folder = self.batch(ident)
            current = self.current()
            if current.get("id") != ident or not current["live"]:
                raise ValueError("This run has already stopped. Start a new run to continue.")
            if action == "notes":
                self.validate_notes(notes)
                write_text(folder / "instructions.txt", notes.strip())
            elif action in {"stop", "interrupt"}:
                (folder / "stop-after-task").touch(mode=0o600)
                if action == "interrupt":
                    self.systemd.interrupt(current["unit"])
            else:
                raise ValueError("Unknown run action.")

    def attempts(self):
        def candidates():
            for path in self.state.glob("task-*"):
                if path.is_dir():
                    yield path
            for batch in (self.state / "batches").iterdir():
                if batch.is_dir():
                    yield from (p for p in batch.glob("task-*") if p.is_dir())
        paths = heapq.nlargest(100, candidates(), key=lambda p: p.stat().st_mtime)
        return [self.attempt(path) for path in paths]

    def attempt_path(self, ident):
        parts = ident.split("~")
        if len(parts) not in (1, 3) or (len(parts) == 3 and (parts[0] != "batches" or not re.fullmatch(r"[a-f0-9]{32}", parts[1]))):
            raise ValueError("Invalid attempt ID.")
        if not re.fullmatch(r"task-[A-Za-z0-9_-]+", parts[-1]):
            raise ValueError("Invalid attempt ID.")
        path = self.state.joinpath(*parts).resolve(strict=True)
        if not path.is_relative_to(self.state) or not path.is_dir():
            raise ValueError("Attempt must stay inside the runner log directory.")
        return path

    def attempt(self, folder):
        meta = read_json(folder / "display.json")
        result_error = ""
        try:
            result = read_json(folder / "result.json")
        except ValueError:
            # Codex owns this non-atomic file; interruption can leave a partial result.
            result = {}
            result_error = "Structured result is incomplete or exceeds the display limit. Inspect result.json; no success is inferred from it."
        status = read_json(folder / "attempt.json")
        outcome = status.get("status") or ("interrupted" if (folder / "interrupted.txt").exists() else "unverified")
        batch = folder.parent.name if folder.parent.parent.name == "batches" else ""
        if outcome == "running" and batch:
            request = read_json(folder.parent / "request.json")
            service = self.systemd.inspect(request["unit"])
            if service.get("ActiveState") not in ACTIVE:
                outcome = "failed" if service.get("Result") == "exit-code" else "interrupted"
        return {"id": "~".join(folder.relative_to(self.state).parts), "folder": str(folder),
                "task": meta.get("task") or result.get("task_file") or "Task not announced yet",
                "model": meta.get("model", "not recorded"), "reasoning": meta.get("reasoning_effort", "not recorded"),
                "permissions": meta.get("permission_mode", "not recorded"),
                "started_at": meta.get("started_at", folder.stat().st_mtime), "result": result,
                "status": outcome, "message": status.get("message") or result_error,
                "batch": batch}

    def activity(self, folder):
        text, cursor, truncated = tail(folder / "events.jsonl")
        if truncated:
            text = text.partition("\n")[2]
        entries = []
        phase = "Waiting for agent events"
        for line in text.splitlines():
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if not isinstance(event, dict):
                continue
            item = event.get("item") or {}
            if not isinstance(item, dict):
                continue
            kind = item.get("type")
            event_type = event.get("type", "")
            content, label, tone = "", "", "neutral"
            if kind == "agent_message" and event_type == "item.completed":
                label, content, phase = "Agent", item.get("text", ""), "Agent working"
                content = re.sub(r"(?m)^TASK_SELECTED:\s*`?tasks/[A-Za-z0-9_.-]+\.md`?\s*\n?", "", content).strip()
                if not content:
                    label = ""
            elif kind == "command_execution" and event_type in {"item.started", "item.completed"}:
                done = event_type == "item.completed"
                label = "Command · exit " + str(item.get("exit_code")) if done else "Command started"
                content = item.get("command", "")
                if done:
                    content += "\n\n" + item.get("aggregated_output", "")
                phase = "Agent working" if done else "Running command"
                tone = "error" if done and item.get("exit_code") != 0 else "neutral"
            elif kind == "file_change" and event_type == "item.completed":
                label = "Files changed"
                content = "\n".join(c.get("path", "") for c in item.get("changes", []))
            elif event_type in {"turn.failed", "error"}:
                label, content, tone, phase = "Agent error", str(event.get("error") or event.get("message")), "error", "Agent error"
            elif event_type == "turn.completed":
                phase = "Agent finished · checking delivery"
            if label:
                entries.append({"label": label, "content": content[-12000:], "truncated": len(content) > 12000, "tone": tone})
        return {"entries": entries[-40:], "cursor": cursor, "truncated": truncated or len(entries) > 40, "phase": phase}
