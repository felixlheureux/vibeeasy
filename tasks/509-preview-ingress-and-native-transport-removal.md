# Task 509 — Remove hosted preview ingress and native proxy transport

**Status:** Complete locally, 2026-10-14; hosted rollout/retirement remains513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 508. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Remove every externally reachable hosted-preview transport into Project compute.

## Why now / dependency

508 removes capability issuance and human APIs. The dedicated host handler, native HTTP/WebSocket forwarding and lifetime allocations must now disappear before the runtime is redesigned. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/architecture.md; docs/code-architecture.md; docs/configuration.md; docs/agent-interface.md; docs/external-dependency-research.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- apps/platform/src/{index,routing}.ts — preview host dispatch.
- apps/platform/src/sandbox/{preview-app,proxy,preview-embedding,preview-websocket,preview-lifetime}.ts — hosted transport and control cookies.
- apps/platform/src/sandbox/project-sandbox.ts — fetch/fetchPreviewObservation, socket handling and preview activity accounting.
- apps/platform/src/ide/preview-token.ts and packages/contracts/src/preview.ts — remaining verifier/host contracts after last ingress caller.
- apps/preview/src/index.ts — retire forwarding in concert with deletion of this deployment unit in 511.

**Known-good pattern:** Preserve private semantic/local role health access and existing owned process cancellation. ProjectSandbox remains the runtime boundary; do not expose a replacement generic port proxy.

## Engineering-quality gate and proof obligations

- Reachability → host dispatch and fixed-port native entry → no former preview request can read/wake/touch a Project after cutover.
- Shared native methods → enumerate semantic health, local verification and internal caller reachability before deleting any method named fetch.
- Runtime lifecycle → inspect actual websocket close/observer ownership; outstanding work is not settled by deleting a TypeScript type.
- Config → remove only preview connection/frame allocations and runtime timers whose consumers are gone; keep shared execution budgets and diagnostic redaction.
- Trust → customer code remains untrusted; removing a preview-specific header filter must not remove a shared control-plane/generated-app credential boundary.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete preview host dispatch, bootstrap token/cookie routes, HTTP/WebSocket transport, embedding response code, bridge/lifetime objects and preview-only activity bookkeeping. No localhost tunnel, public dev port, replacement URL or dormant proxy.
- Old hosts and HTTP upgrades must never fall through to another Project/API/production route. Keep canonical production dispatch routing unchanged.
- Do not remove semantic/internal health calls or agent-local browser access because they share low-level native transport. Trace each call and separate only genuinely shared retained functionality.
- Remove preview connection/frame quotas once no consumer remains; do not turn those limits into a new generic execution framework.
- No forced compute destruction or source overwrite for cleanup. A coherent worker rollout may close old preview sessions; explicit existing source preservation remains required for any runtime replacement.
- 511 deletes apps/preview and its deployment projection once Platform no longer forwards it. Intermediate commits are not separately deployed; no compatibility endpoint is introduced to make them deployable.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Hosted ingress and its native transport only, plus directly coupled exports/tests. File/exec/checkpoint coordination, private semantic transport, production Dispatch and source integrity are excluded.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Check pinned Cloudflare native Container fetch and WebSocket ownership/termination APIs and DO deployment behavior. Distinguish request cancellation, socket closure and process settlement; do not promise old in-flight requests are retroactively canceled. Start with https://developers.cloudflare.com/containers/api/durable-object-container/ and installed native types.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Delete hosted ingress and native preview callers

**Deliverable / implementation:** Trace platform host handling through preview app/proxy/native calls; remove the full path and its token verifier/host helpers once unused. Preserve private consumers explicitly. Adjust routers so stale hosts cannot select other paths.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run routing/private-boundary tests and real native internal/local callers; deleted-route absence must be observed before runtime work. Fix a red boundary before the next milestone.

### Milestone 2 — Remove socket/lifetime and policy residues

