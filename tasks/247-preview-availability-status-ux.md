# Task 247 — Preview Availability and Semantic Status UX

**Type:** Parent Plan / product UX workstream — execute children, not this file.
**Status:** Complete — 2026-10-05
**Priority:** P0 — preview affordance must reflect actual development availability and status semantics must be consistent.

## Goal

Make development preview behavior truthful and predictable in the dashboard, and establish one consistent semantic status system across the control-panel UI.

Locked product rule:

~~~text
workspace.status === ready
→ dashboard may offer Open Preview

workspace.status === cold | stopped | unknown/error
→ dashboard must not wake compute
→ preview action is unavailable

workspace.ensure
→ agent-facing development mutation
→ may start/prepare compute
→ continues returning preview_url in model-visible MCP output
~~~

Do not attempt to infer whether an agent is 'actively working'. `ready` is the launch-level availability signal.

## Current-state findings

Current dashboard behavior is incorrect for the desired product model:

~~~text
Project page
→ PreviewOpen
→ preparePreview()
→ POST /workspace/ensure
→ cold workspace can be started from dashboard
~~~

Current status presentation is also fragmented:

~~~text
development Ready/Asleep/Stopped/Unavailable
→ generic outline Badge

Project Active/Archived
→ outline/secondary Badge

no semantic status-tone component or status color tokens
~~~

`workspace.ensure` already exposes `preview_url` in its structured result and model-visible summary, so no new agent-to-user preview protocol is required.

## Research basis

Current design-system/accessibility research reviewed before authoring:

- Atlassian Lozenge uses a small semantic vocabulary: neutral, success, warning, danger, information.
- W3C WCAG 2.2 SC 1.4.1 requires status meaning not be conveyed by color alone.
- Repeated product statuses should map domain state → semantic tone while one shared component owns visual treatment.
- VibeEasy's own frontend guide says recurring primitive treatment belongs in a canonical component variant/component, while app-wide color choices belong in semantic theme tokens.

References:

~~~text
https://atlassian.design/components/lozenge
https://www.w3.org/WAI/WCAG22/Understanding/use-of-color
docs/control-panel-frontend.md
docs/code-architecture.md
~~~

## Locked architecture

~~~text
agent path
workspace.ensure
→ may wake/start compute
→ returns preview_url
→ agent surfaces link to user when appropriate

dashboard path
workspace.status
→ observes only

warm-only preview capability
→ server re-checks current workspace readiness
→ if ready: issue fresh preview URL
→ if not ready: fail without starting compute

status presentation
domain state
→ feature-owned mapping
→ semantic tone
→ shared StatusBadge
→ shared status theme tokens
~~~

## Semantic status vocabulary

Use one compact set:

~~~text
success
→ healthy / available / ready / active

warning
→ pending / attention / degraded

danger
→ failed / blocked / unavailable

information
→ informational / in progress

neutral
→ inactive / stopped / asleep / archived / default
~~~

Color never replaces the visible text label.

Initial mappings to prove:

~~~text
Workspace Ready      → success
Workspace Asleep     → neutral
Workspace Stopped    → neutral
Workspace unavailable/error → danger
Project Active       → success
Project Archived     → neutral
~~~

Do not invent pending/in-progress product states solely to exercise every tone.

## Execution plan

1. [248 — Warm-only dashboard preview capability](248-warm-only-dashboard-preview.md)
2. [249 — Shared semantic status system](249-semantic-status-system.md)

Required order:

~~~text
248
→ 249
→ close 247
~~~

## Queue relationship

Execute after lifecycle hardening parent 242 and before automatic checkpointing parent 233.

Reason:

~~~text
dashboard must not wake cold compute
before
idle-retirement/automatic-checkpoint UX is treated as final
~~~

Task 249 is presentation-only and must not introduce lifecycle semantics.

## Parent acceptance

- [x] dashboard cannot start a cold/stopped workspace through preview;
- [x] dashboard offers preview only from current ready state;
- [x] server enforces warm-only preview issuance even if browser state is stale;
- [x] agent `workspace.ensure` still starts/prepares development and exposes preview URL;
- [x] cold/stopped dashboard copy directs the user back to the connected assistant rather than offering a start action;
- [x] one semantic status vocabulary owns status colors;
- [x] status colors are implemented through canonical tokens/component ownership, not feature-local color classes;
- [x] visible labels continue conveying meaning without color;
- [x] existing Project/development status surfaces use the shared presentation consistently;
- [x] desktop/mobile/accessibility behavior is verified.


## Non-goals

~~~text
no agent-presence tracking
no background agent heartbeat
no dashboard workspace start button
no automatic dashboard polling unless separately justified
no preview persistence
no production deployment UI
no redesign of dashboard shell
~~~


## Child progress — 2026-10-05

Task 248 is complete: server-authorized warm-only preview, dashboard cutover and disabled/error/stale-ready behavior passed the full deterministic gate, real local Chromium desktop/mobile/reflow proof and AX regression. Agent workspace.ensure remains unchanged. Task 249 is now complete; the semantic status system and parent acceptance are closed. See Task 248 for exact evidence and limitations.


Task 249 is complete: one shared Vega StatusBadge and canonical five-tone light/dark tokens, typed Projects/Development mappings, visible labels and long-label wrapping. The final 1,137-test deterministic gate and all 26 repository tasks passed. Real local Chromium verified light/dark desktop/mobile/reflow, all five token contrast pairs, settled compiled badge colors and table/card layouts. Ready/stopped/error observations are controlled frontend presentation fixtures, not provider readiness proof; cold and archived reads use real services. No deployment or provider provisioning was performed. See Task 249 for first-failure history and exact evidence. Parent 247 is complete; automatic checkpointing resumes with executable Task 234.
