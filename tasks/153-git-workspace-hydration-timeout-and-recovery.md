# Task 153 — Git Workspace Hydration Timeout and Recovery

**Priority:** P0 — Task-146 cloud-acceptance blocker

## Task-size gate — must pass before implementation

One outcome: make cold Git workspace hydration diagnosable, deadline-aware, and safely recoverable when a Git subprocess stalls or is interrupted.

```text
- GitManager / workspace hydration only
- exact Git operation classification
- enclosing operation-deadline integration
- interrupted-clone recovery
- focused real-cloud cold hydration proof
- no source-model redesign
```

## Goal

Eliminate opaque `git_command_timed_out` failures during cold `workspace.ensure` by:

```text
1. identifying the exact Git operation that failed;
2. deriving Git command budgets from the one enclosing workspace OperationDeadline;
3. preserving truthful timeout/outcome semantics;
4. detecting and repairing incomplete cold clones safely;
5. proving repeated fresh-project hydration in real cloud.
```

## Why now / dependency

During the Task-146 cloud suite, at least two independent cold-workspace tests failed before their intended assertions in the same phase:

```text
workspace.ensure
→ git_hydration
→ workspace.outcome_unknown
→ private cause: git_command_timed_out
```

The fixture cleaned up each Sandbox.

Current `GitManager.hydrateWorkspace()` uses the same timeout cause for:

```text
test -d /workspace/project/.git
git clone
git branch --show-current
git checkout <branch>
```

so the current telemetry does not prove which command timed out.

For freshly created Projects, `git clone --branch vibeeasy/dev ...` is the leading hypothesis because:

```text
gitCloneTimeoutMs = 25 s
runCommand output wait ≈ process timeout + 5 s
observed git_hydrate_ms ≈ 31 s
```

but that remains an inference until command-level evidence is added.

Task 146 must remain open until this prerequisite is fixed and real-cloud cold hydration is reliable.

## Required context

Read:

```text
tasks/141-cold-project-workspace-ensure-reliability.md
tasks/146-code-intelligence-cloud-acceptance.md
tasks/151-dev-server-readiness-failure-evidence.md
tasks/152-workers-observability-diagnostics-enablement.md
tasks/TEMPLATE.md
docs/testing.md
docs/external-dependency-research.md

apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/deadlines.ts
apps/platform/src/sandbox/errors.ts
packages/config/src/policy.ts

tests/cloud/workspace-cold-ensure.cloud.test.ts
tests/cloud/code-intelligence.cloud.test.ts
tests/cloud/fixtures.ts
```

## Current implementation / starting map

Current cold hydration:

```text
WorkspaceManager.prepare()
→ configureGitAccess()
→ GitManager.hydrateWorkspace()
   → mkdir /workspace/project
   → test -d .git
   → if missing:
        git clone --branch vibeeasy/dev <managed repo> /workspace/project
   → else:
        git branch --show-current
        git checkout vibeeasy/dev if needed
```

Current clone command additionally sets:

```text
http.lowSpeedLimit=1000
http.lowSpeedTime=10
```

Current timeout ownership:

```text
overall workspace operation deadline = 120 s default
gitCloneTimeoutMs = 25 s
gitOperationTimeoutMs = 30 s
runCommand output wait = command timeout + 5 s unless an explicit deadline is passed
hydrateWorkspace currently receives no OperationDeadline
```

This means Git hydration can fail on a fixed sub-deadline even when the enclosing operation still has substantial safe budget remaining.

## Upstream Git / GitHub research — revalidate before implementation

Official Git documentation confirms:

```text
git clone --depth <n>
  creates a shallow clone with truncated history

--depth implies --single-branch unless --no-single-branch is supplied

git clone --single-branch
  clones only history leading to the requested branch tip
  and configures later default fetches for that branch

--no-tags
  avoids cloning tag refs and persists that fetch behavior
```

GitHub's repository-limit guidance says automated clone/fetch workloads should optimize clone strategy and notes that shallow clones impose less server burden and may perform better.

