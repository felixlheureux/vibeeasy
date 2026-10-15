# VibeEasy task runner

The runner executes one repository task at a time on a dedicated Linux VM.
Each task gets a fresh Codex conversation. Queue order and human holds belong
to [tasks/README.md](../tasks/README.md); engineering and delivery rules belong
to [AGENTS.md](../AGENTS.md) and [task authoring](task-authoring.md).

## Prerequisites

Use your normal Ubuntu user, not root. Install the Node.js/Corepack/pnpm and
Docker prerequisites in [local development](local-development.md#prerequisites).
Install Codex CLI using the [official instructions](https://developers.openai.com/codex/cli).

The terminal display additionally needs Python, Rich and tmux:

```bash
sudo apt update
sudo apt install -y python3 python3-rich tmux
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

Resolve pre-existing changes or missing upstream configuration before starting.
The runner preserves the current branch; it does not select a different branch
or reset source for you.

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

The runner selects the next eligible executable task from the current
`tasks/README.md`, following queue order, dependencies and human holds.

The agent implements the task, runs required checks, updates evidence, commits
and pushes. The runner separately checks that the checkout is clean, the
branch/upstream stayed unchanged and the remote contains the reported completion
commit. Required-check results are reported by the agent.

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
earlier on a blocker, failed check, required cloud operation, invalid delivery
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

Replace `MODEL_ID` with an available Codex model. Reasoning remains high.
An unavailable model or rejected operation is a real failure; the runner does
not silently select another model or weaken the approval policy.

## Live progress

When running in a terminal with Rich installed, the runner shows a live display:
selected task, model, activity, agent messages, active commands, recent command
output and exit codes. New sessions announce their selected task explicitly.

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
- `display.json`: recorded model and explicit assignment, when supplied.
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

## Stop or recover

Press **Ctrl+C in the runner terminal** to interrupt the current run.
Source changes and logs are preserved. The runner signals its owned Codex process
group; forced termination cannot establish that every Docker fixture was cleaned up.

After interruption or failure, inspect the result, Git changes and owned running
resources before restarting:

```bash
cd ~/work/vibeeasy
git status --short --branch
docker ps
```

Preserve useful work; do not reset or delete resources blindly. The runner does
not automatically retry failed tasks. A dirty checkout blocks a new fresh run
until the work is deliberately settled. The OS runner lock is released when its
process exits and requires no stale-lock deletion.

Keep this checkout dedicated to one active coding process at a time.

## Cloud boundary

The runner is instructed to stop before cloud deployments, hosted tests/provider
fixtures, remote database changes, infrastructure operations, shared-resource
mutation and PR merges. Git commits/pushes and relevant read-only GitHub inspection
are allowed.

The cloud restriction is an agent instruction, not an operating-system permission
boundary. Do not wrap the runner in `doppler run`.

## Validation scope

The standalone runner has Python syntax, event/rendering and local Git delivery
checks. A fake Codex process verifies structured-result/log handling without
running a model. These checks do not prove a real account's model/approval access,
VM startup behavior or hosted acceptance. Run one actual task before enabling a
long queue.
