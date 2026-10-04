# Task 222 — Sandbox Runtime Plumbing Simplification

**Type:** Parent Plan / Blocking Runtime Simplification Gate — execute children, not this file.  
**Priority:** P0 — after Task 213, before Tasks 214–221 and final Task 193 acceptance.  
**Working branch:** `migrate-sandbox-1`.

## Goal

Shrink VibeEasy's custom Linux/container plumbing by delegating generic process and file mechanics to Cloudflare Sandbox 1.0 and standard Linux primitives, while preserving VibeEasy-owned Project fencing, operation certainty, path confinement and checkpoint semantics.

## Why now

The current Sandbox layer owns generic mechanics that are now better covered by supported platform/OS primitives:

```text
foreground command supervision
process-group termination
long-lived role start/inspect/stop
zombie/process identity handling
log tailing
/proc group enumeration
basic file wrappers
```

Current official patterns to re-check before implementation:

```text
Container.exec + GNU timeout --kill-after
setsid + PID/boot-id files + process-group signals
Cloudflare Files with AbortSignal/stat/lstat/rename/remove/readDirectory
Tini as PID 1/subreaper
```

Official references:
- https://developers.cloudflare.com/containers/guides/execute-commands/
- https://developers.cloudflare.com/sandbox/commands/run-a-server-in-the-background/
- https://developers.cloudflare.com/sandbox/reference/files/
- https://github.com/krallin/tini

## Locked ownership boundary

VibeEasy keeps:

```text
ProjectCoordinator lease/admission/fencing
source generation
durable vs compute effect classification
unknown-outcome / inspect-first semantics
OperationDeadline/headroom
public output bounds
Project source path security
managed role token/generation identity
checkpoint quiescence policy
preview WebSocket security
```

Cloudflare/Linux should own:

```text
native process launch
process-group timeout/termination mechanics
orphan zombie reaping
basic file operations
DirectoryBackup source backup/restore in Task 214
```

## Explicit dependency decisions

Do not add:

```text
execa
tree-kill
pidtree
p-retry
p-timeout
PM2
supervisord
s6
```

s6 may be evaluated later only if Task 224 proves standard primitives still leave an unjustifiably large supervisor.

Keep:

```text
Tini
GNU coreutils timeout
util-linux setsid/flock
Git CLI for local workspace UX
Cloudflare Files
OperationDeadline
descriptor-pinned source confinement
bounded directory producer
preview WebSocket bridge
```

## Execution plan

1. [223 — Simplify foreground workspace exec](223-foreground-exec-linux-timeout.md)
2. [224 — Simplify managed dev/semantic role supervision](224-managed-role-linux-supervision.md)
3. [225 — Simplify native file boundaries](225-cloudflare-files-boundary-cleanup.md)
4. Close 222, then continue Task 214.

Required order:

```text
213 → 223 → 224 → 225 → close 222
→ 215 → 216 → 217 → 218 → 219 → 220 → 221
→ close 214 → 193
```

## Acceptance

- [ ] foreground exec no longer uses the general Node supervisor;
- [ ] generic timeout/termination uses supported Linux mechanics;
- [ ] managed roles use a smaller setsid/flock/identity mechanism;
- [ ] Tini remains zombie/subreaper owner;
- [ ] file wrappers are reduced where Files already owns the mechanism;
- [ ] file-pin confinement and bounded directory listing remain;
- [ ] OperationDeadline and retry/uncertainty semantics remain unchanged;
- [ ] no speculative process/retry dependency added;
- [ ] native and development lifecycle evidence stays green.

## Non-goals

No persistence, MCP, browser, semantic-protocol or production architecture changes in this parent.
