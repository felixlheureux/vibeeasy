"""Validated task admission shared by the CLI, dashboard and generated queue."""
import argparse
import json
from pathlib import Path
import re

TASK = re.compile(r'tasks/[0-9]+-[A-Za-z0-9_-]+\.md')
KINDS = {'implementation', 'acceptance', 'investigation'}
STATUSES = {'planned', 'in_progress', 'blocked', 'awaiting_acceptance', 'complete', 'suspended'}
MAX_DOCUMENT_BYTES = 512 * 1024


class QueueError(ValueError):
    pass


def read_text(path):
    with path.open('rb') as source:
        data = source.read(MAX_DOCUMENT_BYTES + 1)
    if len(data) > MAX_DOCUMENT_BYTES:
        raise QueueError(f'{path.name} exceeds 512 KiB.')
    return data.decode('utf-8')


def task_path(repo, name):
    if not isinstance(name, str) or not TASK.fullmatch(name):
        raise QueueError('Choose an exact numbered task path under tasks/.')
    path = (repo / name).resolve(strict=True)
    if path.parent != (repo / 'tasks').resolve() or not path.is_file():
        raise QueueError('Task must be a file inside tasks/.')
    return path


def metadata(repo, name):
    text = read_text(task_path(repo, name))
    header = re.split(r'^## ', text, maxsplit=1, flags=re.M)[0]
    def field(key):
        values = re.findall(r'^\*\*' + re.escape(key) + r':\*\*[^\S\n]*(.*)$', header, re.M)
        if len(values) != 1:
            raise QueueError(f'{name}: expected one unambiguous {key} field.')
        return values[0].strip('` ')
    status, kind = field('Status'), field('Kind')
    if status not in STATUSES or kind not in KINDS:
        raise QueueError(f'{name}: noncanonical Status/Kind; normalize task metadata before admission.')
    depends = field('Depends on')
    dependencies = []
    if depends != 'none':
        links = re.findall(r'\[[^\]]+\]\(([0-9]+-[A-Za-z0-9_-]+\.md)\)', depends)
        remainder = re.sub(r'\[[^\]]+\]\([0-9]+-[A-Za-z0-9_-]+\.md\)', '', depends)
        if not links or remainder.strip(' ,'):
            raise QueueError(f'{name}: ambiguous Depends on field.')
        dependencies = ['tasks/' + link for link in links]
        if len(set(dependencies)) != len(dependencies) or name in dependencies:
            raise QueueError(f'{name}: duplicate or self dependency.')
    title = re.search(r'^#\s+(.+)$', text, re.M)
    return dict(path=name, name=Path(name).name, number=Path(name).name.split('-')[0],
                title=title.group(1) if title else name, status=status, kind=kind, dependencies=dependencies)


def load(repo):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise QueueError(f'Duplicate manifest key: {key}.')
            result[key] = value
        return result
    manifest = json.loads(read_text(repo / 'tasks/queue.json'), object_pairs_hook=unique)
    if not isinstance(manifest, dict) or set(manifest) != {'version', 'context', 'sections', 'held', 'history'} or manifest['version'] != 1:
        raise QueueError('Unsupported queue manifest schema/version.')
    if not all(isinstance(manifest[k], str) for k in ('context', 'history')):
        raise QueueError('Queue context/history must be Markdown strings.')
    if not isinstance(manifest['sections'], list) or not 1 <= len(manifest['sections']) <= 20 or not isinstance(manifest['held'], list):
        raise QueueError('Queue sections/held must be bounded lists.')
    seen, entries = set(), []
    for section in manifest['sections']:
        if not isinstance(section, dict) or set(section) != {'title', 'context', 'tasks'} or not all(isinstance(section[k], str) for k in ('title', 'context')) or not isinstance(section['tasks'], list):
            raise QueueError('Invalid queue section.')
        for entry in section['tasks']:
            if not isinstance(entry, dict) or set(entry) != {'file', 'summary', 'hold'} or not isinstance(entry['summary'], str) or (entry['hold'] is not None and (not isinstance(entry['hold'], str) or not entry['hold'].strip())):
                raise QueueError('Invalid queue entry or empty hold reason.')
            entries.append(entry)
    for entry in manifest['held']:
        if not isinstance(entry, dict) or set(entry) != {'file', 'reason'} or not isinstance(entry['reason'], str) or not entry['reason'].strip():
            raise QueueError('A held task needs an explicit reason.')
    if len(entries) + len(manifest['held']) > 1000:
        raise QueueError('Queue exceeds 1000 tasks.')
    for entry in entries + manifest['held']:
        name = entry['file']
        task_path(repo, name)
        if name in seen:
            raise QueueError(f'Duplicate queue task: {name}.')
        seen.add(name)
    # Validate the active graph, including external predecessors, without interpreting prose.
    cache, visiting = {}, set()
    def visit(name):
        if name in visiting:
            raise QueueError(f'Dependency cycle at {name}.')
        if name in cache:
            return cache[name]
        visiting.add(name)
        item = metadata(repo, name)
        # Completed evidence is terminal; historical prerequisites need not be re-admitted.
        if item['status'] != 'complete':
            for dependency in item['dependencies']:
                visit(dependency)
        visiting.remove(name)
        cache[name] = item
        return item
    for entry in entries:
        visit(entry['file'])
    positions = {entry['file']: i for i, entry in enumerate(entries)}
    for name, position in positions.items():
        for dep in cache[name]['dependencies']:
            if dep in positions and positions[dep] >= position:
                raise QueueError(f'{name}: dependency {dep} appears later in the queue.')
    return manifest, entries, cache