**Deliverable / implementation:** Remove native preview websocket admission, event handlers, lifetime/activity updates and dead quotas/config consumers. Migrate retained native assertions out of preview-only tests and delete obsolete fixtures.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Exercise native role/semantic/local-browser paths plus stale host/upgrade refusal; record remaining live-resource cleanup for 513. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Old signed URL/cookie or HMR reconnect arrives | No generated-app forwarding or workspace wake; no redirect to Live. |
| Deleted host resembles a valid production/API host | Strict host classification; never broaden fallback routing. |
| Shared native transport is used by semantic/local health | Retain the real private caller, without retaining hosted preview. |
| Old runtime/socket exists during rollout | Inventory and settle through supported ownership; no source-destructive blanket restart. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit src/routing.test.ts src/sandbox/project-sandbox.test.ts src/sandbox/native-exec.test.ts src/sandbox/native-http-response.test.ts src/sandbox/workspace.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts
~~~

The retired preview tests were assertion sources. Route-absence and shared trust/native assertions now live at the retained owners above; exclusive preview behavior tests are deleted. Native local/private proof uses the exact task-owned image and selected cases recorded below.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [x] No Platform preview host/bootstrap/proxy/upgrade path reaches Project compute.
- [x] Preview-only native socket/lifetime/activity/policy code is deleted without a replacement tunnel.
- [x] Private semantic/health and local app/browser execution still work through owned boundaries.
- [x] Stale hosts/tokens/cookies/upgrades cannot cross into another Project, API or Live route.
- [x] Focused native/routing checks and fresh deterministic validation pass, with accurate docs and 513 cleanup handoff.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Native caller handoff from 508

508 removes the human-start application/domain runtime port. Remove the now
preview-only native startActiveDevelopmentProcess receiver/allowlist/WorkspaceManager
method with its invocation-local active-generation restriction in native-admission/
native-exec and supervisor active-exec support after tracing all retained generation
barriers. Native Basic fixtures and 507's prior-role fixture are test-only consumers;
migrate local startup/source preservation/reuse assertions to ordinary explicit
ensure and remove the exclusive no-wake human-start cases. Preserve generic receiver
authority, unknown effects, source continuity and cancellation. This belongs to the
existing native transport/lifecycle scope, not a replacement startup API.

## Implementation record — 2026-10-14

508 is complete locally (fresh32/32); HEAD6d405136 and all existing 452/506–508 changes are preserved. One transport-retirement outcome spans host dispatch, native HTTP/lifecycle and remaining contract/policy ownership; most footprint is deletion of one feature. No partial deployment before513, replacement tunnel or compatibility handler.

Authoritative path inventory: index/classifyRequestHost → preview-app/proxy → ProjectSandbox.fetch/fetchPreviewObservation → private forwardPort. Delete public ingress/forwarding, signed bootstrap/cookies/headers, verifier and websocket bridge. Actual shared private callers of forwardPort are **fetchSemantic** (lease-admitted, fixed SEMANTIC_PORT) and **observePrepared** (native local application readiness/reconciliation at fixed DEV_SERVER_PORT). Preserve both and their response-consumption retirement fence. Rename shared response lifetime owner/counter to native response/request terms, without exposing a generic port or changing budgets. Retain physical activity/native effect/finite hold/source-continuity and retirement receipts; remove only preview socket counters/quotas. Never treat an unconfirmed effect, lease expiry or socket closure as source preservation.

Remove native active-only human-start receiver/allowlist/manager/exec restriction and its exclusive tests; preserve generic role generation validation, file/source pinning, cancellation, pending effects and source-preserving barriers. Migrate Basic local role reuse/unsaved-source and App auth prior-role proofs to explicit ordinary ensure. No interactive/source checkpoint redesign or forced runtime replacement.

Config/contract inventory: remove preview host parsing/building after ingress leaves; remaining old cloud/local viewer fixtures get test-owned host construction until512 removes them, not public contract exports. apps/preview stops forwarding now;511 deletes its deployable/config. Remove preview-only frame/connection allocations and now-unused token TTL; keep all execution/readiness/coordination budgets. Provider secrets/infrastructure destinations are511, never App auth root.

