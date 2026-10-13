# Task 419 — Require Guidance Context Before Delegated Development Effects

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [417](417-required-agent-guidance-plan.md). **After:** [418](418-versioned-agent-guidance-context.md). **Next:** [420](420-required-guidance-and-product-clarification.md).

## Task-size gate

One invariant: every supported delegated-agent development path validates Task418 guidance context before effects, without gating trusted human/manual maintenance or blocking safe inspection/cancellation. Shared admission policy plus MCP/REST adapters are one coupled enforcement boundary, maximum three milestones. No new Project/runtime orchestration. If consumer migration becomes multiple independent architectural changes, split before implementation; do not deploy MCP-only enforcement while claiming REST parity.

## Engineering-quality gate

**A — current path:** `mcp/registry.ts` wraps every registered tool and knows name/consequence/schema; `mcp/runner.ts` currently checks scope then calls the action. `mcp/server.ts` supplies authenticated actor/scopes per request. HTTP equivalents enter `http/api.ts`, `http/context.ts`, `http/session-verifier.ts` and current domain `ide/projects/deployments/http.ts` adapters after the428–434 browser retirement. `Principal` loses credential-kind information; preserve verified delegation facts at admission instead of inferring agent/human from userId. Use ONE Task418 verifier and ONE action classification, followed by unchanged domain services.

**B — reuse:** Current canonical Zod/manifest/errors, `registerVibeEasyTool`, `createMcpToolRunner`, typed safe retry/next_action and trusted cookie-only control-panel boundaries. No per-tool divergent `if (!readSkill)` rules or parallel schema registry. Additional work-context fields are explicit shared caller contract, not injected private parameters invisible to MCP discovery. Do not mutate strict tool schemas at runtime without matching exported contracts and tests.

**C — no-effects admission:** Authenticate/check applicable scope, classify actual operation and validate work context BEFORE acquiring operational leases, changing development history, creating Project/DB capability, hydrating source, starting processes/native verification, writing source, checkpointing or requesting release. A rejected request performs no requested work. Context version/expiry is sampled at admission; already-admitted operations retain normal settlement even if guidance changes. Parallel valid calls still obey existing Project fencing. Reloading a guide after an unknown prior write does not authorize replay; preserve inspect-first and Task413–416 semantics.

**D — trusted exemptions:** Audit and explicitly list genuinely non-waking Project catalog/list/search/inspect, workspace status, release observation and safe existing cancellation/close/cleanup paths. They remain authenticated and accessible without a work context. Do not exempt all READ annotations: `workspace.read/list`, code helpers, runtime startup and native verification through `workspace.exec` can prepare source/runtime. Audit430's actual non-waking image-read disposition separately; a READ name alone never proves an exemption. Guard those actual development entry points. Human dashboard and internal maintenance exemptions must come from verified execution/auth composition; never accept `is_human`, `skip_guidance`, a spoofed Origin/User-Agent, route name or caller client label. Agent bearer credentials must not gain an exemption by using a human route. Client code holding legitimate human credentials is not detectable “AI” by this gate; retain those credentials' existing trust boundary and document the limit.

**E — external and transport:** MCP permits an explicit application handle in ordinary arguments; server-wide instructions and tool hints are not enforcement. Inspect current delegated REST capabilities instead of assuming all `Authorization` values are OAuth grants: current `BetterAuthSessionVerifier` forwards headers to Auth, while MCP has a separate resource server. For a REST path reachable by an authorized delegated credential, enforce the same semantic requirement using an explicit documented request field/envelope; no raw guide/ref in URLs. If that credential is intentionally unsupported on a route, retain/test rejection rather than adding a new transport. Do not reintroduce general REST Project creation or weaken session/OAuth checks to accommodate this feature.

**F — bounds/config:** Use Task418 context/guide bounds and accepted versions; no second TTL, ad hoc header per host or mutable Worker session flag. Validity never adds authorization. Missing/invalid/stale context should produce canonical expected `agent.guidance_required`-equivalent with safe next action `load_agent_guidance`, not a Sentry defect, raw signature failure or automatic execution. Make absent context reach the actionable error rather than an opaque SDK missing-field message; represent conditional requirement accurately in canonical schemas/descriptions. New guarded tools must declare a policy disposition so omissions fail inventory tests.

**G — owners → proof:** actual registry/HTTP adapters → complete guarded/exempt matrix; Task418 verifier → principal/version gate; real Project/IDE services → zero effects for rejected requests and unchanged valid semantics; canonical REST/MCP errors → same meaning in structured/content-only modern+legacy; trusted human session → original dashboard manual create and recovery work. No UI/Form overhaul or data-loss implementation changes.

## Goal / why now

An agent cannot bypass required guide loading by skipping prompts, calling a development tool first or switching to an equivalent delegated REST route. This enforces retrieval association, not model comprehension.

## Required context / starting map

Read parent417/Task418, `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md` and template. Inspect `mcp/{registry,runner,server,resource-server}.ts`, actual trusted auth context, `http/{api,context,session-verifier}.ts`, domain MCP/HTTP modules, `packages/contracts` input/manifest/error consumers, and existing real PostgreSQL/SDK/Worker auth tests. Do not restore pre-416 destructive recovery paths while migrating adapters.

