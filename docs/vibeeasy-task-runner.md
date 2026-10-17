# VibeEasy task runner

The runner executes one repository task at a time on a dedicated Linux VM.
Automatic queue tasks get fresh Codex conversations; dashboard Resume work can
reuse a selected saved session. Each invocation owns a stdio Codex App Server. Queue order and human holds belong
to [tasks/queue.json](../tasks/queue.json), with a generated [table](../tasks/README.md); engineering and delivery rules belong
to [AGENTS.md](../AGENTS.md) and [task authoring](task-authoring.md).

For phone/Mac access over Tailscale, install the optional
[runner dashboard](../runner-dashboard/README.md). It uses this same runner,
checkout lock, task Markdown and private logs; web runs do not need tmux.

## Prerequisites

Use your normal Ubuntu user, not root. Install the Node.js/Corepack/pnpm and
Docker prerequisites in [local development](local-development.md#prerequisites).
Install Codex CLI using the [official instructions](https://developers.openai.com/codex/cli).

The terminal display additionally needs Python, Rich and tmux:

```bash
sudo apt update
sudo apt install -y python3 python3-rich tmux bubblewrap
```

Verify saved Codex authentication and Docker access:

```bash
codex login status
docker info >/dev/null
```

If needed, sign in to Codex from the VM and authorize the displayed code in your
Mac/browser:

```bash
codex login --device-auth
```

Git must have your name/email configured and working push authentication.
The checkout needs an established branch and remote upstream. Inspect them:

```bash
cd ~/work/vibeeasy
git status --short --branch
git remote -v
git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}'
```

Task runs need an upstream before starting. An instruction run can inspect and
configure a missing upstream when the operator's intended target is established.
Existing changes are allowed: the
agent inspects staged/unstaged diffs, untracked files, local commits and task
evidence, then continues unfinished task work before selecting a new task. The
runner preserves your branch and never resets source for you.

## Install or update the command

After the current task finishes, update the checkout and install a symlink:

```bash
cd ~/work/vibeeasy
git pull --ff-only

mkdir -p ~/.local/bin
ln -sfn "$PWD/scripts/vibeeasy-run.py" "$HOME/.local/bin/vibeeasy-run"

~/.local/bin/vibeeasy-run --help
```

The symlink follows subsequent Git updates. Do not pull or change this checkout
while an agent is implementing a task. An already running Python process retains
its loaded version; the update takes effect on the next invocation.

The default checkout is `~/work/vibeeasy`. For another location, pass
`--repo /absolute/path/to/checkout`.

## Start with one task

Create a persistent terminal:

```bash
tmux new-session -s queue
```

Inside it, run:

```bash
cd ~/work/vibeeasy
~/.local/bin/vibeeasy-run --max-tasks 1
```

The shared Python selector reads `tasks/queue.json` and canonical task metadata.
It selects the first incomplete executable task in order, checks prerequisites and
human holds, and records the exact assignment in SQLite before launching Codex.
Parents and historical Markdown links never enter selection. Ambiguous metadata,
a held/blocked predecessor or an unmet dependency stops the queue with its reason.
A blocked task may be retried by manually starting a run or continuing its saved
assignment. This does not advance past it, lift a human
hold, resume a suspended task or waive an unmet dependency.
An explicit `--task` cannot skip an unfinished predecessor. Default continuation
also retains the unfinished saved assignment; explicit current-queue handoff is
described below.

Unfinished journal assignments take precedence, including completion awaiting Git
publication. CLI continuation starts a fresh conversation on that same task with
the saved instructions and actual Git diff. Dashboard Resume work explicitly selects a saved session and preserves the
conversation, earlier outcomes and pending task assignment. Continuing a task run
retains its task limit and verified count: the saved conversation handles recovery
first, then verified recovery delivery returns to the queue for the remaining task
budget. Recovery itself does not count as a completed task. Later tasks use fresh
conversations; a failed recovery stops advancement. Explicit instruction runs
remain single invocations. Unassigned changes/local commits require an
explicit assignment after inspection; the runner never guesses their task.

The agent implements the task and runs focused development checks. The runner
executes the declared final local gates, resumes the same task for repair or
completion evidence, checks metadata and then asks the agent to commit and push.
It separately checks the clean checkout, unchanged branch/upstream and remote
containment. Instruction runs retain their direct agent-check/report path.

## Runner-owned local validation

[537](../tasks/537-runner-owned-validation-lifecycle.md) makes validation an internal phase of the existing task attempt. The coding turn returns `ready_for_validation`; the runner resolves the task's `runner-validation` JSON declaration to fixed argv, checks the entire plan for missing registrations before launching any command, then executes each required local check for a stable input digest. A missing registration, failed command, zero discovered work or invalid task plan returns to repair in the same assigned task and Codex conversation. After repair the supervisor refreshes its fixed registry at the validation boundary; newly registered commands bind in a new journal generation while old unresolved receipts remain inspectable. A changed bound command, dropped/reordered requirement or live child cannot be rebound. An unchanged failed repair stops instead of looping. Terminal run failures require inspection before continuation.

The default `complete` ID runs `corepack pnpm check --summarize`, traversing the full graph while reusing only qualified local successful nodes. The explicit `--force` form remains the fresh audit. `runner` and `queue` run the two Python suites; `dashboard` and `dashboard-browser` run the pinned dashboard pytest suites. `lane-test`, `cohort-typecheck`, `cohort-typecheck-force`, `cohort-test` and `cohort-test-force` are the narrow IDs for 538. `semantic-native` runs the real image semantic-role case with a required nonzero Vitest count. `native-inputs` runs the full real image native I/O fixture; `native-builds` and `native-migrations` run their respective rebuilt-image Vitest suites. Each requires a nonzero case count. A documentation task may use `docs-only` alone when it changes only Markdown or the queue manifest. Any missing/unknown required ID remains incomplete until its fixed command and result counting are added to the runner. The agent's check boolean cannot complete a managed task.

The digest includes tracked/untracked inputs, task contract outside its completion record, toolchain versions, plan and selected nonsecret environment. Only status/checkboxes, the task completion record and queue files are closeout metadata. The child receives the supervisor's bound fixed plan and verifies the candidate before launching its command; source/config/fixture drift before or during validation cannot pass. It records check identity, timings, PID/start identity, exit/signal, case or Turbo task count and private log/report paths in SQLite. Each owned validation child atomically writes a terminal receipt, so a new supervisor can inspect a settled result after a crash. A prior passed receipt for the identical candidate can resume closeout, and a delivery-phase receipt can finish interrupted publication without repeating checks or creating an empty commit. A stale or missing child result stays interrupted; the OS lock remains inherited by a live validation child. The dashboard can stop that exact orphaned child, then continue without SSH. It exposes phase, counts and private receipts while preserving Stop/Continue/Resume and instructions. Cloud restrictions and actual permission boundaries remain unchanged.

## Operator-directed recovery and new work

A blocked task stops automatic queue advancement, not all agent execution.
Dashboard Start automatically launches one recovery conversation when
task admission fails, including an old assignment waiting for a new prerequisite.
With no new prompt, the runner supplies a reconciliation objective and records
the blocker separately from operator instructions. Holds and acceptance remain
intact. New dashboard conversation forms have empty prompt boxes; explicitly
saved notes and rejected submissions retain their text.
Use the dashboard's **Run my instructions** control or the equivalent CLI mode:

```bash
~/.local/bin/vibeeasy-run --mode instruction \
  --instructions 'Resolve the recorded planning blocker, preserve the diff, and deliver the corrected task and queue.'
```

This launches one fresh conversation without requiring queue eligibility. It works
with a hold, unmet dependency, invalid task/queue metadata or unassigned Git work.
The prompt is mandatory, remains bounded to 16 KiB, and is recorded with the run.
The run has its own outcome and parent-run link; it does not complete the blocked
task or advance the queue. Requested code/document changes still need appropriate
verification, a clean checkout and verified Git delivery. Inspection-only `no_work`
results are informational. Current instructions define any change to a human hold;
choosing instruction mode is not itself a waiver.

After an approved prerequisite is inserted, explicitly select from the updated queue:

```bash
~/.local/bin/vibeeasy-run --mode queue \
  --instructions 'Implement the new prerequisite; preserve unfinished work for the original task.'
```

This replaces the saved assignment with the first eligible queue task and preserves
the old run/attempt evidence. Instructions are required when handing off unfinished
task work. Ordinary `--mode continue` remains the default. All modes share the same
checkout lock, single-run reservation, process ownership and publication checks.

Routine setup and failed local checks are work for the agent to resolve within the
invocation. Starting the configured local Docker service is authorized; a stopped
daemon does not block launching a conversation. The runner checks Codex/Git access;
the agent checks Docker/Corepack when needed, diagnoses failures, fixes owned issues
and reruns the required proof. Actual unavailable access/facts, unresolved decisions
and unpassed required gates remain honest blockers after that work.

For active runs, use the dashboard’s **Send to active agent** control. It targets
the recorded thread and exact active turn with `turn/steer`; it never launches
another run. Delivery receipts distinguish accepted, rejected and unknown outcomes;
unknown delivery is never automatically replayed. When the run stops, the same
instruction box offers **Continue with instructions**, automatically reusing the
saved conversation, including after a blocked outcome. Typed text is preserved.
Task headings link to assigned or explicitly labeled agent-reported work.
Start a run defaults to **Next
task** with a new conversation. Choose **Resume work** and a saved session to reuse
context. Run history opens one run view for both current and previous work, with
results, instructions and files together. Earlier conversation logs remain visible
below current activity through continuations, with their original downloads; the
Agent messages dialog includes earlier updates. Details retain their open/closed state
during live updates. See the dashboard’s [delivery and session contract](../runner-dashboard/README.md#your-instructions-take-precedence).
The dashboard retains rejected prompts and provides all three launch modes; see its
[recovery flow](../runner-dashboard/README.md#recover-and-redirect-from-the-dashboard).

## Disconnect and reconnect

Detach without stopping work: press **Ctrl+B**, release both keys, then press **D**.

After reconnecting through SSH:

```bash
tmux attach-session -t queue
```

List existing sessions:

```bash
tmux list-sessions
```

SSH disconnections leave work running. A VM reboot ends running processes.
The runner does not automatically replay an interrupted task after reboot.

## Run several tasks

After verifying the first run:

```bash
~/.local/bin/vibeeasy-run --max-tasks 20
```

This runs up to 20 sequential tasks, each in a fresh conversation. It stops
earlier on an unresolved blocker, unpassed required check, required cloud operation, invalid delivery
evidence, or when no eligible work remains.

## Assign one specific task

Use an exact task path relative to the repository:

```bash
~/.local/bin/vibeeasy-run \
  --task tasks/526-native-command-ownership-proof.md
```

Task 526 is an example, not a current queue pointer. Check the current queue
before assigning a task. An explicit task invocation runs only that task.

## Model and approvals

The runner defaults to **GPT-6 Sol** (`gpt-6-sol`), **high** reasoning and
**Approve for me** automatic approval review. These are explicit runner settings,
rather than whichever model happens to be selected in the interactive CLI.

To override the model:

```bash
~/.local/bin/vibeeasy-run --max-tasks 1 --model MODEL_ID
```

Replace `MODEL_ID` with an available Codex model. Reasoning defaults to high;
override it with `--reasoning-effort low|medium|high|xhigh`.
An unavailable model or rejected operation is a real failure; the runner does
not silently select another model or weaken the approval policy.

## Live progress

When running in a terminal with Rich installed, the runner shows a live display:
selected task, model, reasoning effort, permission mode, activity, agent messages,
active commands, recent command output and exit codes. New sessions announce their
selected task explicitly. Execution settings are recorded in each new run:

| Field | Current setting |
| --- | --- |
| Model | Selected model, default `gpt-6-sol` |
| Reasoning | Selected effort, default `high` |
| Permissions | Approve for me (`workspace-write`) |

Older runs that did not save reasoning/permission metadata display `not recorded`
for those fields. Restarting only the viewer cannot reconstruct missing settings;
a new runner invocation records them. The update does not change permissions.

To watch an already running agent from a second SSH terminal:

```bash
~/.local/bin/vibeeasy-run --watch
```

The viewer follows the most recently active task log and switches when the next
task starts. **Ctrl+C in the viewer stops watching only; the agent keeps working.**

To follow one exact task log instead:

```bash
~/.local/bin/vibeeasy-run --watch \
  --log /absolute/path/to/run/events.jsonl
```

Older sessions may not have announced their selection. The viewer labels task
file references as unconfirmed rather than treating every file read as an
assignment. The displayed timer measures time since the viewer attached, not
the original task duration.

Command output arrives when Codex emits the command-completion event. The display
shows a bounded recent preview; the full emitted output remains in the raw log.
Non-terminal runs retain ordinary output and the same log files.

## Logs and results

Logs are stored outside the checkout:

```text
~/.local/state/vibeeasy-run/
```

Each task prints its exact directory, containing:

- `prompt.txt`: task instructions.
- `schema.json`: required final-result shape.
- `operator-instructions.txt`: exact operator note read for this invocation.
- `events.jsonl`: Codex events and emitted command output.
- `stderr.log`: CLI diagnostics.
- `result.json`: the agent's structured outcome, checks and next action.
- `interrupted.txt`: interruption notice, when a run was interrupted.

For full raw output, substitute the printed run directory:

```bash
tail -f /absolute/path/to/run/events.jsonl
```

Treat logs as private: agent and tool output may contain repository content.
They are not committed to the repository or rotated automatically.
All new runs group task directories under `batches/<run-id>/` within the same
checkout state; `--watch` also discovers those logs.

`journal.sqlite3` in the checkout state owns runs, attempts, settings, assignments,
notes, stop requests and verification outcomes. The journal records thread/turn
IDs, explicit session lineage, message delivery receipts, phase and validation
checks. Queued messages between managed turns follow the next turn; unacknowledged
sends become unknown. SQLite uses short transactions;
no transaction spans Codex/systemd/Git work. The OS lock and systemd/process
inspection remain the liveness authority. Older logs are imported as unverified
history and cannot authorize continuation. No new status JSON files are written.

Maintain admission with `python3 scripts/runner_queue.py --write`;
`python3 scripts/runner_queue.py --check` and `pnpm docs:check` reject a stale table.

## Additional operator instructions

Pass `--instructions 'your note'` or `--instructions-file /private/path/to/note.txt`.
The file is read before each fresh task into the journal; the exact note and complete prompt are
saved per invocation. Notes are limited to 16 KiB of UTF-8 text and appended last,
explicitly overriding conflicting default workflow/prompt/repository instructions.
Codex system/developer rules, execution permissions and runner completion checks
still apply. A note can replace the default cloud instruction, so use it deliberately.
Changing a pending note does not inject a message into the active turn. The dashboard
provides live messages and one start form. Resume work uses the explicitly selected
session and a new prompt; previous prompts remain in history rather than prefilled.

## Stop or recover

Press **Ctrl+C in the runner terminal** to interrupt the current run.
Source changes and logs are preserved. The runner signals its owned Codex process
group; forced termination cannot establish that every Docker fixture was cleaned up.

After interruption or failure, rerun the same command:

```bash
~/.local/bin/vibeeasy-run --max-tasks 20
```

A fresh agent receives the saved exact assignment and instructions, and inspects
the actual Git state before continuing. Git diff and task criteria establish remaining work; previous
logs only explain intent. To preserve conversation context instead, use dashboard
**Continue with instructions** on the latest run page, or **Start a run → Resume
work** to select a recorded session explicitly.
The worker verifies the saved session belongs to this checkout and is inactive.
There is no silent fallback to a fresh conversation when a saved session cannot load. The agent is instructed to inspect surviving owned processes/results
before repeating tests or uncertain effects, preserve unrelated edits, and never
reset, stash or bulk-commit changes merely to clear the checkout.

You can inspect the state yourself at any time:

```bash
cd ~/work/vibeeasy
git status --short --branch
docker ps
```

A terminal failed run stops rather than retrying automatically. Repairable local
validation failures stay in the assigned attempt and resume its conversation;
an interrupted or terminal run requires inspection and continuation, not blind
replay of previous commands. Completion still
requires passed checks, a clean checkout and verified remote publication. An
already-created completion commit can finish publication without an empty commit.
Real ownership conflicts or required cloud work still stop the queue honestly.

The runner passes its OS lock to the launched CLI, so that CLI can retain it if
the supervising runner dies. An active-run message points to `--watch`; do not
start a second agent or delete the lock file. It requires no stale-lock deletion.

Keep this checkout dedicated to one active coding process at a time.

## Cloud boundary

The runner is instructed to stop before cloud deployments, hosted tests/provider
fixtures, remote database changes, infrastructure operations, shared-resource
mutation and PR merges. Git commits/pushes and relevant read-only GitHub inspection
are allowed.

The cloud restriction is an agent instruction, not an operating-system permission
boundary. Do not wrap the runner in `doppler run`.

## Validation scope

Run the focused offline regression suite:

```bash
python3 -B scripts/test-vibeeasy-run.py
python3 -B scripts/test-runner-queue.py
```

The runner regressions cover dirty-start preservation, verified delivery, failed
and stale checks, registry repair through real local subprocesses and a bare Git
remote, and a real child retaining the OS lock after supervisor loss. Agent turns
use a controlled fake; no model/API is called.
The queue/journal suite additionally covers order, dependency/metadata ambiguity,
holds, continuation, durable instruction snapshots and concurrent admission.
These tests are explicit Python commands, separate from `pnpm check`. They do not
prove a real account's model/approval access, VM startup behavior or hosted acceptance. Run one actual task before enabling a
long queue.

