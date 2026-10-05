# Task 233 — Automatic Development Checkpointing and Idle Sandbox Retirement

**Type:** Parent Plan / P0 durability workstream — complete, 2026-10-05.

**Priority:** P0 — user work must not depend on an agent remembering to checkpoint.

## Goal

Make durable development checkpoints an automatic platform responsibility: VibeEasy must bound uncheckpointed development state during active work and checkpoint before its own normal idle Sandbox retirement.

The existing DirectoryBackup source + R2 D1 snapshot + PostgreSQL current-pointer protocol remains authoritative. Container snapshots remain a deferred performance-cache discussion, not durability.

## Why now

The former manual-only checkpoint model left durability dependent on the caller remembering `workspace.checkpoint`. Tasks 234–236 replace it with one reusable checkpoint protocol, durable automatic maintenance and checkpoint-first normal idle retirement.

Current behavior:

~~~text
mutable Project activity
→ durable maintenance epoch
→ 30-second quiet / 60-second maximum-age checkpoint trigger
→ verified DirectoryBackup source + R2 D1 pair
→ atomic PostgreSQL current pointer

90-second explicit-activity idle decision
→ checkpoint if dirty
→ final activity and physical work-fence checks
→ platform-owned retirement

unexpected physical loss
→ recover latest completed checkpoint
→ work after that checkpoint may be lost
~~~

Explicit `workspace.checkpoint` remains available when the caller needs an exact durable boundary. Ten-minute provider inactivity is fallback only; automatic policy does not promise zero loss under sudden physical failure.

## Current external guarantees — re-check before each child

Cloudflare current guidance reviewed 2026-10-05:

- Durable Object alarms wake an object without an incoming request.
- Each Durable Object has one scheduled alarm at a time.
- Alarm delivery is at-least-once and failed alarms are retried with bounded exponential backoff; handlers must be idempotent.
- Cloudflare recommends alarms to save/checkpoint active sandboxes and to save before intentional idle stop.
- The runtime does not wake a Durable Object merely because its Container stopped.
- Code/processes running inside the Container do not by themselves count as activity for the provider inactivity timeout.
- Inactivity timeout is a fallback, not a pre-stop callback.
- A DO restart can reset Container inactivity-timeout state; the running-container owner must reapply it.

Official sources:

~~~text
https://developers.cloudflare.com/sandbox/files/save-a-sandbox-automatically/
https://developers.cloudflare.com/sandbox/manage/run-code-when-a-sandbox-stops/
https://developers.cloudflare.com/sandbox/concepts/lifetime/
https://developers.cloudflare.com/durable-objects/api/alarms/
https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/
~~~

## Locked architecture

~~~text
authoritative durability
→ existing Development checkpoint protocol
   DirectoryBackup source + .git
   R2 D1 snapshot
   PostgreSQL current pointer

manual workspace.checkpoint
→ same internal checkpoint service

automatic checkpoint
→ same internal checkpoint service

durable scheduling
→ Project-scoped maintenance state + Durable Object alarm

normal idle shutdown
→ successful/verified durability decision
→ re-check no newer activity
→ explicit VibeEasy-owned compute retirement

Cloudflare inactivity timeout
→ longer safety net only
→ never the normal checkpoint trigger
~~~

No second checkpoint protocol.

## Scheduling model

Track a monotonic Project maintenance activity epoch separate from Git/source generation because development DB state can change without a source edit.

Conceptually:

~~~text
activity_epoch
checkpointed_epoch
first_uncheckpointed_at
last_activity_at
pending_checkpoint_intent
~~~

Potentially mutating activity is marked conservatively before the side effect can become outcome-unknown.

Important mutation/activity sources include:

~~~text
workspace.edit / workspace.write
workspace.exec
generated-application preview requests, because even GET may have side effects
running development runtime after checkpoint if application background work can mutate D1
other current paths proven able to mutate source or development DB
~~~

A successful checkpoint covers only the activity epoch captured when its intent was created. Activity that arrives while a checkpoint is running remains dirty and must schedule another checkpoint.

