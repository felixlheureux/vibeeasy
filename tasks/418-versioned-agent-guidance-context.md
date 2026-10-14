# Task 418 — Deliver Current Agent Guidance and a Verifiable Work Context

**Status:** Queued — 2026-10-12. **Priority:** P0 after cloud-performance acceptance [345](345-cloud-e2e-performance-and-coverage-acceptance.md) in the current queue; [434](434-container-browser-hosted-acceptance.md) remains the preceding product acceptance, following the [428 container-browser replacement](428-container-browser-verification-plan.md) and completed source-integrity acceptance416. **Parent:** [417](417-required-agent-guidance-plan.md). **Next:** [419](419-required-guidance-agent-admission.md).

## Task-size gate

One outcome: an authorized ordinary MCP client obtains the complete current VibeEasy operating guide and a bounded authentic context that later admissions can verify. One guide/context owner and thin MCP registration, two milestones. This does not implement all guarded consumers or claim mandatory enforcement yet. No Skill marketplace, arbitrary file server, session engine or broad auth redesign.

## Engineering-quality gate

**A — authoritative path:** `skills/build-with-vibeeasy/SKILL.md` → one deployed, build-validated guide asset/version → proposed `agent.load_guidance` registered through `mcp/registry.ts`, handled through current `mcp/server.ts` / authenticated resource server → full `content` text plus canonical structured version/context result. Current `mcp/runner.ts` and `model-text.ts` own result handling. A small feature module may own issuance/verification; do not duplicate content in a second manually maintained TS string.

**B — reuse:** Existing shared Zod/manifest/error contracts, Worker cryptographic/opaque-handle patterns, trusted auth admission and bounded model-text renderers. Reuse current Skill body without transcribing tool schemas. Existing `Principal` is only userId: resolve client/grant facts from the validated auth context if binding them, never from a new caller field or unverified client name.

**C — state/retry/version:** Return receipt only together with a complete valid bounded guide. Failed delivery can be retried with no Project/source/runtime effect. Context must verify across separate requests/Worker instances, not a process-local map. It is reusable within its documented bounded lifetime/version, not a single-use nonce that breaks parallel calls. Bind to exact content version and authenticated subject/delegation/environment; independently accepted contexts for one account must not invalidate each other. Define expiry, version change, rolling deployment, key/receipt rotation and pruning before coding. Unknown, unavailable, stale, malformed or wrong-subject context never verifies. A context is not a durable chat identity or proof of model reading.

**D — trust:** Return an opaque work reference, not an OAuth/session token, tenant/provider selector or transcript. Treat it as sensitive correlation material; don't log/persist it in customer source, PROJECT.md, URLs, telemetry or browser storage. Do not accept `has_read_skill`, `user_confirmed`, arbitrary guide URLs, uploaded replacement instructions or client-chosen versions. Caller can load only the platform's canonical guide. Native Skill installation or offline file reading alone does not issue this runtime reference.

**E — external:** Parent417 links official MCP statelessness, Agent Skills content loading and host activation limits. Inspect exact pinned SDK and existing signing/handle primitives; a content digest is public identity, not authenticity. Choose the smallest verifiable signed/sealed receipt or existing durable opaque-record mechanism supported by current code. No new database/DO/secret service unless an evidenced requirement makes existing mechanisms insufficient; never reuse unrelated cryptographic keys without explicit purpose separation.

**F — constants:** Public guide/context fields and byte ceilings belong to `@vibeeasy/contracts`; guide version derives from exact deployed content, not an unrelated app release timestamp. `MAX_MCP_MODEL_TEXT_BYTES` currently bounds text; fit the complete concise guide plus reference within it and fail build/load rather than silently truncate or emit a receipt for partial content. Receipt validity is a correctness/security policy with a named owner, not an arbitrary new timeout. Any necessary signing key/config follows `docs/configuration.md`; no infrastructure/secret values invented.

**G — proof map:** canonical content owner → exact native Skill/server digest and complete text equality; loader registration → actual modern/legacy `tools/call`, output schema and content-only reference; verifier → real cryptography/selected durable implementation, forged/wrong-caller/stale/unknown tests across fresh request instances. No UI/Form/Query or Project mutation tests beyond zero-effect assertions.

## Goal / why now

