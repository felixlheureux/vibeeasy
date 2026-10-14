# Task 435 — Human-Controlled Preview on an Already-Active Workspace

**Superseded product scope — 2026-10-14:** [505](505-hosted-preview-removal-plan.md) now requires complete hosted-preview removal. The body below records the former design and completed 436–440 evidence, not active implementation or acceptance instructions. Do not execute its preservation requirements. 512 removes obsolete feature-only instructions after preserving any necessary mixed evidence; 434 retains native-only acceptance.

**Status:** In progress — 2026-10-13; 436–440 implemented, development rollout recorded in 434, integrated hosted acceptance incomplete. **Priority:** P1 human preview lifecycle. **Parent plan, not executable.** Extends [428](428-container-browser-verification-plan.md).
**Children:** [436 observation](436-active-workspace-preview-eligibility.md) → [437 separate startup](437-explicit-development-process-start.md) → [438 active-only runtime](438-active-only-preview-runtime.md) → [439 human API](439-human-preview-start-operation.md) → [440 dashboard](440-dashboard-preview-start-flow.md) → integrated [434 acceptance](434-container-browser-hosted-acceptance.md).
**Baseline:** main 266901712ee65fa401b66418d2d65a3ae89980a6. Re-read main before assignment; preserve completed and in-flight work. 429–433 and 436–440 are complete locally. Current queue: 444–448 → 324–337 → resume 434 → 339–345 → 418–421; 434 still owns parent completion and its pending hosted evidence.

## Human decision

An agent can activate a Project workspace without starting its dashboard preview. In Projects → selected Project → Working, the dashboard observes that existing workspace. When preview startup is eligible, show **Available** and **Start preview**. Only the human's click starts/reuses the application server and opens the embedded preview.

**The dashboard can never create, wake, hydrate or recover a workspace.** The workspace must already be active for that Project. This rule applies in the backend and native runtime, not only to a disabled button. A stale button, race, lost response, iframe request, HMR reconnect or retry must never turn into workspace startup.

Available means **available to start**, not an already-running server or an already-reachable preview. Keep actual process state and HTTP reachability as separate evidence. Missing/unknown/recovery-fenced evidence must not become Available.

## Current evidence and consequence

At the baseline, sandbox/workspace.ts inspect() returns cold when no managed dev role exists, although compute/source may be active. ensure() combines preparation with dev-server startup. ide/admitted-operations.ts ensureForBrowser() also issues a capability and checks the external route. previewUrl() only navigates an already-ready workspace. The dashboard's preview-open.tsx automatically requests that capability in a readiness effect.

ProjectSandbox already has non-waking compute/generation observation, but observePrepared() requires a live dev role and HTTP response. startRole(), runCommand() and file helpers call ensureCompute(), which can boot compute. Checking running once and calling these unchanged is insufficient: compute may stop during a later await.

Therefore this is a lifecycle/API/runtime/frontend change, split into independently reviewable tasks. Adding a button alone does not meet the request.

## Locked design

| Situation | Required behavior |
| --- | --- |
| Project workspace inactive, starting, unavailable or not safely prepared | Preview unavailable/checking with truthful reason; no enabled start, compute startup or source hydration. |
| Existing active usable workspace, dev server absent | Available + Start preview. Do not require preview HTTP success before enabling startup. |
| Agent explicitly runs the local app for Playwright | Reuse the managed dev process; no dashboard iframe or navigation capability is created for the agent. The human still clicks to view. |
| Human clicks | Reauthorize, acquire existing Project coordination, revalidate the active physical generation and source admission, start/reuse one managed process, verify app/preview readiness, then return a private navigation capability. |
| Workspace sleeps/stops/replaces after observation or during startup | Reject/fail safely without waking/recreating it. Report known inactive versus uncertain outcome honestly. |
| Successful start | Load the existing dashboard window, preserve HMR/auth/privacy and the same healthy frame through ordinary refresh/theme/help changes. |
| Refresh/readiness transition without a click | Observation only. No app startup, preview capability request or iframe mount. |
| Route/account/Project change | Abort/ignore late UI results and clear viewing intent. Cancellation does not promise the admitted server process stopped. |

Keep one existing managed dev process per Project. Do not create a second “preview server”, preview session database, job framework, external browser service, or new stop/restart UI. Closing a view does not kill a process an agent may be using; retain existing idle/checkpoint lifecycle ownership.

437 makes ordinary workspace.ensure prepare the workspace without implicitly launching the application. An explicit start_development_process option supports intentional agent-local verification through that existing operation; it grants no dashboard preview access. Normal source operations retain transparent safe cold preparation and never acquire a mandatory ensure preflight.438/439 use a separate internal active-only authority and cannot invoke the wake-capable agent ensure path.

Availability observation does not guarantee future success.439 owns authorization, lease and generation revalidation even if the UI just observed Available. No source reset, continuity-fence override, checkpoint promotion or restore-over-existing is permitted. If preparation/repair is needed, return that fact for the agent's normal workflow.

## External evidence

Checked 2026-10-12: [Cloudflare's direct Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) documents that native exec operates on already-running compute and does not start stopped compute; running alone does not establish application readiness. The repository uses this direct API, while the [convenience Container class](https://developers.cloudflare.com/containers/api/container-class/) has auto-starting fetch helpers. Preserve the direct non-waking boundary; do not introduce those helpers.

This supports the approach, not proof of the exact implementation.438 must inspect pinned native types/config and prove the guard in the existing native harness.434 owns matching development acceptance, not a speculative feasibility campaign.

## Task boundaries and acceptance

436 separates active workspace/start eligibility/process/HTTP observations.437 separates preparation from deliberate managed application startup and migrates agent contracts/guidance.438 supplies generation-bound native execution that cannot wake or hydrate.439 exposes it as an independently human-authorized application-service operation.440 owns the click-driven dashboard journey.434 proves the integrated native agent and human paths with actual source/D1/HMR/auth and no-wake evidence.

Use [TEMPLATE](TEMPLATE.md) and [task authoring](../docs/task-authoring.md). Each executable child has one dominant outcome, at most three milestones and eight criteria. No production rollout or protected customer-Project reproduction. New defects route to the smallest owning follow-up; do not reopen completed413–416/422–423/427.

Close only after 434 proves: active-without-server is Available; no automatic start; click starts/reuses the app; inactive/stale/racing requests never boot compute or hydrate source; native agent verification still works; retained human preview/HMR/privacy remain correct. Update active architecture/guidance with implementation, not as if this plan already shipped.

