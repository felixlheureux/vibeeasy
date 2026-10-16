"""Read-only projections of repository-owned task Markdown. Admission stays with Codex."""
import re
from pathlib import Path

from markdown_it import MarkdownIt
import nh3

NAME = re.compile(r"[0-9]+-[A-Za-z0-9_-]+\.md")
MAX_MARKDOWN = 512 * 1024


def task_path(repo: Path, name: str) -> Path:
    if not NAME.fullmatch(name):
        raise ValueError("Choose an exact numbered task file.")
    path = (repo / "tasks" / name).resolve(strict=True)
    if path.parent != (repo / "tasks").resolve():
        raise ValueError("Task must stay inside tasks/.")
    return path


def read_markdown(path: Path) -> str:
    with path.open("rb") as source:
        data = source.read(MAX_MARKDOWN + 1)
    if len(data) > MAX_MARKDOWN:
        raise ValueError("Markdown exceeds the 512 KiB display limit.")
    return data.decode("utf-8")


def metadata(repo: Path, name: str) -> dict:
    text = read_markdown(task_path(repo, name))
    title = re.search(r"^#\s+(.+)", text, re.M)
    fields = dict(re.findall(r"^\*\*([^*]+):\*\*\s*(.+)$", text, re.M))
    return {"name": name, "path": "tasks/" + name,
            "number": name.split("-", 1)[0],
            "title": title.group(1) if title else name,
            "status": fields.get("Status", "not recorded").strip("` "),
            "kind": fields.get("Kind", "not recorded").strip("` "),
            "dependencies": fields.get("Depends on", "not recorded"), "text": text}


def queue(repo: Path, query="", status="") -> list[dict]:
    # Preserve first-link order; never invent admission by sorting IDs or priorities.
    text = read_markdown(repo / "tasks/README.md")
    names = dict.fromkeys(re.findall(r"\]\((?:\./)?([0-9]+-[A-Za-z0-9_-]+\.md)(?:#[^)]*)?\)", text))
    result = []
    for name in names:
        try:
            item = metadata(repo, name)
        except FileNotFoundError:
            item = {"name": name, "number": name.split("-")[0], "title": name,
                    "path": "tasks/" + name, "status": "missing", "kind": "unknown", "dependencies": "unknown"}
        if query.lower() in (item["title"] + " " + item["name"]).lower() and (not status or item["status"] == status):
            result.append(item)
    return result


def render(text: str) -> str:
    # Raw HTML is disabled; sanitize links and attributes as a second boundary.
    return nh3.clean(MarkdownIt("commonmark", {"html": False}).enable("table").render(text),
                     url_schemes={"http", "https", "mailto"})