A host with no native Skills or filesystem can retrieve all required operating instructions through one normal tool, without a dashboard prompt. This is the delivery prerequisite for Task419, not a claim of compliance by itself.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, template and parent417. Inspect `skills/build-with-vibeeasy/SKILL.md`, `apps/platform/src/mcp/{server,resource-server,registry,runner,model-text,instructions}.ts`, `principal.ts`, current trusted OAuth context, `packages/contracts/src/manifest.ts`/errors and existing signer/opaque-handle examples. Paths are starting points; preserve newer correct code.

## Locked scope / open local decisions

Use one loader (proposed name `agent.load_guidance`) and a compact result `{guide_version, work_context, ...}` with actual complete guidance visible in `content`. Do not require a Project ID to load the platform guide. Require authenticated access using existing appropriate scope rules; no `billing:*` or fake new consent scope. Transport names/receipt encoding may follow current conventions, but clients must carry the reference in ordinary tool arguments. Keep native Skill packaging separate from compulsory installation.

Expected changes: one guide/context module and asset packaging, canonical small contracts, shared MCP registration/tests. May change trusted internal auth-context plumbing only as needed for caller binding, without polluting domain Project DTOs. Do not change mutation gates, Project services, checkpoints or host installation in this task. No standalone deployment of a purported complete mandatory system.

## Implementation playbook

### Milestone 1 — canonical asset and context contract

Define content/version and minimal issuance/verification behavior. Use current durable/crypto pattern with clear subject/audience/version/lifetime boundaries. Test fresh Worker verification, independent parallel contexts, lost load response, tamper, wrong subject/delegation/environment and unsupported version. Prove complete mandatory body is within the model-visible limit; mandatory text cannot be hidden in optional references.

### Milestone 2 — one actual MCP loader

Register the loader with strict input/output, independently useful tool description and full text renderer. Ensure both modern and legacy content-only clients receive the guide and reference without `_meta`, custom headers or native Skills support. Check no Project insert, source read/hydration, runtime start, checkpoint or release occurs during load. Add only selected existing SDK/contract/packaging tests.

## Failure/recovery and tests

Invalid auth retains normal auth failure. Missing/oversized/corrupt guide returns safe unavailable with no usable context. Receipt store/crypto failure never issues a fake success; duplicate loads create no app effects. Unavailable client/grant identity is explicitly resolved in the design rather than guessed. Test exact pinned crypto/storage boundary if material; not an always-true mock verifier.

Verification: focused guide/context and SDK tests → actual Worker/DB only where chosen mechanism requires → affected typecheck/build and `corepack pnpm check:architecture` / `corepack pnpm docs:check` → fresh `corepack pnpm check`. Inspect actual selectors; zero-match/skipped is not green. Task421 owns real-host/cutover proof.

## Documentation impact

Document new loader/context semantics in `docs/agent-interface.md` and relevant config/architecture owner as implemented. Say consumers are pending Task419; do not state enforcement already shipped. Preserve completed Task398's optional-candidate history.

## Acceptance criteria

- [ ] One canonical versioned guide is complete in actual model-visible tool output and agrees with its native Skill asset.
- [ ] Server-issued context verifies independently across requests with caller/audience/version binding; forgery and stale/unknown cases fail.
- [ ] No per-account “read” flag, connection-as-chat assumption, client Boolean or provider-specific installer requirement.
- [ ] Load/reload is bounded and has no Project/source/runtime/release effects or secret telemetry leak.
- [ ] Modern/legacy content-only, chosen real verifier and fresh deterministic tests pass, with exact cleanup.

## Stop condition / completion report

Stop at reliable loader and verifier. No guard rollout, public skill registry or new conversation-state service. Report source/hash/body length, actual handle authority/lifetime, auth binding, failure matrix, research consequence, test tiers and cleanup; hand the typed internal verifier to 419. No claim that receipt proves understanding or questions asked.

## Task432 inventory alignment

The current29-tool MCP catalog has no browser.open/inspect/interact/screenshot/close.
Native verification uses existing workspace.exec (DEVELOPMENT_WRITE/open-world/
inspect-first) and non-waking workspace.read_image; ensure currently starts the
managed runtime when needed. Task437 owns explicit startup separation before this
queue. Audit guarded/exempt dispositions against that actual final inventory;
there is no remote close/session exemption or browser fallback. Canonical example
and image invocation live in current exec discovery and the Skill guidance.
