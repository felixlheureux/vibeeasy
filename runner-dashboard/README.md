# VibeEasy runner dashboard

A small private control room for the existing [task runner](../docs/vibeeasy-task-runner.md).
Use it from your phone or Mac while connected to Tailscale. It runs on the dedicated
Ubuntu VM as your normal user and reads the actual checkout and existing private logs.

## Runner validation progress

[Task 537](../tasks/537-runner-owned-validation-lifecycle.md) owns validation as a phase of the current run. The task card shows the runner's phase, active and settled checks, elapsed validation time, coding turns, repair cycles and full-gate invocation count. It links private check logs and the bounded Turbo report. Failed checks resume repair on the same task; successful checks resume metadata closeout and delivery. Stop/Continue/Resume/instruction controls remain available. After a supervisor interruption the run page identifies an exact live validation child and offers **Stop owned validation**; after it settles, Continue inspects its durable terminal receipt. A message sent between managed turns is queued for the next turn with a visible delivery state.

The runner records actual process exits and candidate identity; agent result prose does not verify managed checks. Use the [validation cadence](../docs/testing.md#validation-cadence-and-closeout) to avoid repeating a full gate for no-op formatting or verified completion-metadata edits.

## Install on codex-vm

First finish or stop your current CLI run. Update this checkout only while no agent
is editing it. The existing Codex, Docker, Git SSH/upstream, Node and Corepack setup
from [local development](../docs/local-development.md) is still required.

```bash
cd ~/work/vibeeasy
git pull --ff-only
sudo apt update
sudo apt install -y python3-venv bubblewrap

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

1. New runs default to **medium reasoning** and **20 tasks**. Leave Assignment
   blank to follow the current queue, or choose a task in **Task queue → Configure this task**.
2. Choose the model, reasoning and task limit. Permissions remain **Approve for
   me / workspace-write**. An exact assignment always runs one task.
3. Optionally add **Your instructions**, then start. The live view shows the exact
   task when the agent announces it, messages, commands, output, outcome and checks.
4. Adjust the limit for sequential tasks when needed. The agent
   diagnoses and fixes routine failures within its invocation. An unresolved blocker,
   unpassed required check or invalid publication stops automatic advancement.

### Recover and redirect from the dashboard

Run outcome and checkout ownership are separate. A stopped `blocked`/`failed` attempt
is history, not a permanent checkout lock. Keep one process writing the checkout at
a time. Use **Start a run** to choose the next action:

| Run mode | Outcome |
| --- | --- |
| Next task (default) | Starts the next task in the current queue, with a new conversation. Admission failures launch recovery automatically. |
| Resume work | Select a saved session to reuse its context, or start a fresh conversation on the unfinished assignment. |
| Run my instructions | Starts one directed conversation independently of task eligibility. Requires a prompt. |

The form defaults to **Next task**, a new conversation and a blank prompt, even
when the previous run used a different mode. Reasoning starts at **medium** and
the task limit at **20**, regardless of previous run settings; the model can carry
forward. Explicitly reopening a saved run’s settings retains its selected values,
and Continue preserves that run’s settings. Configuring an explicit task selects
Resume work so that assignment is used. Rejected submissions retain the operator’s explicit choices and prompt.
The session selector stays available in every mode. Choosing a saved session switches
to **Resume work** and resumes that conversation before returning to queued tasks.
The task limit stays editable; selecting a session does not force it to one. Explicitly choosing **Next
task** or **Run my instructions** clears the session choice to start fresh. The server
honors an explicitly submitted saved session regardless of the posted mode; it never
silently replaces the selected conversation with a fresh one.

**Run history** lists runs. Every entry opens the same run page, which contains
activity, results, instruction snapshots and private log downloads. There is no
separate attempt page or session-selection panel. A run that contains several tasks
has links under Run details to inspect each task on that same page. Current/latest
run and History links make navigation explicit. History offers Current run while
work is active, or Start a run when idle, never both. Historical CLI logs use this view
with their original unverified status and unrecorded settings intact.

For example, if saved task 496 waits for planned prerequisite 530, ordinary Start
launches one recovery conversation instead of rejecting the request.
It receives the dependency failure separately from operator instructions and
reconciles the current queue and unfinished work. A blank prompt is allowed for
this automatic recovery; its objective is supplied by the runner. The previous
task stays incomplete, and holds/dependencies still constrain implementation.

An instruction run can start with a held task, unmet dependency, malformed queue,
missing task file or unassigned Git changes. It does not silently lift a human hold,
mark any task complete or start later queued work. Current operator directions define
its scope. Both task and instruction changes use the same Git publication checks;
inspection-only `no_work` results are informational, not verified code delivery.

The latest run keeps one full-width instruction box below the task details, immediately
above the recent-window notice and log entries at every screen size. While active, it
sends direction to the agent. Once stopped, including blocked or failed, it becomes
**Continue with instructions** and resumes that run’s saved conversation. Typed text
survives this transition without a page refresh. A blocker stops automatic work;
it never disables this manual continuation. If no conversation was recorded, the
box explicitly says it will continue with the files in a new conversation.
A rejected launch
keeps your typed prompt with an inline reason. Successful and rejected forms
redirect to GET pages, so refresh never resubmits a start or message. Rejected forms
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
stops automatic advancement. A manual start permits a fresh invocation on
that first blocked task to resolve its blocker. Human holds,
suspended tasks, dependencies and unfinished-assignment ownership still apply.
Parent plans and historical links never become assignments.
The overview shows **Next task** and **why it is waiting** before launch.

Unfinished work retains its exact journal assignment and saved instructions.
Resume work can reuse a recorded conversation or start fresh on that assignment,
with the actual Git diff still authoritative. Next task explicitly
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
fields cannot establish success or break the activity view. Click a log message or
its **Open** button to read a snapshot in a dialog with its own scroll area. New
activity continues behind it without replacing its text or moving its scroll position,
even when the original entry leaves the recent window. Click the backdrop, press
Escape or use Close to return to the feed. Clicking inside or dragging text out of
the window keeps it open. The snapshot has the same 12,000-character bound and truncation notice;
the raw log download preserves the full emitted record. Log text is displayed as
text, never interpreted as HTML.

**Agent messages** opens a separate dialog containing only recent agent updates,
newest first, for the task being viewed and its recorded conversation continuations.
It shares one bounded recent 2 MiB of events across that conversation
on demand and filters for agent updates before applying the 40-message limit, so
command bursts do not displace updates from the mixed feed’s shorter window. Each
message keeps the same 12,000-character display bound and truncation notice. The
dialog stays still during live updates; **Refresh** explicitly loads newer messages.
A failed refresh preserves the existing snapshot and shows a retry message. Close,
Escape and backdrop dismissal work as in the individual-message reader.

History lists up to
100 recent runs, including startup failures and imported CLI history.
The activity heading links to the assigned task. Instruction runs link to the task
announced by the agent, labeled as reported progress rather than queue admission.
Older agents without exact task announcements use unambiguous task-number references
in agent progress; commands and their output never select a task. The display replays
at most 2 MiB of new log data per update, ignores records over 64 KiB and caches up
to 100 display cursors in memory. Backfill does not display an earlier task as current.
The final blocker summary and next action appear once; distinct runner failures
remain visible separately.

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

To resume after stopping, type instructions on the latest run page and press
**Continue with instructions**. Its saved session is selected automatically. To choose
a different session, open **Start a run** and choose it under **Session to continue**.
Continue preserves a task run’s original task limit and verified count. It first
resumes the saved conversation without task-admission blockers, then returns to
the current queue after verified recovery delivery, using the remaining task budget.
The recovery invocation does not count as a completed task. Later queued tasks
use fresh conversations. A blocked/failed recovery stops advancement and keeps
both progress and the pending assignment. A deliberately directed instruction run
still runs once; continuing it retains that mode. Older continuations that were
incorrectly converted to one instruction recover the task settings from their
recorded conversation ancestry.

Each invocation still owns its original immutable logs and result. **Earlier
activity** stays below the latest logs, including before new output arrives, with
clickable message readers and a link to the earlier run’s full files. This section
stays still while current logs stream. It follows only recorded conversation
continuations, never an unrelated previous run. Its 128 KiB read budget, 40-entry
limit and 20-segment traversal bound apply across the source chain. The Agent
messages dialog includes these earlier updates within its shared 2 MiB budget.
Missing earlier logs are reported explicitly. Current direction and actual Git
state take priority over historical conversation; earlier outcomes are not
presented as the new invocation’s result.
Only non-legacy journal-owned sessions can be selected; old `codex exec` thread
receipts are adopted from bounded private logs. The worker checks the saved
thread’s checkout and status before `thread/resume`, refusing another checkout
or an active conversation. A missing/deleted session fails visibly and never
silently starts fresh.

Live events update the run’s stopped state without reloading. Details, diagnostics
and command-output accordions retain their open/closed state during updates. The
instruction box remains available on the latest stopped run. Historical runs link
to the latest run; their controls cannot start competing work.
Each task keeps its exact instructions and full prompt in private files, available
under **Files and diagnostics** within its activity. Instructions remain limited
to 16 KiB of UTF-8 text outside Git. Avoid secrets.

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
  current task finishes normally, and **Send to active agent** stays available
  for that active turn. Sending direction does not cancel the stop request or
  allow another task to start. If the next invocation has already started,
  that invocation is the current task. **Undo stop** cancels the pending request
  while the run is active. Undo and the runner’s stop checkpoint use the same
  SQLite transaction guard: if stopping wins first, Undo reports that it is too
  late and never restarts work. Repeated Undo submissions are harmless.
- **Stop now:** prevents another task and sends SIGINT to the exact owned runner
  unit. The runner requests `turn/interrupt` before bounded process-group cleanup.
  Source changes and private logs are preserved. Forced termination cannot prove
  every external fixture or command was cleaned up.
  Immediate interruption cannot be undone or downgraded to a graceful stop. The
  journal’s existing integer stop field records none (0), after-task (1) or immediate
  (2), preserving nonzero stop behavior for workers already running with schema v4.
- **Resume work:** use the start form and explicitly select the saved session.
  The agent inspects actual Git changes and surviving owned processes before
  continuing. No Git reset, stash or automatic effect replay is used.
- **VM reboot:** the dashboard returns at boot with lingering enabled. Interrupted
  work is not restarted automatically. Use Start a run → Resume work to continue.

An OS lock is shared with the CLI. Launch controls are disabled while the checkout
is busy, including on old run pages, and the server rejects every second launch.
If a CLI still owns the lock, web starts are refused and its run remains visible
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
and verification. The in-place schema upgrade retains existing runs and attempts
and stores recovery context separately from actual operator instructions. It adds
thread/turn IDs, the source attempt for resume, durable message receipts, task phase
and runner-owned check receipts. Worker termination rejects unsent messages and marks unacknowledged sends unknown; queued messages between managed turns target the next turn. Rejected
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
On Linux, install the distribution’s `bubblewrap` package so Codex finds `bwrap`
on PATH. Existing missing-helper warnings remain historical log evidence; later
Codex processes use the installed helper. See the [Codex sandbox prerequisites](https://learn.chatgpt.com/docs/sandboxing#prerequisites).
The installer captures the current PATH for
the user service and runner. Re-run it after moving Node/Codex installations.

To update, first stop/finish the active run, `git pull --ff-only`, then rerun the
installer. Dashboard restarts leave the separate run unit alive, but updating the
runner/repo during an active task is unsupported. Dashboard shutdown gives open
event streams five seconds to finish, then cancels them so a restart can settle. Python code and the full template set load together at startup; template edits
remain invisible until the dashboard restarts. No automatic self-update is performed.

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
live-to-stopped event updates with periodic polling disabled, Next task/new-session
defaults, History → Run navigation and downloads, retained explicit choices on
errors, task filtering, full-width list headers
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
acknowledgement, App Server turn interruption, lock release and the resume API reusing
the same thread without changing task admission. The host tests never contact a model
or change Serve routes; missing user systemd fails the gate.
Neither suite proves Tailscale HTTPS/identity routing, boot/logout
behavior, real-account model access or hosted task acceptance. Verify one actual
task from the VM before enabling a long queue. Follow the ordinary repository
validation rules when changing product code too.

