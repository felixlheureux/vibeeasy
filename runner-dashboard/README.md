# VibeEasy runner dashboard

A small private control room for the existing [task runner](../docs/vibeeasy-task-runner.md).
Use it from your phone or Mac while connected to Tailscale. It runs on the dedicated
Ubuntu VM as your normal user and reads the actual checkout and existing private logs.

## Install on codex-vm

First finish or stop your current CLI run. Update this checkout only while no agent
is editing it. The existing Codex, Docker, Git SSH/upstream, Node and Corepack setup
from [local development](../docs/local-development.md) is still required.

```bash
cd ~/work/vibeeasy
git pull --ff-only
sudo apt update
sudo apt install -y python3-venv

bash runner-dashboard/install.sh
sudo loginctl enable-linger "$(id -un)"

# Check that HTTPS / is available before assigning it to this dashboard.
tailscale serve status
sudo tailscale serve --bg http://127.0.0.1:8080
```

Open the HTTPS machine URL printed by the installer/Serve, for example
`https://codex-vm.<your-tailnet>.ts.net`, on a device signed in to that allowed
Tailscale user. Use this HTTPS URL, rather than the VM's numeric IP or port 8080.
Serve may print an admin URL to enable HTTPS on your tailnet. Keep this private;
use **Serve**, not Funnel. If `/` already serves something else, preserve it and
choose a separate port/hostname before changing these defaults.

The installer creates a local Python venv, installs pinned direct dependencies,
writes private configuration and installs `vibeeasy-dashboard.service` as a user
service. Built CSS, HTMX and icons are committed; Node is not needed to serve or
install the dashboard. No separate database, Docker web container or login password
is needed. Your existing saved Codex login and Git SSH credentials are reused.
It allows the VM's Tailscale owner by default, preserving an existing configured
login on updates. For a tagged VM or a different phone/Mac user, pass the login
explicitly: `bash runner-dashboard/install.sh 'you@example.com'`. The installer
prints the allowed login so you can verify it.

## Everyday use

1. Start with **one task**. Leave Assignment blank to follow the current queue,
   or choose a task in **Task queue → Configure this task**.
2. Choose the model, reasoning and task limit. Permissions remain **Approve for
   me / workspace-write**. An exact assignment always runs one task.
3. Optionally add **Your instructions**, then start. The live view shows the exact
   task when the agent announces it, messages, commands, output, outcome and checks.
4. After a successful first run, increase the limit for sequential tasks. The agent
   diagnoses and fixes routine failures within its invocation. An unresolved blocker,
   unpassed required check or invalid publication stops automatic advancement.

### Recover and redirect from the dashboard

Run outcome and checkout ownership are separate. A stopped `blocked`/`failed` attempt
is history, not a permanent checkout lock. Keep one process writing the checkout at
a time; after it stops, choose the next action from the run's instruction form:

| Control | Outcome |
| --- | --- |
| Continue | Reuses the selected saved session, defaulting to this run’s latest session. Runs once with its conversation context and your new direction. Choosing a fresh conversation uses normal task admission with automatic recovery. |
| Start a new run | Opens the start form with a new conversation selected and an empty prompt. Choose Run mode → Run my instructions for directed work independent of queue eligibility. |
| More options → Start next queued task | Re-evaluate the first eligible queue task, preserving previous work and history. If admission fails, launches recovery. |
| More options → Change model or run settings | Choose the mode/session and change model, reasoning, task and limit. |
| Send to active agent | Delivers a message to this exact active conversation/turn without starting a run. |

Assignment applies only to continuation mode. Switching to current queue mode
discards the previous explicit assignment and selects from the current manifest.
Instruction mode disables task/limit fields, requires a prompt and runs once.
New conversation forms retain execution settings but start with an empty prompt.
The Start a run form always defaults to a new conversation, including when opened
from a previous run’s settings. A saved session must be chosen explicitly there;
a rejected submission retains that choice. The run page’s Continue panel still
defaults to its latest saved session. Previous prompts remain in history; only
rejected submissions retain their text in the form.

