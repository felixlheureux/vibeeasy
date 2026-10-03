# Task 190 — Native Sandbox execution, files and managed processes

**Priority:** P0.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md). **Depends on:** [189](189-sandbox-1-release-image-lifecycle.md). **Next:** [191](191-sandbox-1-egress-preview-transport.md).

## Goal and scope

Replace the preview SDK's command/file/process primitives with a narrow native implementation that preserves VibeEasy's execution bounds and source safety. One runtime-I/O migration checkpoint, with three coupled milestones: foreground execution, filesystem operations, and managed dev/semantic processes. No networking redesign, new public tools or full SDK reimplementation.

Follow the parent's clean development break: update callers outright, allow explicitly reported intermediate branch failures, never add old/new runtime aliases or silently relax tests. Task 192 integrates all application workflows and requires a fully green repository.

## Required context / authoritative owners

Read `AGENTS.md`, `tasks/TEMPLATE.md`, parent 188 and 189's actual completion report, plus configuration/testing/architecture rules.

Inspect:

- `apps/platform/src/sandbox/processes.ts`, `processes-bounds.test.ts`, `deadlines.ts`, `deadlines.test.ts`.
- `files.ts`, `files.test.ts`, `directory-list-script.ts`, `workspace-path.test.ts`.
- `git.ts`, `git.test.ts`, `workspace.ts`, `workspace.test.ts`, `checkpoint-quiescence.test.ts`.
- `code-intelligence.ts`, semantic adapter scripts under `apps/platform/semantic/` and their pinned-image smoke runners.
- `ide/runtime.ts`, `ide/operation-deadline.ts`, existing public execution/file/list schemas and `QuotaPolicy`/`RuntimeConfig`.
- Task 189's native ProjectSandbox implementation and generated types.

Research the exact pinned target, not preview types:

- https://developers.cloudflare.com/sandbox/sdk/migrate/commands/
- https://developers.cloudflare.com/sandbox/sdk/migrate/files/
- https://developers.cloudflare.com/sandbox/sdk/migrate/background-processes/
- https://developers.cloudflare.com/sandbox/run-commands/background-processes/
- https://developers.cloudflare.com/containers/api/durable-object-container/
- https://developers.cloudflare.com/sandbox/reference/files/

Resolve renamed documentation routes through the official index when needed. Examples are starting points, not evidence their unbounded buffering or cleanup meets VibeEasy's contracts.

## Milestone 1 — Foreground argv and bounded completion

Replace old ISandbox/ProcessStatus/Process-handle dependencies in the owning provider layer. Preserve explicit argv; no automatic shell concatenation. Shell syntax is allowed only through an intentional shell invocation. Keep native process handles inside the DO and return only supported bounded wire values to the application runtime; do not return arbitrary native objects across RPC by casting.

### Environment and launch

Every call specifies canonical cwd and an explicit safe environment. Native exec does not inherit image WORKDIR or startup env except PATH. Audit each launch: Git, dependency install, Node scripts, dev server, semantic sidecar, Wrangler/D1 export/import/migrate, directory listing and diagnostic probes.

Reuse one small environment owner; preserve the current Project D1 persistence path, package-store settings and required tool variables. Never copy the Worker environment wholesale or place GitHub installation credentials in process env, argv or filesystem. A command that successfully starts but exits nonzero remains a completed command result, not an RPC failure. Missing executable/startup errors must not be coerced to a fabricated successful exit.

### Deadlines and output

The existing absolute operation deadline covers preparation, launch, output, process termination and reconciliation. Pass a bounded remaining duration into the DO; a serialized caller signal is not assumed to work across RPC. Do not create a fresh full budget at each layer.

Drain stdout/stderr concurrently. Retain at most the existing byte budget while continuing bounded consumption/cleanup; account for UTF-8 splits, stderr-only flood, large first chunk, late output, retained pipes and stream failure. Preserve separate streams in the public result. Do not call native `output()` for unbounded customer commands and truncate afterward; do not consume a stream twice. Check whether the selected native API exposes exitCode independently and use its actual types.

Remote timeout enforcement must stop the command/process group, not merely abort Node's wait. Reuse existing supervision where valid or use tested native-compatible GNU timeout/process-group wrappers from the image. Test a forked child, ignored SIGTERM and a descendant holding stdout open. Do not promise arbitrary daemonized work cannot escape a process group unless that is actually enforced. If termination/non-execution cannot be established, preserve `execution.outcome_unknown` and the existing coordination safety policy.

Own cancellation timers/listeners, clear them on exit and all failure paths, and avoid a late abort signaling an already exited process. An HTTP cancellation alone is never rollback. Native `kill` is not assumed to kill descendants. Do not treat exit 124 alone as proof of the wrapper timeout when the command itself can return it; retain trustworthy supervisor evidence or report the ambiguity.

Preserve the wire concepts `exit_code`, `stdout`, `stderr`, `timed_out`, `truncated`, `execution_outcome`. A clean internal refactor is permitted, but all public consumers must agree before 192 is complete. A timeout does not mean filesystem changes were undone.

### Error boundary

Remove old package `/errors` imports as their consumers migrate. Translate real target errors/results into the existing not-started / completed / unknown / stale-generation distinctions. Generic thrown strings, disconnects and native RPC rejection are not proof a command never ran. Preserve original bounded private causes; return only canonical public errors.

## Milestone 2 — Files and bounded directory observation

Use target `Files` in the native DO. Match the downloaded package's exact method signatures and error guard. The docs describe `SandboxFileError.is(error)` with errno codes, not an `instanceof` class. Only proven ENOENT becomes absent; EACCES, ENOTDIR, read interruption or malformed response must not become an empty file/list or a missing prepared marker.