Research: Sandbox1.0.0; Wrangler4.147.0 generated native Container/Fetcher types; Miniflare5.20261001.0-alpha; existing pinned compatibility flags and scheduling policy. Official [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) documents getTcpPort HTTP transport and exec against running compute; generated types confirm getTcpPort returns Fetcher and exec cancellation/output shapes. No new provider API. Official [WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) documents disconnection on code deployment. [DO lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) documents eventual code propagation and differentiated in-flight HTTP/RPC/storage/socket handling; no shutdown hook or global atomic cutover guarantee. [June19 changelog](https://developers.cloudflare.com/changelog/post/2026-06-19-outbound-connections-keep-dos-alive/) confirms outbound connections affect lifetime. Consequence: remove new reachability locally;513 must inventory/settle old sessions through actual rollout evidence, without claiming arbitrary compute is canceled or destroying source to close sockets.

Validation plan: actual host/upgrade/API absence and private native request/stream/lease invariants first; narrow unit/contracts/policy; compile all consumers and preserve assertion ownership. Supervisor bytes change, so a cached old native image is insufficient: build only after focused checks, with existing Docker cached dependency layers and no concurrent heavy runner. Then native local App auth, Basic source/role, private semantic/local health and source/lease/command proof using the new exact image. No hosted resource mutation until513. Fresh full acceptance after cleanup.

First focused proof: 143/143 across actual host routing, ProjectSandbox lifecycle, ordinary native exec/cancellation, retained native response lifetime and workspace behavior. Contracts54/54 and config39/39 pass. The old dedicated-ingress test duplicated routing assertions; its negative host matrix is consolidated into the actual router's all-old-host rejection tests, not dropped. Native response-consumption/cancel/error and retirement fences remain under renamed native ownership. Private connection failures now propagate their original cause rather than the deleted proxy's generic503 catch.

Direct obsolete-source dependency required pulling forward two exclusive local viewer/embedding/HMR helper deletions and their calls from the mixed smoke owner; other mixed source/auth assertions remain for512. Remaining cloud preview fixtures use one test-only host formatter (no public host parser/builder) until512 deletes/migrates those owners. No compatibility production code. Native Working binding inspection also uses LOCAL_APP_ORIGIN after host contract removal, retaining key/file/log/resume assertions.

Contention/image ownership: use a unique task-owned Docker image tag rather than overwrite the shared :local tag. Existing prepareNativeImage already accepts an image base; pass that optional test-only capability through the two existing fixture constructors. A temporary named Vitest composition will select the owned image and unchanged lane selectors/settings; remove that exact file before completion. No environment knob, runtime flag, new production config or copied harness. The new image digest will be recorded; ordinary default fixture behavior remains unchanged.

Image-build preflight: focused143/143, contracts54/54, config39/39 and Platform/cloud types are green; only controlled test/image bytes remain to validate against real native execution. Build tag `vibeeasy-project-sandbox-native:task509-20261014t1619` from the unchanged pinned Dockerfile, with only supervisor deletion changing image context. Existing dependency layers should be reusable; no dependency/provider upgrade or old :local tag replacement. Native proof cannot use the old image because it still contains the removed active-exec mode. Build alone, then run the selected cases serially; remove only this owned image tag and temporary composition after fixture cleanup, preserving the digest/result here.

Owned image build passed using cached dependency layers. Exact Docker image ID: sha256:5a7479507096a12ea5b63f10d579db0bdbe3bb1270618957dfedc7e6db9d92e4. No :local tag mutation. Temporary apps/platform/vitest.task509-native.config.ts composes the unchanged existing fixture with that owned base and explicit existing test files; it will be removed after acceptance. Selected native questions now include actual private semantic role restart, local readiness, source/Git/SQLite preservation, lease-recovery fences, detached-output cancellation and exact discovery Playwright PNG, plus Basic role reuse/unsaved source and both App auth/session/secret-boundary proofs. These cover the shared native paths affected by deleting the invocation-local guard; selectors deliberately skip unrelated cases, with exact discovery/results to be recorded. Run one native runner alone with existing per-case clocks, retry0 and serial file ownership; no broad gate or browser build alongside it.

First native acceptance: exact owned image above, selected12 cases across8 files;11 passed,1 failed,40 deliberately unselected,385.69s. Fixture teardown verified25 owned creations/zero residue. The sole failure was Basic's stale `sandbox.fetch()` health/conversion assertion after successful ordinary startup: exported ProjectSandbox correctly has no fetch method. This confirms removal, not a startup failure. Hypothesis: migrating these two assertions to an ordinary bounded Node local-origin command preserves the behavior without hosted ingress. Falsifier: health/conversion fails via local origin despite successful startup. Smallest proof is that Basic case alone on the same unchanged image; no rebuild, timeout/policy change or repeat of already-green unrelated native cases. Expected one passed case, remaining cases unselected; fixture and run-tag cleanup verified before proceeding.

Unused contract cleanup: preview.unavailable/not_found had no product callers, only generic diagnostics tests. Remove both codes; migrate generic adapter/cause-policy/reporting assertions to existing Project/workspace/deployment codes, retaining all diagnostic assertions. Explicit schema negatives now reject both retired codes.

Expanded stale-caller audit found the same deleted fetch receiver in retained Website/Game and foundation/PG D1 readback fixtures. Migrate Website/Game health/page assertions to bounded local Node commands; D1 fixtures share a test-only local JSON command helper, checking200 and complete/nontruncated native receipt before parsing. No production proxy replacement. Real foundation D1 readback plus Website/Game native cases validate this command path and retained assertions; PG stale-caller source/lease mechanisms remain unchanged and receive type/full deterministic checks, with full hosted native durability acceptance still513/470. Next native scope after Basic settles is exactly these3 cases on the same image, serially, unchanged clocks/retry0 and exact owned teardown. This adds evidence for newly found callers, not an uninformed repeat.

Basic focused correction passed1/1 (51 unselected),80.52s,3 owned creations/zero residue, exact same image. Original unsaved bytes/marker/reuse/no-D1/offline-install and health/conversion assertions are retained.

Retained caller native proof passed3/3 (51 unselected),206.51s;7 owned creations/zero residue. Combined selected native results: first11 green cases plus corrected Basic1 and Website/Game/D1 additional3; no timeout or retry changes. Original failed boundary and correction are preserved above. No native runtime or provider resources remain. Remove exact temporary composition and task-owned base image now; preserve shared :local. Final clean-candidate sequence: focused unit/diagnostics/contracts and types, full static gate, then fresh complete repository check alone. Full gate answers final cross-package/DB/workerd/starter behavior that narrower native/unit evidence cannot establish; unchanged HEAD6d405136 + recorded uncommitted509 and predecessor diff, no hosted publication or cloud target. Expected32 repository tasks, explicit no cache; teardown via existing runners.

First full gate:30/31 tasks, zero cache,3m51.635s. All635 Platform unit,512 PostgreSQL,97 Platform runtime+13 App auth,360 Dashboard cases and types passed. Root362/363 passed; sole failure tests/project-ingress.test.ts still expected canonical dedicated-host forwarding and received the intended404. Last good boundary: retiring ingress refusal; first failed boundary: obsolete assertion, not product forwarding. Replace only that feature expectation with explicit no-forwarding/no-redirect/no-cookie refusal, preserving its6 host cases and adding upgrades/old credential shape. Falsifier: any old request reaches the mocked Platform binding or returns redirect/cookie/success. Run exact root file first; then fresh full gate is necessary because prior required run failed. No product/native bytes, clocks, coverage bypass or resource changes.511 removes this exclusive entrypoint test with the deployment unit.

Focused root ingress6/6 passed after migrating the stale feature assertion; docs and whitespace checks pass. Fresh full gate now runs alone on the corrected clean candidate; all native proof remains valid (only root assertions changed). User stop instruction now explicitly limits work to509: update next510 but do not begin it.

## Completion report — 2026-10-14

**Implemented:** Deleted Platform hosted-preview classification/dispatch/bootstrap/token verification/proxy/embedding/websocket and public native fetch receivers, active-only human-start native receiver/guard/supervisor mode, preview response quotas/token TTL and unused preview contracts/error codes. The retiring apps/preview entrypoint refuses requests until511 deletes its deployment unit; no forwarding or replacement tunnel. Shared native response lifetime/counter now has native ownership. Local App/Basic/Website/Game and D1 readback fixtures execute ordinary bounded local commands.

**Engineering evidence:** Authoritative path was index/classifyRequestHost → hosted preview app/proxy → native receiver. It is removed, with actual router tests proving old/foreign/malformed/Live-lookalike paths, tokens/cookies and upgrades reach no auth/Project/provider access. Private forwardPort has only lease-admitted fixed5174 semantic and fixed5173 local readiness callers; it does not wake compute or accept caller port selection/upgrades. Original private connection errors propagate. Response-consumption/cancel/error fences remain; generic receiver authority, role generation, source/Git/SQLite, unknown effects, native cancellation, source-preserving lease recovery and idle-retirement receipts are retained. No storage/schema/provider write or source restore policy changes. Removed config has no surviving consumer; shared execution/readiness budgets and production routing are unchanged. Existing test image selection capability is passed through optional fixture arguments, without a production knob or shared image-tag replacement.

**Research:** Exact pins and official Container/DO/WebSocket/lifecycle sources and their consequences are recorded above. Native getTcpPort is private fixed-port HTTP; code propagation/in-flight behavior supplies no globally atomic cutover or arbitrary-command cancellation guarantee. No SDK/dependency/compatibility upgrade.

**Tests:** HEAD6d405136 plus preserved predecessor and509 working diff. Clean focused command in the ladder plus src/errors.test.ts and src/sentry.test.ts:176/176; contracts54/54; config39/39; Platform types and static/docs/whitespace checks pass. Exact root selector `corepack pnpm exec vitest run --config vitest.root.config.ts tests/project-ingress.test.ts`:6/6. Owned-image native selections recorded above:15 distinct retained cases passed across the initial11 successful cases, corrected Basic1 and additional Website/Game/D1 3. All three native invocations settled with zero owned residue (25,3,7 creations). Native image ID sha256:5a7479507096a12ea5b63f10d579db0bdbe3bb1270618957dfedc7e6db9d92e4 was built from changed supervisor bytes; shared :local was untouched. The temporary composition was removed after proof. Fresh final `corepack pnpm check`:**32/32 tasks, zero cache,4m4.883s**, including635 Platform unit,512 PostgreSQL integration,97 Platform runtime+13 App-auth,360 Dashboard and363 root cases, all package builds/types, production-template Live D1 and final static checks. Platform670→635 and contracts64→54 reflect explicit preview-only retirement/routing consolidation, not weakening retained assertions. CI is workflow_dispatch-only; no remote CI or hosted pass is inferred.

**Failure/recovery evidence:** Initial native Basic failure was the obsolete fetch receiver assertion after successful local startup; migrated exact health/conversion checks passed. First full gate30/31 failed only the root canonical-forwarding assertion; the six refusal cases and fresh full gate now pass. No product timeout/retry increase, speculative runtime correction or unknown-side-effect replay. Native source/SQLite/lease recovery/cancellation and private stream completion fences passed on the new image. Original connection cause preservation is positively asserted.

**Provider/cloud/AX evidence:** Real local Docker/native/workerd/D1/Chromium proof only, with actual discovery Playwright example and both local App auth paths retained. No hosted publication, provider deletion, Project reset or production change.513 must inventory exact preexisting requests/sockets/DO/Worker resources, settle through supported ownership and verify retained source/Live; code deletion is not proof that all old remote effects stopped.434 named-host image evidence remains separate.

**Docs impact:** Updated architecture, code architecture, configuration, agent interface and testing owners to local application verification and retained private transport. No public preview path is described as implemented. The scoped511/512 handoffs identify the retiring entrypoint/root test and mixed fixture remnants.

**Deviations from task:** Pulled forward exclusive local iframe/embedding/HMR helper deletions because their production imports disappeared here. Mixed local/cloud assertions remain assigned512, with one test-only host formatter until that migration; no supported compatibility parser. Two actual private consumers were retained after tracing, rather than deleting their shared low-level transport. No template artifact/config-infrastructure work from510/511 was implemented.

**Follow-ups intentionally not done:**510 template bytes/publication identity;511 config/deployment/infrastructure destinations and exclusive retiring-entrypoint tests;512 remaining mixed fixtures/guidance;513 coherent hosted rollout, exact owned resource/session retirement and retained-product acceptance. No subsequent task started, per the user's stop instruction.

**Debug residues:** Removed exact task-owned temporary Vitest composition, Docker base/run tags and containers, build/test logs and scratch evidence after preserving bounded outcomes here. Existing test runners verified zero owned native residue; shared Docker :local and unrelated processes/files were untouched. Intentionally retained: permanent native response/command regression coverage and optional owned-image fixture parameter; test-only legacy host formatter (512 owner), retiring404 entrypoint and its exclusive tests (511 owner). Unresolved owned debug resources: none. Hosted old-session/resource inventory remains513 acceptance, not an owned debug leak from this work.