## Locked scope / implementation decisions

Proposed public field `work_context` belongs on guarded agent inputs, not on Project records or a persistent “current Project.” It is usable before creation, but never replaces subsequent explicit `project_id`. Determine exact REST framing from supported routes; carry the same validated internal admission meaning to services, keeping human Form payloads backward compatible. One centralized guard must run before handlers/effects; no post-write guidance injection. Let existing source/lease/release safety continue independently.

No mandatory questions-as-a-service, transcript storage, user-confirmed Boolean, billing override or automatic guide-fetch-and-retry. Preserve authorized emergency inspection and cancellation even when a context expires. Do not publish a partial cutover with stale tool schemas or build assets; Task421 verifies final matching deployment.

## Implementation playbook

### Milestone 1 — contract and executable policy inventory

Enumerate every current MCP action and reachable REST equivalent with actual effect, trusted auth kind and guarded/exempt reason. Create a canonical bounded context field and expected error/next action. Add an inventory test requiring an explicit decision for future tools. Write negative tests first for direct create/write/exec/checkpoint, cold source read and native browser execution through exec with absent or forged context; prove handler not invoked and no durable/provider effect.

### Milestone 2 — shared guard and complete consumer migration

Wire Task418 verifier at existing common admission; propagate trusted auth/delegation without widening neutral Principal or public DTOs unnecessarily. Apply same guard to supported delegated REST paths; retain unsupported-route denials and legitimate human-session/internal exemptions. Use server-issued valid context to prove allowed operations still obey source/lease/entitlement/quota safeguards. Reject another caller/context/version and arbitrary “read” flags. Never lose a saved checkpoint result because a later unrelated policy version changed.

### Milestone 3 — boundary/race and compatibility proof

Run actual modern/legacy SDK/content-only calls, scope/auth failures, bearer-to-human-route bypass attempts, cold source no-effects, parallel contexts, version update between load/admission, and invalid context with existing unknown operation. Verify status/inspect/cancel remain usable. Existing manual dashboard create/BFF and internal retirement tests must remain green without agent context. Require fresh Worker verifier instances to expose any in-memory loophole.

## Failure/recovery and verification ladder

Absent/oversized/forged/expired/stale receipt → expected no-effect guidance error; wrong subject/environment/delegation → deny, no secret details. Auth failure remains auth failure. Guide reload after an admission rejection is safe, but unknown prior application result still requires inspection. Build mismatch cannot silently disable gate. Do not alter already-admitted work or unsafe-cleanup policies.

Focused shared-schema/guard/SDK tests → real PostgreSQL no-insert/capability and Worker/native no-hydration tests where relevant → affected package typecheck/build → `corepack pnpm check:architecture` / `corepack pnpm docs:check` → fresh `corepack pnpm check`. Use existing fixtures and exact nonempty selectors; Task421 owns real hosted proof. No full cloud run per schema edit or new test bypass in production routes.

## Documentation impact

Update `docs/agent-interface.md`, `docs/architecture.md`/`code-architecture.md` where admission ownership changes, and precise `AGENTS.md` rule in the same implementation. Explain explicit work reference versus derived user/Project context, guarded/exempt actions, request-local scope, known limits and canonical error. Task420 owns richer requirements-first copy. Preserve completed tasks and current autonomous checkpoint permission.

## Acceptance criteria

- [ ] Every declared delegated development entry point validates authentic current context before operational effects; exemptions are deliberate and verified.
- [ ] Actual delegated REST paths cannot bypass MCP enforcement; human session/internal trusted paths and denied retired endpoints remain correct.
- [ ] Direct attempts without guidance cause no Project/source/runtime/checkpoint/release effects and return actionable canonical guidance errors.
- [ ] Scope, ownership, entitlement, quota, source-integrity fencing and already-admitted settlement remain independent and unchanged.
- [ ] Valid contexts work across requests/concurrent callers; invalid/wrong-caller/stale contexts fail without receipt leakage or false rollback.
- [ ] Authenticated inspection and safety cancellation work without a valid context, with real scope/side-effect tests and fresh final gates.

## Stop condition / completion report

Stop at complete retrieval admission enforcement, not a new workflow engine or claim that questions were asked. Report guarded/exempt matrix, actual auth classification, modern/legacy/REST/body behavior, precise no-effects evidence, selected/fresh tests, known limits and cleanup. No isolated policy rollout until final guide/consumer coherence is accepted.

## Task432 inventory alignment

The current29-tool MCP catalog has no browser.open/inspect/interact/screenshot/close.
Native verification uses existing workspace.exec (DEVELOPMENT_WRITE/open-world/
inspect-first) and non-waking workspace.read_image; ensure currently starts the
managed runtime when needed. Task437 owns explicit startup separation before this
queue. Audit guarded/exempt dispositions against that actual final inventory;
there is no remote close/session exemption or browser fallback. Canonical example
and image invocation live in current exec discovery and the Skill guidance.
