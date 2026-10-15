# Task 295 — Game Multiplayer Rooms Capability

**Task contract:** 2
**Kind:** implementation
**Status:** suspended
**Priority:** P1
**Depends on:** [293](293-game-starter-source.md), [294](294-game-template-catalog-acceptance.md)
**Open questions:** Explicit promotion, measured provider/cost/security research and a bounded task split are required before implementation.

## Goal

Record the intended first multiplayer capability for generated Game Projects without bloating the base Game starter or prematurely committing VibeEasy to browser P2P.

## Scope

Held task: preserve the recorded human/upstream gate. This format migration does not resume work, authorize publication or turn historical/unrun evidence into a pass.

### Scope gate before implementation

Before coding, decide whether this work must be split into:
```text
platform Durable Object capability/provisioning
Game source recipe/client protocol
room lifecycle/public API
real multiplayer acceptance
```

Do not hide multiple independently deployable outcomes inside one oversized task.

### Non-goals

```text
No Game v1 blocker
No WebRTC/P2P default
No voice/video
No matchmaking ranking
No anti-cheat framework
No MMO tick infrastructure
No generic realtime SDK
No D1 per-frame state
```

### Stop condition

When promoted, stop at one small production-grade multiplayer-room capability and one Game integration pattern. Split more advanced networking models separately.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Deferred post-v1 — do not execute unless explicitly promoted after Game v1 dogfood.
**Priority context:** P1
**Dependency context:** completed Game v1 Tasks 293–294 and fresh provider/cost/security research.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked initial direction

The first maintained multiplayer model should be authoritative room coordination:
```text
Player browser
   ↕ WebSocket
Cloudflare Worker ingress
   ↕
Durable Object identified by room
   ↕
other Player browsers
```

Use the WebSocket Hibernation API unless fresh research invalidates it.

Current Cloudflare documentation explicitly identifies multiplayer games as a Durable Objects/WebSocket coordination use case and recommends Hibernation for WebSocket server workloads.

Official current sources to re-check:
- https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- https://developers.cloudflare.com/durable-objects/examples/websocket-hibernation-server/
- https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/

### Why not P2P/WebRTC first

Do not use WebRTC peer-to-peer as the maintained v1 multiplayer path merely because it can reduce server traffic.

P2P introduces additional product/engineering problems:
```text
signaling
NAT traversal / TURN needs
host authority
host migration
peer disconnect recovery
state divergence
cheat/fairness authority
browser/network variability
```

A later explicitly researched P2P capability may be appropriate for specific games, but it is not the default Game starter contract.

### Intended room model

Keep v1 deliberately small:
```text
create/join room by opaque public room code
bounded player count
server-authoritative membership
bounded typed messages
heartbeat/disconnect truth
room-scoped authoritative state needed for one sample interaction
```

Do not create a general MMO/game-server framework.

### Hibernation constraint

Hibernation discards in-memory object state. Anything required after wake must be recoverable from:
```text
Durable Object storage
WebSocket serialized attachments
or reconstructable client/session truth
```

Do not rely on setInterval/setTimeout loops that prevent hibernation and then claim the room is hibernation-efficient.

High-frequency real-time games may require an active tick loop and therefore may intentionally not hibernate during a match. That tradeoff must be measured and documented rather than hidden.

### Database boundary

Multiplayer match coordination does not require Project D1 by default.

Use Durable Object state for room-local coordination where appropriate.

Enable Project database separately only for durable cross-match product data such as:
```text
leaderboards
account progression
match history
cloud saves
```

Do not use D1 as a low-latency per-frame synchronization bus.

### Security / trust

Clients are untrusted.

The server/room must validate:
```text
message shape and byte bounds
room membership
allowed state transitions
rate/frequency bounds
player identity within the room protocol
```

Do not trust client-reported score/position for competitive authority without game-specific validation.

Do not expose provider Durable Object IDs/names as public room identity.

### VibeEasy capability ownership

Generated application source must not receive Cloudflare account credentials.

If VibeEasy provisions/binds Durable Object capability for generated apps, design it through an explicit Project/runtime capability with durable ownership and safe local-development/Live composition.

Do not instruct agents to create provider infrastructure with Wrangler from inside the workspace.

Do not generalize optional database Task 279 into a universal capability framework just for this task unless repeated real capabilities prove that architecture necessary.

### Sample acceptance when promoted

Use two or more real browser clients against a disposable Game Project and prove:
```text
room creation/join
bidirectional messages
shared authoritative state
player disconnect/reconnect behavior
bounded malformed-message rejection
no cross-room leakage
local development behavior through optional native verification
Live behavior
provider/resource cleanup
```

If Hibernation is claimed, prove actual wake/reconstruction behavior rather than configuration presence.

## Behavior and acceptance

- [ ] AC1: Human promotion and the bounded capability/recipe/protocol/acceptance split are recorded before any implementation; Game v1 remains unblocked.
- [ ] AC2: Two or more real clients create/join an opaque room and observe server-authoritative membership and a shared sample interaction.
- [ ] AC3: Disconnect/reconnect, bounded malformed input, authorization and cross-room isolation behave as specified at the actual room owner.
- [ ] AC4: Any claimed hibernation is proven by real wake/reconstruction; a necessary active tick loop has measured, explicit cost and lifecycle behavior.
- [ ] AC5: Project-owned provisioning keeps provider credentials and DO identity private, with development/local and Live behavior and exact resource cleanup proven.
- [ ] AC6: No D1 per-frame synchronization, default P2P, unrelated capability framework or additional Game-v1 prerequisite is introduced.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

## Implementation plan

### Milestone 1 — Resolve promotion and bounded assignment

Keep the task suspended until explicit promotion. Complete the existing scope gate, current research and protocol/allocation decisions; split independently deployable outcomes before assigning code.

### Milestone 2 — Implement the admitted room and Game slice

Implement only the approved narrow owner, preserving the room, hibernation, trust and database boundaries below; validate its real failure paths.

### Milestone 3 — Prove real multi-client behavior and cleanup

Run the specified local/Live, reconnect, isolation and owned-resource cases. Record the evidence and stop at the approved slice.

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

Before execution, resolve exact current runner selectors and prerequisites from the starting owners and the required real cases below. Record nonzero discovery, actual candidate, command and result; unavailable required provider/host evidence blocks completion. No synthetic result certifies a real provider boundary.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`295-game-multiplayer-rooms`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

```text
Research:
Task split decision:
Room authority model:
Capability provisioning:
Protocol bounds:
Hibernation/tick policy:
Local development proof:
Live proof:
Multi-client acceptance:
Cleanup:
Deferred P2P considerations:
```