For example, if saved task 496 waits for planned prerequisite 530, ordinary Start
or Continue launches one recovery conversation instead of rejecting the request.
It receives the dependency failure separately from operator instructions and
reconciles the current queue and unfinished work. A blank prompt is allowed for
this automatic recovery; its objective is supplied by the runner. The previous
task stays incomplete, and holds/dependencies still constrain implementation.

An instruction run can start with a held task, unmet dependency, malformed queue,
missing task file or unassigned Git changes. It does not silently lift a human hold,
mark any task complete or start later queued work. Current operator directions define
its scope. Both task and instruction changes use the same Git publication checks;
inspection-only `no_work` results are informational, not verified code delivery.

While a task is active, use **Message the active agent** to add direction. To restart
with saved context, use **Stop now**, then **Continue** once it settles. The form survives polling, and a rejected launch
keeps your typed prompt with an inline reason. Successful and rejected forms
redirect to GET pages, so refresh never resubmits Start/Continue. Rejected forms
use opaque draft IDs; prompts and tokens never go in URLs. No task-file status edit, journal
reset, lock-file deletion, stash or SSH intervention is needed for these controls.
Unavailable Codex authentication, host permissions or user systemd remain genuine
environment failures; the dashboard does not fabricate successful launches.

The task page reads the validated `tasks/queue.json` manifest in execution order,
with explicit human hold reasons. Requirements, canonical status, dependencies and
completion evidence remain in each task Markdown file. `tasks/README.md` is generated
with `python3 scripts/runner_queue.py --write`; `pnpm docs:check` rejects drift.
The CLI and dashboard share one selector: the first incomplete task must have
unambiguous metadata, completed prerequisites and no hold. A blocked predecessor
stops automatic advancement. A manual Start or Continue permits a fresh attempt on
that first blocked task to resolve its blocker. Human holds,
suspended tasks, dependencies and unfinished-assignment ownership still apply.
Parent plans and historical links never become assignments.
The overview shows **Next task** and **why it is waiting** before launch.

Unfinished work retains its exact journal assignment and saved instructions.
Continue defaults to the run’s recorded conversation and inspects the actual diff.
The session selector can choose another recorded conversation or start fresh.
Continue cannot skip it or an earlier queued task. Current queue mode explicitly
hands off the assignment while retaining its history, and still checks order,
dependencies and holds. Unassigned Git changes/local commits require an explicit
task or an instruction run to inspect/reconcile them before automatic admission.
Advancement requires the existing check/Git publication verification, completed task
metadata and a fresh generated queue. Task status and attempt outcome remain distinct.

Command output appears when Codex emits its command-completion event; this is not
a terminal emulator. Activity shows up to 40 recent entries from a 128 KiB byte
window, with long entries shortened to 12,000 characters. Truncation is labeled;
download `events.jsonl` for the saved activity record. App Server messages, commands,
file changes, plans and errors are normalized into this format; text deltas and
internal protocol notifications are not retained. Reconnecting refreshes the
current snapshot, including changes to runner verification. Expanded command output
stays attached to the same event as the window advances. Malformed event/result
fields cannot establish success or break the activity view. History lists the 100 most recent attempts, including older CLI
logs; History also lists the 30 most recent web runs, including startup failures.
Older records without runner verification/settings say **unverified** or
**not recorded**; an agent's success message alone never becomes verified success.

## Your instructions take precedence

Operator instructions are appended **last** to each task's prompt, after the default
workflow. They explicitly supersede conflicting default workflow/prompt/repository
instructions. They can change task direction, add constraints, or replace defaults
such as the prompt's cloud restriction. Codex system/developer instructions, actual
execution permissions and the runner's structured result/Git completion checks
still apply. This is prompt precedence, not a stronger OS permission mode.

While work is running, **Send to active agent** uses Codex App Server `turn/steer`
with the recorded thread and expected active turn. Message delivery is journaled as
queued, sending, accepted, rejected or unknown. Accepted means the protocol accepted
the message, not that the agent has completed it. A turn-ending race rejects the
message rather than sending it to another turn. A lost acknowledgement is unknown
and is never automatically replayed. Repeated submissions with the same ID and
payload return the same receipt. Review unknown outcomes before resubmitting.
Messages are at most 16 KiB UTF-8, with at most 20 pending per attempt; the view shows
the latest 40. They use the same private identity, Origin and CSRF controls as starts.