The old `.content`/encoding objects become byte/Response operations. Bound bytes while reading, before `.text()`/`.arrayBuffer()` would collect oversized untrusted input. Preserve intentional full-file limits and line-slice/truncation semantics at their current owners. Snapshot/import/export traffic may have a different, already-defined bound from public source reads; do not cap a DB export at the source-file limit accidentally.

For writes, explicitly create required parents. Native direct writes are not atomic replacement: where VibeEasy promises replacement, use an owned same-directory temporary file and rename, then clean only that temporary file on failure. Preserve old content if streaming/rename fails. Do not delete a prepared source tree as a response to a write error.

Maintain canonical Project-relative path validation and existing symlink/traversal protections, including absolute paths, `..`, `.git`/reserved files where prohibited, and sibling-prefix escapes. Do not claim a string-prefix test or a coordination lease prevents a hostile in-container process from swapping symlinks. Reuse the strongest current containment primitive; document any actual residual limitation rather than weakening it for the new API.

Preserve the existing bounded directory producer instead of replacing it with an unbounded `readDirectory()` plus per-entry stat loop. Requirements remain shallow default, current inclusion/exclusion policy, stable public relative paths, entry and UTF-8 JSON byte caps, execution deadline, truthful truncation. Native stat sizes may be bigint: range-check before conversion and never emit unserializable or silently rounded values.

Prepared markers/dependency fingerprints and exact source edits use this same authoritative file path. The new helper must not silently infer a file's existence from a failed read. Unknown interrupted atomic rename remains an inspection/re-read case, not blind overwrite replay.

## Milestone 3 — Minimal managed process lifecycle

Native exec is not a drop-in replacement for the old process registry. Implement only what VibeEasy needs for its dev server, semantic sidecar and bounded operation supervision; no generic process platform, terminal API or persistent shell-session clone.

Specify internal role, physical-generation identity, process-group ownership and exit observation. A PID alone is insufficient after restart/reuse. Runtime-local metadata is untrusted observation, not authorization or proof a checkpoint committed. If directories/scripts store role metadata, constrain names and paths and keep them outside mutable application source where practical.

Required behavior:

- Start one role per current generation using the existing Project lease plus a correct atomic runtime claim where needed. Do not check-then-spawn twice under concurrency.
- A DO memory reset around a surviving container rediscovers/verifies existing healthy processes rather than launching duplicates. Physical replacement invalidates prior role records/handles.
- Preserve actual dev-port and semantic-health/generation readiness. A PID, 'running' flag or readiness log string alone is insufficient.
- Background process output must not fill pipes or unbounded disk logs. Use bounded/rotated role logs or another measured bounded mechanism; read them within the existing output budget.
- Stop/restart/checkpoint quiescence terminates the entire owned group and verifies it settled. Do not clear ownership before shutdown can be proved.
- Logs/status/process observation does not start stopped compute. Missing records do not prove a previously submitted command never executed.
- Do not copy an example alarm that keeps an idle Vite process alive forever. Coordinate the single DO alarm and inactivity policy from 189; active work may extend lifetime, unattended preview must retain deliberate idle behavior.
- Old preview process IDs need not survive the development cutover. Do not retain compatibility records for dead generations.

Update the consumers in `processes.ts` and the process-facing parts of `git.ts`/`code-intelligence.ts`; 192 owns full workspace/D1/semantic integration. Preserve the Git zombie-descendant regression: a zero-exit parent with only unreaped zombies is different from a live descendant or a nonzero Git result.

## Proof and verification

Use existing focused unit/runtime tests and actual pinned-image Linux smoke. Required cases: stdout/stderr flood and multibyte bounds; legitimate nonzero exit; launch failure; deadline exhausted before launch; lost response after write; child surviving SIGTERM; retained pipe; late cancellation after completion; explicit env/cwd; atomic file interruption; ENOENT versus permission/transport failure; bounded listing; process restart/generation mismatch; duplicate role start; no wake on observation; checkpoint quiescence.

Run relevant existing Git/file/process/semantic smoke commands after finding their names in package scripts. Do not invent runner commands or weaken their assertions. Run scoped native-runtime tests and typecheck, then record remaining cross-child integration failures. Task 192 owns the final full gate and 193 the real cloud product proof. Mocked process objects do not prove kernel signal/reaping or Cloudflare RPC behavior.

## Acceptance criteria

- [ ] Old process/file SDK primitives are replaced by the narrow native implementation, without reproducing ISandbox.
- [ ] Every execution path passes intended cwd/env; secret isolation is preserved.
- [ ] Output and remote execution lifetime remain bounded; no whole-output collection shortcut.
- [ ] Timers, groups, pipes and uncertain outcomes have tested cleanup/fencing behavior.
- [ ] File error mapping, atomic replacement, path isolation and directory limits are preserved.
- [ ] Dev/semantic processes survive DO-only restart correctly, invalidate on physical replacement and do not defeat inactivity accidentally.
- [ ] Existing safety regressions remain meaningful, with actual Linux/native evidence where needed.
- [ ] Remaining unfinished integration is explicitly handed to 191/192; no false full-green or deployment claim.

## Stop / completion report

Report native signatures and sources; narrow runtime API; env/cwd inventory; output/deadline/termination evidence; file/containment evidence; managed-role model; image/runtime checks; removed old helpers; remaining consumers; deviations. Do not add egress/preview routing, database schema changes or full cloud cutover in this checkpoint.