Official Git config documentation confirms:

```text
http.lowSpeedLimit
http.lowSpeedTime
```

abort the HTTP transfer when transfer speed remains below the configured threshold for the configured duration.

Therefore distinguish:

```text
Git/curl low-speed abort
!=
VibeEasy process timeout
!=
overall workspace operation deadline
```

Do not treat these as interchangeable retry signals.

### VibeEasy-specific implication

The development workspace requires:

```text
current vibeeasy/dev source
ability to edit
ability to commit new local checkpoints
ability to fetch/push current branch during workspace.checkpoint
```

It does **not** obviously require full historical Git ancestry during initial cold hydration.

Evaluate, with tests, whether the canonical cold clone should become:

```text
git clone
  --branch vibeeasy/dev
  --single-branch
  --depth 1
  --no-tags
```

or a similarly minimal clone.

Do not adopt shallow clone mechanically: checkpoint fetch/ancestor verification semantics must remain correct. If shallow history breaks the existing fast-forward/divergence logic, either deepen/fetch explicitly at checkpoint time or retain enough initial history to preserve correctness.

## Locked decisions / invariants

```text
- GitHub vibeeasy/dev remains durable development source truth;
- /workspace/project remains the canonical mutable checkout;
- no R2/filesystem snapshot persistence returns;
- cold Sandbox compute remains disposable;
- one enclosing OperationDeadline owns workspace.ensure;
- Git subcommands consume bounded slices of remaining operation budget;
- a fixed Git timeout may remain as a ceiling, but may not silently ignore the enclosing deadline;
- do not simply increase gitCloneTimeoutMs before measuring the exact command and failure mode;
- command-level private evidence identifies the Git operation without logging credentials or repository contents;
- public errors remain provider-neutral;
- interrupted clone recovery may delete only a proven incomplete, unprepared cold checkout whose durable truth is still GitHub;
- never delete a prepared checkout that may contain uncheckpointed user edits;
- .git directory existence alone is not proof of a valid hydrated workspace after an interrupted clone;
- no blind retry of side-effectful/unknown Git work;
- successful clone/fetch/push behavior must remain compatible with checkpoint durability.
```

## Implementation decisions still open

```text
- whether cold clone uses --depth 1 / --single-branch / --no-tags;
- exact canonical Git timeout ceiling after measured cloud evidence;
- exact per-command remaining-budget/headroom formula;
- exact validation for "complete hydrated checkout";
- whether interrupted clone uses clone-to-temp + atomic rename or validated cleanup/reclone in place;
- checkpoint-time deepening/fetch behavior if shallow history is adopted;
- exact low-speed threshold/time after observing real provider behavior.
```

Prefer the simplest correct design.

## Engineering proof obligations

Prove:

```text
- every Git timeout identifies the exact operation privately;
- cold clone consumes the enclosing operation budget rather than an isolated blind 25 s deadline;
- insufficient remaining budget prevents starting another expensive Git command;
- Git low-speed abort is distinguishable from VibeEasy process timeout;
- .git alone is never accepted as proof of complete hydration after interrupted clone;
- incomplete cold clone can be recognized and recovered safely;
- prepared/uncheckpointed workspace is never deleted by recovery;
- expected branch and HEAD are valid before hydration is marked complete;
- checkpoint fetch/push/fast-forward verification still works after the chosen clone strategy;
- repeated fresh-project real-cloud hydration is stable;
- no timeout increase is accepted without measured evidence.
```

# Implementation playbook

## Milestone 1 — exact Git command evidence + deadline propagation

### Deliverable

`hydrateWorkspace()` receives the enclosing operation deadline or equivalent remaining-budget capability.

Every Git call has an explicit operation identity such as:

```text
repository_check
clone
branch_check
checkout
head_verify
fetch
push
remote_verify
```

Private failure evidence includes at minimum:

```text
phase=git_hydration
git_operation
duration_ms
configured_timeout_ms
remaining_operation_ms
timed_out
exit_code when known
```