def select(repo, requested='', resume='', retry_blocked=False):
    manifest, entries, cache = load(repo)
    held = {entry['file']: entry['reason'] for entry in manifest['held']}
    held.update({entry['file']: entry['hold'] for entry in entries if entry['hold']})
    def eligible(name, continuing=False):
        if name in held:
            raise QueueError(f'{name} is on human hold: {held[name]}')
        item = cache.get(name) or metadata(repo, name)
        # A blocker stops automatic advancement, not an operator's recovery attempt.
        if item['status'] == 'suspended' or (item['status'] == 'blocked' and not (retry_blocked or continuing or requested == name)):
            raise QueueError(f'{name} is {item["status"]}; resolve its recorded blocker/hold first.')
        if item['status'] == 'complete' and not continuing:
            raise QueueError(f'{name} is already complete.')
        for dep in item['dependencies']:
            dep_item = cache.get(dep) or metadata(repo, dep)
            if dep_item['status'] != 'complete':
                raise QueueError(f'{name} waits for {dep}: {dep_item["status"]}.')
        return name
    if resume:
        if requested and requested != resume:
            raise QueueError(f'Unfinished assignment {resume} must be continued before {requested}.')
        return eligible(resume, continuing=True)
    next_entry = next((entry for entry in entries if cache[entry['file']]['status'] != 'complete'), None)
    if not next_entry:
        if requested:
            raise QueueError('No executable task remains in the manifest.')
        return ''
    name = next_entry['file']
    if requested and requested != name:
        if requested in held:
            raise QueueError(f'{requested} is on human hold: {held[requested]}')
        raise QueueError(f'{requested} cannot skip the unfinished predecessor {name}.')
    return eligible(name)


def preview(repo):
    candidate = ''
    try:
        _, entries, cache = load(repo)
        candidate = next((entry['file'] for entry in entries if cache[entry['file']]['status'] != 'complete'), '')
        name = select(repo)
        return {'task': name, 'reason': 'Ready' if name else 'No eligible work remains.', 'ready': bool(name)}
    except (ValueError, OSError) as error:
        return {'task': candidate, 'reason': str(error), 'ready': False}


def render(repo):
    manifest, entries, cache = load(repo)
    selection = preview(repo)
    next_line = f'**Next: [{Path(selection["task"]).name.split("-")[0]}]({Path(selection["task"]).name}).**' if selection['ready'] else '**Waiting:** ' + selection['reason']
    lines = ['# VibeEasy Remaining Work', '',
             'Generated from [queue.json](queue.json) by `python3 scripts/runner_queue.py --write`. '
             'Edit the manifest for execution order and human holds; task Markdown owns requirements, dependencies, status and evidence. '
             'Run `python3 scripts/runner_queue.py --check` to detect drift. Historical links do not admit work.', '',
             next_line, '', manifest['context'], '']
    for section in manifest['sections']:
        lines += ['## ' + section['title'], '', section['context'], '']
        if section['tasks']:
            lines += ['| Task | Outcome | Human hold |', '| --- | --- | --- |']
            for entry in section['tasks']:
                name = Path(entry['file']).name
                lines.append(f'| [{name.split("-")[0]}]({name}) | {entry["summary"]} | {entry["hold"] or "—"} |')
            lines.append('')
    lines += ['## Suspended, deferred and independent work', '',
              'These tasks are held outside the automatic sequence. Explicit human direction must update the manifest before admission.', '',
              '| Work | Hold reason |', '| --- | --- |']
    for entry in manifest['held']:
        name = Path(entry['file']).name
        lines.append(f'| [{name.split("-")[0]}]({name}) | {entry["reason"]} |')
    lines += ['', '## Queue maintenance and history', '', manifest['history'], '']
    return '\n'.join(lines)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[1])
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--write', action='store_true')
    modes.add_argument('--check', action='store_true')
    args = parser.parse_args()
    try:
        expected = render(args.repo)
        if args.write:
            (args.repo / 'tasks/README.md').write_text(expected)
        elif args.check:
            if read_text(args.repo / 'tasks/README.md') != expected:
                raise QueueError('tasks/README.md is stale; run python3 scripts/runner_queue.py --write.')
        else:
            print(json.dumps(preview(args.repo), indent=2))
    except (ValueError, OSError) as error:
        parser.exit(1, str(error) + '\n')