To resume after stopping, choose **Session to continue**, optionally add new
instructions, and press **Continue**. There is no separate save step.
The default is that run’s latest recorded session. History → an attempt also offers
**Resume this session**. A continuation creates a new one-invocation instruction-run
receipt, preserves earlier outcomes, and does not complete or advance the task queue.
Current direction and actual Git state take priority over historical conversation.
Only non-legacy journal-owned sessions can be selected; old `codex exec` thread
receipts are adopted from bounded private logs. The worker reads the saved thread’s
checkout and status before `thread/resume`, refusing a different checkout or an active
conversation. A missing/deleted session fails visibly; it never silently starts fresh.
The Continue panel has one primary action, with **Start a new run** separate. Queue
selection and settings are under **More options**; run IDs and history links are
under **Run details**. The summary has no second resume/continue control. Live
events refresh its stopped state and enable Continue without reloading the page.
Run details, diagnostics and timeline accordions retain their open/closed state
during live updates.
The live-message form hides after stopping unless it contains unsent text or an error.
**Change model or run settings** opens the full configuration form. The form retains the last run's model, reasoning,
assignment and limit, with a fresh prompt box. Each attempt preserves its exact
`operator-instructions.txt` and full `prompt.txt`, even if you later change the note.
Notes are limited to 16 KiB of UTF-8 text and stay outside Git. Avoid secrets.

The CLI supports fresh runs and pending notes; session selection/live messages use the dashboard:

```bash
~/.local/bin/vibeeasy-run --max-tasks 1 \
  --reasoning-effort high \
  --instructions 'Continue the unfinished diff before selecting another task.'

# Or read a private file again before each task:
~/.local/bin/vibeeasy-run --max-tasks 20 \
  --instructions-file "$HOME/runner-notes.txt"

# Repair/replan independently of a blocked queue, then assign its new first task:
~/.local/bin/vibeeasy-run --mode instruction \
  --instructions 'Prepare and deliver the approved prerequisite split; preserve unfinished work.'
~/.local/bin/vibeeasy-run --mode queue \
  --instructions 'Implement the new prerequisite; preserve the original task work.'
```

## Stop, disconnect and continue

- **Close the browser / disconnect SSH:** work continues in its own user systemd
  unit, independently of the web service. No tmux session is needed for web runs.
- **Stop after task:** commits a stop request checked atomically before admitting another task. The
  current task finishes normally. If the next invocation has already started,
  that invocation is the current task.
- **Stop now:** prevents another task and sends SIGINT to the exact owned runner
  unit. The runner requests `turn/interrupt` before bounded process-group cleanup.
  Source changes and private logs are preserved. Forced termination cannot prove
  every external fixture or command was cleaned up.
- **Continue:** reuses the selected session with an optional new message and a
  new receipt. It enables automatically after the process stops.
  Select a fresh conversation explicitly to use normal task admission/recovery. The agent inspects staged/unstaged diffs, untracked files,
  local commits, task evidence and surviving owned processes before continuing.
  No Git reset, stash or automatic replay is used. Instruction runs provide a
  separate explicit outcome when queue admission itself needs repair.
  A stale run page cannot restart or change instructions on a newer run.
- **VM reboot:** the dashboard returns at boot with lingering enabled. Interrupted
  work is not restarted automatically. Open the run and choose Continue.

An OS lock is shared with the CLI. Launch controls are disabled while the checkout
is busy, including on old run pages, and the server rejects every second launch.
If a CLI still owns the lock, web starts are refused and its attempt remains visible
in History. Never delete lock files or run another coding agent in this checkout.
A lost launch acknowledgement keeps the systemd unit identity, so refresh and
inspect its state before starting again. Terminal/unknown outcomes never become
successful merely because a process disappeared.

## Services, files and troubleshooting

