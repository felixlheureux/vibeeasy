# Task 295 — Game Multiplayer Rooms Capability

**Status:** Deferred post-v1 — do not execute unless explicitly promoted after Game v1 dogfood.
**Priority:** P1
**Depends on:** completed Game v1 Tasks 293–294 and fresh provider/cost/security research.

## Purpose
Record the intended first multiplayer capability for generated Game Projects without bloating the base Game starter or prematurely committing VibeEasy to browser P2P.

## Locked initial direction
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

## Why not P2P/WebRTC first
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

## Scope gate before implementation
Before coding, decide whether this work must be split into:
```text
platform Durable Object capability/provisioning
Game source recipe/client protocol
room lifecycle/public API
real multiplayer acceptance
```

Do not hide multiple independently deployable outcomes inside one oversized task.

## Intended room model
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

## Hibernation constraint
Hibernation discards in-memory object state. Anything required after wake must be recoverable from:
```text
Durable Object storage
WebSocket serialized attachments
or reconstructable client/session truth
```

Do not rely on setInterval/setTimeout loops that prevent hibernation and then claim the room is hibernation-efficient.

High-frequency real-time games may require an active tick loop and therefore may intentionally not hibernate during a match. That tradeoff must be measured and documented rather than hidden.

## Database boundary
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

## Security / trust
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

## VibeEasy capability ownership
Generated application source must not receive Cloudflare account credentials.

If VibeEasy provisions/binds Durable Object capability for generated apps, design it through an explicit Project/runtime capability with durable ownership and safe Working/Live composition.

Do not instruct agents to create provider infrastructure with Wrangler from inside the workspace.

Do not generalize optional database Task 279 into a universal capability framework just for this task unless repeated real capabilities prove that architecture necessary.

## Sample acceptance when promoted
Use two or more real browser clients against a disposable Game Project and prove:
```text
room creation/join
bidirectional messages
shared authoritative state
player disconnect/reconnect behavior
bounded malformed-message rejection
no cross-room leakage
Working behavior
Live behavior
provider/resource cleanup
```

If Hibernation is claimed, prove actual wake/reconstruction behavior rather than configuration presence.

## Non-goals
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

## Stop condition
When promoted, stop at one small production-grade multiplayer-room capability and one Game integration pattern. Split more advanced networking models separately.

## Completion report
```text
Research:
Task split decision:
Room authority model:
Capability provisioning:
Protocol bounds:
Hibernation/tick policy:
Working proof:
Live proof:
Multi-client acceptance:
Cleanup:
Deferred P2P considerations:
```