Do not log credentials, authenticated URLs, source content, or full arbitrary stderr as generic telemetry.

### Validate before continuing

Focused tests prove the currently generic timeout can now identify the specific command.

## Milestone 2 — safe hydration/recovery + clone strategy

### Deliverable

Establish a stronger hydration invariant than `.git exists`.

Conceptually, a usable checkout should prove at least:

```text
valid Git work tree
expected branch/ref resolvable
HEAD resolvable
working tree rooted at /workspace/project
```

If an interrupted cold clone leaves partial state:

```text
unprepared physical generation
+ no durable local edits
+ invalid/incomplete checkout
→ remove only that incomplete checkout
→ clone cleanly if remaining deadline permits
```

Evaluate the minimal clone strategy:

```text
--branch vibeeasy/dev
--single-branch
--depth 1
--no-tags
```

against checkpoint semantics.

Git documents that `--depth` implies `--single-branch`; keep explicit flags if they make the product intent clearer.

Do not add `http.postBuffer` tuning: Git documents that raising it is generally not an effective solution for ordinary transport problems.

### Validate before continuing

Deterministic tests cover:

```text
complete fresh clone
partial .git from interrupted clone
wrong/missing HEAD
wrong branch
remaining deadline too small
low-speed Git failure
process timeout
checkpoint after chosen shallow/full clone strategy
```

## Milestone 3 — repeated real-cloud cold hydration proof

### Deliverable

Deploy the exact current Sandbox package/image and run fresh cold hydration repeatedly.

Minimum acceptance exercise:

```text
create fresh Project
workspace.ensure
destroy physical Sandbox only
workspace.ensure from Git durable source
repeat fresh/cold sequence at least 3 times
```

For every failure capture:

```text
git_operation
duration
remaining operation budget
Git failure class
whether partial checkout existed
recovery decision
cleanup result
```

This is correctness/reliability proof, not a benchmark.

## Timeout policy

Do not start by changing:

```text
gitCloneTimeoutMs = 25 s
gitOperationTimeoutMs = 30 s
defaultOperationTimeoutMs = 120 s
```

First add exact evidence and deadline propagation.

If repeated successful/failed real-cloud measurements prove healthy clones commonly exceed 25 s while the overall workspace deadline has ample budget, then change the canonical Git clone ceiling deliberately.

The chosen value must be justified in the completion report.

Do not increase `defaultOperationTimeoutMs` merely to hide Git latency.

## Git transport rules

Current low-speed settings:

```text
http.lowSpeedLimit=1000
http.lowSpeedTime=10
```

Git's documented semantics mean a connection below 1000 B/s for 10 seconds is intentionally aborted by Git/curl.

Treat that as a transport failure, not as VibeEasy's own command timeout.

Reassess these values only from measured Cloudflare↔GitHub behavior. Do not remove the protection simply because a clone timed out elsewhere.

## Prohibited shortcuts

```text
- raise clone timeout before identifying the exact timed-out command;
- treat .git existence as successful hydration;
- blindly rerun clone into a partial checkout;
- delete any prepared workspace with possible uncheckpointed edits;
- retry every Git error generically;
- log authenticated clone URLs or GitHub tokens;
- add http.postBuffer as generic "Git performance tuning";
- make the whole Git history shallow without proving checkpoint ancestry logic;
- switch durable source away from GitHub;
- add a second persistence model.
```

## Failure / recovery cases

```text
repository_check timeout
clone process timeout
Git low-speed abort
clone exits non-zero
clone interrupted after creating .git
valid clone but expected branch missing
checkout timeout
HEAD invalid/missing
insufficient remaining operation budget
checkpoint fetch on shallow clone
remote branch divergence
provider transport outcome unknown
```

Each case must have an explicit recovery/return rule.

## Tests

Required deterministic coverage:

```text
exact per-command timeout classification
enclosing deadline propagated to clone
no new command when budget/headroom insufficient
low-speed abort vs process timeout
partial-clone detection
safe partial checkout cleanup
prepared checkout never deleted
expected branch + HEAD validation
shallow-clone checkpoint compatibility if enabled
fetch/push/remote verification regression
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check

# deploy current development Platform/Sandbox
# run focused fresh/cold workspace.ensure proof >= 3 cycles
# then return to Task 146
```

## Documentation impact

Update durable runtime/testing docs only if the Git hydration/recovery contract or clone strategy materially changes.

If shallow clone becomes canonical, document why it is safe for:

```text
workspace hydration
workspace.checkpoint
remote fast-forward verification
```

## Acceptance criteria

- [x] exact timed-out Git operation is visible privately;
- [x] hydration consumes the enclosing workspace operation deadline;
- [x] Git low-speed abort and VibeEasy timeout are distinguishable;
- [x] incomplete cold clones are detected and recovered safely;
- [x] prepared/user-modified workspaces are never deleted by recovery;
- [x] expected branch and HEAD are verified before hydration succeeds;
- [x] checkpoint durability remains correct with the selected full-history clone strategy;
- [x] timeout policy is justified by measured cloud evidence rather than guesswork;
- [x] at least three repeated fresh/cold real-cloud hydration cycles pass;
- [x] deterministic repository gate passes;
- [x] Task 146 is ready to rerun after this proof.

## Completion evidence — 2026-09-29

Completed by human direction. The deployed development Worker version was `a58de466-6feb-4d42-b2eb-1b73e8812f8a` with Sandbox SDK/container `0.13.0-next.751.1`.

The failing command was `git clone`. Cloud tail showed successful Git smart-HTTP requests followed by a local Sandbox output wait timeout. A process snapshot found Git's root PID absent and a remaining zombie in its supervised process group. Trace2 also showed that its final line can belong to a child session, so root exit is determined by matching the root session ID across a bounded trace. A nonzero root exit is a definite Git failure; a zero-code root exit with only zombie group members can converge only after the staged checkout's worktree, HEAD, remote branch, branch name, and clean state validate. A live descendant or missing proof retains `workspace.outcome_unknown`.

GitHub also intermittently returned 404 for newly created repositories' read-only smart-HTTP advertisement or upload-pack POST even after REST refs were visible. The exact managed read requests now have a short bounded 404 retry. Push and other GitHub responses do not use this retry. The clone remains full-history, and the 25-second Git process cap, 30-second Git operation cap, 120-second workspace deadline, and Git low-speed settings remain unchanged. Disposable staging is the only clone state removed during recovery; prepared Project checkouts are preserved.

Focused Git/process/workspace/outbound tests passed. `corepack pnpm check` passed after the final change. One full `workspace-cold-ensure.cloud.test.ts` run passed in 411.26 seconds: three fresh Projects, each with an initial ensure and three physical Sandbox resets, for 12 successful ensures and nine resets. Its concurrent `wrangler tail` contained 36 successful GitHub outbound responses and no Platform error events. Earlier tailed runs failed and informed the corrections. A second independent post-fix run was requested but its new `wrangler tail` command was rejected, so no second independent run is claimed.

Durable documentation was updated in `docs/architecture.md`, `docs/configuration.md`, and `docs/testing.md`. Temporary timing, process-list, and status diagnostics were removed; bounded root Trace2 and zombie-only process inspection remain as correctness checks.

## Stop condition

Stop when cold Git hydration and interrupted-clone recovery are proven reliable.

Do not optimize repository caching, redesign checkpoint persistence, or broaden this into general Git performance work.

## Non-goals

```text
- No repository cache server.
- No R2 source snapshots.
- No GitHub source-model change.
- No HMR work.
- No code-intelligence changes.
- No generic retry middleware.
```

## Completion report

Report exactly:

```text
Implemented:
Observed failing Git operation:
Git/GitHub research:
Clone strategy:
Deadline model:
Low-speed policy:
Interrupted-clone recovery:
Checkpoint compatibility:
Tests:
Real-cloud fresh/cold evidence:
Timeout decision:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