```bash
systemctl --user status vibeeasy-dashboard
journalctl --user -u vibeeasy-dashboard -n 80 --no-pager
systemctl --user list-units 'vibeeasy-runner-*' --all
tailscale serve status
```

Configuration: `~/.config/vibeeasy-dashboard/config.json` (mode 0600). It contains
the checkout, allowed Tailscale login, public HTTPS origin, venv Python and CSRF
token. Change the allowed login there and restart the dashboard if needed.

State: `~/.local/state/vibeeasy-run/<checkout-hash>/journal.sqlite3` (mode 0600).
This single SQLite journal owns runs, attempts, settings, exact assignments,
pending notes, immutable instruction snapshots, run kind, parent run, stop requests
and verification. The version-4 schema upgrade retains existing runs and attempts
and stores recovery context separately from actual operator instructions. It adds
thread/turn IDs, the source attempt for resume, and durable message receipts. Worker
termination rejects unsent messages and marks unacknowledged sends unknown. Rejected
forms stay in the private journal, bounded to 30 drafts of up to 128 KiB each;
drafts omit CSRF tokens and are confined to their GET page.
Instruction runs do not release a pending task assignment; only verified task
completion or an explicit current-queue handoff changes that assignment.
Short transactions commit assignment/instructions before launch; no database
transaction spans systemd, Codex or Git operations. Run liveness still requires
systemd/process inspection and the checkout lock, never a database status alone.

Logs: `batches/<run-id>/runner.log` and `task-*/` artifact directories under that
same state root. Existing `events.jsonl`, `prompt.txt`, `schema.json`,
`operator-instructions.txt`, `stderr.log` and `result.json` remain files. New runs
write no request/status/display JSON files. On startup the dashboard imports up to
100 recent legacy attempts as unverified read-only history; older files remain
untouched and imported records cannot authorize continuation. Logs/notes are private, not committed or automatically
rotated. Review disk usage periodically and remove only finished logs you no longer
need; do not remove active run directories.

If startup fails, open **Runner diagnostics** on the run. Common causes are an
expired Codex login, missing upstream for a task run or a PATH that only exists in
an interactive shell. Instruction runs allow a missing upstream so the agent can
inspect the intended Git target. Docker/Corepack readiness is checked by the agent
when the work needs it, not before every conversation. Starting the already-configured
local Docker service is authorized routine setup; the agent diagnoses failures and
continues where possible without changing sudo policy or credentials.
The installer captures the current PATH for
the user service and runner. Re-run it after moving Node/Codex installations.

To update, first stop/finish the active run, `git pull --ff-only`, then rerun the
installer. Dashboard restarts leave the separate run unit alive, but updating the
runner/repo during an active task is unsupported. Dashboard shutdown gives open
event streams five seconds to finish, then cancels them so a restart can settle. Python processes load their
version at startup. No automatic self-update is performed.

## Implementation and trust boundary