## Trigger model

Two automatic durability triggers:

~~~text
idle debounce
→ checkpoint after mutable activity becomes quiet

maximum uncheckpointed age
→ checkpoint even when mutable activity continues
~~~

The exact durations are operational runtime policy, not test fixes. They belong in RuntimeConfig with validated relationships. Do not make them arbitrary environment variables unless a real deploy-time need is established.

## Failure model

~~~text
alarm fires twice
→ same durable intent/reconciliation, no blind duplicate side effect

checkpoint response lost
→ inspect/reconcile existing checkpoint intent before retry

activity arrives during checkpoint
→ completed checkpoint remains valid for its captured epoch
→ newer epoch stays dirty
→ do not destroy compute

checkpoint fails/unknown
→ keep compute when possible
→ retain durable maintenance intent/state
→ reschedule bounded retry
→ never report clean/retired

provider inactivity fallback stops compute unexpectedly
→ recover from most recent completed automatic/manual checkpoint
→ loss bounded by automatic checkpoint policy, not agent behavior
~~~

## Prerequisite lifecycle gate

Before executing this parent, complete [242 — Project Operation Lifecycle Hardening](242-project-operation-lifecycle-hardening.md) with children 243–246, then [247 — Preview Availability and Semantic Status UX](247-preview-availability-status-ux.md) with children 248–249. Automatic checkpointing must build on the hardened lease/DB/admission/lifetime model, and the dashboard must already obey the rule that cold/stopped preview cannot wake compute.

Required prerequisite:

~~~text
242 → 243 → 244 → 245 → 246 → close 242
→ 248 → 249 → close 247
~~~

## Execution plan

1. [234 — Reusable caller-identified development checkpoint service](234-reusable-development-checkpoint-service.md)
2. [235 — Durable automatic checkpoint scheduler](235-durable-automatic-checkpoint-scheduler.md)
3. [236 — Checkpoint-before-idle Sandbox retirement](236-checkpoint-before-idle-sandbox-retirement.md)

Required order:

~~~text
234
→ 235
→ 236
→ close 233
~~~

## Parent acceptance

- [x] manual and automatic checkpointing use one application-service protocol;
- [x] automatic checkpoint attempts have durable caller-owned identities and are safe under at-least-once alarms/lost RPC;
- [x] mutable activity is conservatively tracked without trusting agents;
- [x] idle and maximum-uncheckpointed-age triggers create verified source+D1 checkpoints;
- [x] activity during a checkpoint cannot be falsely marked durable;
- [x] normal idle retirement occurs only after a safe durability decision and a final activity recheck;
- [x] provider inactivity remains a fallback and cannot silently replace the normal retirement path;
- [x] unexpected physical loss recovers from the most recent automatic/manual checkpoint;
- [x] no Container snapshot becomes source of truth.

## Non-goals

~~~text
no Container snapshot durability
no filesystem sync daemon
no GitHub persistence
no agent-side periodic checkpoint prompt
no global Cron scan of all Projects
no generic job scheduler framework
no production deployment until child acceptance explicitly authorizes it
~~~


## Completion — 2026-10-05

Tasks 234–236 are complete. Manual and automatic checkpoint callers share the same verified source/D1 protocol; durable maintenance epochs and intent replay preserve activity and unknown outcomes. Normal idle retirement holds the existing Project lease through verified capture, final activity/physical checks and private physical destruction. Provider inactivity is a ten-minute fallback; unexpected loss restores the latest completed pair.

Final Task-236 acceptance: 1,192 deterministic tests across 26 uncached repository tasks and 53/53 native tests passed. Both actual physical retirement with lost destroy response and unexpected-stop source/D1 recovery passed. Owned fixture cleanup verified zero residue. Earlier native failures, the corrected keepalive-admission regression and fixture split without timeout increases remain in [Task 236's evidence](236-checkpoint-before-idle-sandbox-retirement.md#implementation-evidence--2026-10-05). Architecture/configuration/testing/local-development docs are current. No deployment/reset, Container snapshots or zero-loss claim.
