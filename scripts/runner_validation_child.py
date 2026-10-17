#!/usr/bin/env python3
"""One owned validation child; its terminal receipt survives supervisor loss."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time

from runner_journal import process_identity
from runner_validation import TURBO_CHECKS, candidate_digest, cases_for, excerpt, private_log, turbo_report


def main():
    if len(sys.argv) != 8:
        raise ValueError('Expected check ID, generation, repository, attempt folder, task, candidate digest and bound plan.')
    check_id, generation, root, destination, task, identity, plan_json = sys.argv[1:]
    if not generation.isdecimal() or not 1 <= int(generation) <= 1000:
        raise ValueError('Invalid validation generation.')
    repo, folder = Path(root).resolve(strict=True), Path(destination).resolve(strict=True)
    if folder.parent.parent.name != 'batches' or not folder.name.startswith('task-'):
        raise ValueError('Invalid validation destination.')
    plan = json.loads(plan_json)
    selected = next((item for item in plan if item['id'] == check_id), None)
    if not selected or not selected['argv'] or not all(isinstance(arg, str) and arg for arg in selected['argv']):
        raise ValueError('Bound validation check changed before launch.')
    start = time.time()
    start_identity = candidate_digest(repo, task, plan)
    if start_identity != identity:
        raise ValueError('Validation candidate changed before child launch; no command executed.')
    before = {p.name for p in (repo / '.turbo/runs').glob('*.json')} if check_id in TURBO_CHECKS else set()
    artifact_id = generation + '-' + check_id
    log_name = 'validation-' + artifact_id + '.log'
    log = folder / log_name
    with private_log(log) as output:
        command = subprocess.run(selected['argv'], cwd=repo, stdout=output, stderr=subprocess.STDOUT)
    end_identity = candidate_digest(repo, task, plan)
    cases, report = turbo_report(repo, folder, before, check_id, artifact_id) if check_id in TURBO_CHECKS and command.returncode == 0 else (cases_for(check_id, excerpt(log)), '')
    status = 'passed' if command.returncode == 0 and cases and start_identity == identity == end_identity else 'failed'
    record = dict(check_id=check_id, generation=int(generation), pid=os.getpid(), process_identity=process_identity(), input_digest=identity,
                  start_digest=start_identity, end_digest=end_identity, status=status,
                  started_at=start, finished_at=time.time(), exit_code=command.returncode if command.returncode >= 0 else None,
                  signal=-command.returncode if command.returncode < 0 else None, cases=cases, log_path=log_name,
                  report_path=report)
    temporary = folder / ('validation-' + artifact_id + '-terminal.tmp')
    receipt = folder / ('validation-' + artifact_id + '-terminal.json')
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as target:
        json.dump(record, target)
        target.flush()
        os.fsync(target.fileno())
    os.replace(temporary, receipt)
    return 0 if status == 'passed' else 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print('Validation child failed: ' + type(error).__name__ + ': ' + str(error)[:1000], file=sys.stderr)
        sys.exit(2)