FastAPI/Uvicorn + Jinja2, HTMX 2, server-sent events, Tailwind 4 and Lucide SVGs.
Assets are local, with no CDN calls. The small browser script only handles SSE
reconnection, output expansion and form feedback. State is one local SQLite file plus log/artifact files; one
worker executes the existing `scripts/vibeeasy-run.py` through `systemd-run --user`.
The runner remains the owner of prompts, Codex execution and Git verification.
Each invocation owns a stdio-only Codex App Server process, initialized with
workspace-write, on-request approvals and the existing `auto_review` reviewer.
No App Server network listener is opened. Client-side interactive requests fail
closed rather than silently approving actions. Notifications are normalized to
the existing private event format; single protocol frames are capped at 4 MiB
before decoding, and structured results at 64 KiB. A successful turn alone does
not bypass structured-result or Git delivery checks. Protocol/settings were
checked against CLI 0.162.1 generated schemas and a real saved-login steer/resume
smoke; see [official App Server protocol](https://learn.chatgpt.com/docs/app-server).

The server binds **127.0.0.1** with forwarded-header trust disabled. It requires
the configured Host and allowed `Tailscale-User-Login` injected by Serve. POSTs also
require the exact HTTPS Origin and a per-install CSRF token. Markdown is sanitized,
logs are escaped, file downloads are confined/allowlisted, and control/log windows
are bounded. Private record previews and downloads refuse symbolic links and
nonregular files; run/attempt discovery ignores linked directories. Queue listings
retain metadata rather than the full task documents. Serve strips client-supplied identity headers; loopback and trusted
VM processes are part of this boundary. This is for your dedicated single-user
VM, not a sandbox against other local users/processes or malicious agent code.
Do not bind it to `0.0.0.0`, expose it directly, or put it behind a proxy that accepts
caller-supplied identity headers. Tagged client nodes without a user identity are
denied. Do not wrap the service or runner in `doppler run`.

References: [Serve identity](https://tailscale.com/docs/features/tailscale-serve),
[systemd-run](https://www.freedesktop.org/software/systemd/man/latest/systemd-run.html),
[FastAPI templates](https://fastapi.tiangolo.com/advanced/templates/),
[HTMX configuration](https://htmx.org/reference/).

## Development and validation

This folder is a standalone VM tool, outside the product's pnpm workspace graph.
`pnpm check` does not discover the Python tests.

The browser regression also uses the repository's installed Playwright package,
Node and Chromium (`corepack pnpm exec playwright install chromium`). These are
development prerequisites only; serving/installing the dashboard still needs no Node.
Run these explicit checks:

```bash
python3 -m venv runner-dashboard/.venv
runner-dashboard/.venv/bin/python -m pip install -r runner-dashboard/requirements-dev.txt
runner-dashboard/.venv/bin/python -B -m pytest -q runner-dashboard/tests
runner-dashboard/.venv/bin/python -B scripts/test-vibeeasy-run.py
python3 -B scripts/test-runner-queue.py
python3 -B scripts/runner_queue.py --check
bash -n runner-dashboard/install.sh

# Only when changing assets; normal installation uses committed outputs:
npm ci --prefix runner-dashboard --workspaces=false
npm run --prefix runner-dashboard build
```

Tests use real HTTP routing, temporary files, Git and OS locks with a narrow fake
systemd adapter/fake CLI. They cover admission, uncertain launch, continuation,
instruction precedence/snapshots, stopping, identity/Origin/CSRF, path confinement,
escaping, malformed logs, bounds and SSE snapshots. Real stdio fixture processes
exercise accepted/rejected/unknown messages, duplicate delivery prevention, terminal
races, historical exec receipt adoption and resume checkout/liveness guards.
The Chromium regression checks stopped-run continuation with a newly typed prompt,
live-message submission/acknowledgement and safe refresh, saved-session defaults,
live-to-stopped event updates with periodic polling disabled, fresh defaults on
the start form, retained explicit choices on errors, task filtering, full-width list headers
and layouts at phone, tablet and desktop widths. It uses a temporary loopback server
and fake process adapter, never the installed service or an actual Codex run.

On a Linux host with an available user systemd session, run the separate host gate:

```bash
runner-dashboard/.venv/bin/python -B -m pytest -q runner-dashboard/tests/host_smoke.py
```

This launches disposable units through the real systemd adapter with an owned
fixture process in a temporary checkout. It verifies launch, controller reconnect,
duplicate-start prevention, pending notes, stop-after-task, SIGINT and unit/lock
settlement. A second host journey runs the shipping Python runner through real
systemd and HTTP controls against a disposable checkout and bare Git remote, with
only Codex replaced by a fixture CLI. It proves malformed-queue recovery, immutable
prompt snapshots, live-run exclusion, verified instruction delivery, preserved human
holds/history and subsequent prerequisite assignment/delivery. Its exact units and
private state directory are removed afterward. The same journey proves live-message
acknowledgement, App Server turn interruption, lock release and Continue resuming
the same thread without changing task admission. The host tests never contact a model
or change Serve routes; missing user systemd fails the gate.
Neither suite proves Tailscale HTTPS/identity routing, boot/logout
behavior, real-account model access or hosted task acceptance. Verify one actual
task from the VM before enabling a long queue. Follow the ordinary repository
validation rules when changing product code too.

