# Task 417 — Mandatory Agent Guidance Before Development — Parent Plan

**Status:** Queued — 2026-10-12. **Priority:** P0 agent experience, after source-integrity acceptance [416](416-source-integrity-native-cloud-acceptance.md) and the human-prioritized [container browser replacement 428](428-container-browser-verification-plan.md) and [human preview lifecycle 435–440](435-human-controlled-preview-plan.md), accepted together by 434. The current human order is diagnostics 441–448 → local performance 324–337 → resume 434 → this guidance workstream → separate cloud performance 339–345. **Parent plan, not executable.**
**Children:** [418 delivery/context](418-versioned-agent-guidance-context.md) → [419 enforcement](419-required-guidance-agent-admission.md) → [420 operating copy](420-required-guidance-and-product-clarification.md) → [421 acceptance](421-required-guidance-hosted-acceptance.md).
**Planning baseline:** `main` at `eb9be599c472ab99e8c217336607d24d07de3c40`. Preserve in-flight 415–416, completed 413–414, and completed 394–399/407–411 evidence. This new human direction supersedes the optional-guidance operating policy, not those historical test records.

## Goal and product decision

A nontechnical person must not need a dashboard prompt or a particular host's Skill installer to obtain VibeEasy's required development workflow. Before accepting agent development operations, VibeEasy must require retrieval of the current operating guide through one ordinary MCP tool (proposed `agent.load_guidance`). The response contains the complete model-visible guide and a server-issued, version-bound `work_context` carried in subsequent guarded calls. Native Skill packaging uses the same content; installation is optional, **operating-guidance retrieval is not**.

The agent must establish missing product requirements before substantial implementation. “Build me an app” calls for a question about purpose/users; a sufficiently detailed request should proceed without a forced questionnaire. Routine technologies remain the agent's responsibility. No new work-brief approval API, compulsory question count, conversation archive or elaborate onboarding state machine is approved.

## Evidence and limits

Current `skills/build-with-vibeeasy/SKILL.md` calls itself optional and teaches product questions, source inspection and verification. `apps/platform/src/mcp/instructions.ts` advertises concise guidance; `mcp/runner.ts` checks scopes then invokes the handler, and `mcp/registry.ts` centralizes registration. No mandatory retrieval check exists in these inspected owners. `mcp/server.ts` constructs the handler per request with legacy stateless support. `Principal` currently carries user identity only; client/grant binding must come from verified auth context, not invented public Principal fields.

**Enforceable:** the request presents a valid, caller-bound receipt issued with a complete current guide response before guarded effects begin. **Not enforceable through ordinary MCP alone:** comprehension, retention after compaction, proof a question was asked, or knowledge that a third-party host opened a new chat. Do not label the receipt “read/understood/approved.” A static version string, client Boolean, account-wide flag or connection identity cannot substitute for server-issued evidence. A host could retain/reuse a valid context; document this limitation instead of claiming conversation attestation.

## Locked boundaries

1. Guard before Project creation, capability activation, source preparation/editing, command execution, native verification/runtime starts, checkpoint/release or other delegated development effects. A tool marked READ can still hydrate cold compute; classify actual behavior, not its name/annotation alone.
2. Preserve authorization-protected, genuinely non-waking discovery/status/inspection and safety cancellation/cleanup. Users/agents must remain able to inspect uncertain writes and stop existing work without a guidance deadlock. Exact exemptions require an audited action matrix.
3. One server-owned verifier and admission policy serves MCP and any **actually supported delegated REST equivalent**. Do not add a retired REST creation route. A human cookie-only dashboard flow and trusted internal maintenance remain separate; a caller-provided header/flag/route label must not manufacture a human bypass.
4. Receipt is bounded and opaque, tied to current trusted user, verified delegation/client where available, environment/audience and exact guide version. It does not grant OAuth scopes, Project membership, entitlements, payment or source-recovery authority. Validate those independently on every action; never put raw OAuth tokens or customer source in the context.
5. Use ordinary tool arguments for the handle, not a mandatory custom header or a Worker-memory “read” bit. No implicit current Project selection. New-Project flow works before a Project ID exists; subsequent Project selection remains explicit.
6. On missing/invalid/stale context, return a canonical expected `agent.guidance_required`-equivalent response identifying the load tool and stating **no requested action was performed**. Do not silently load on the client's behalf and execute the original mutation. Expected onboarding errors are not Sentry defects.
7. Version acceptance is checked at admission. Never abort already-admitted operations, skip settlement or alter source-integrity fences when a guide changes/expires. After an earlier unknown write, loading guidance does not authorize replay; inspect first.
8. Preserve current human-approved autonomous checkpoint policy: agents may choose when to checkpoint without an additional release-confirmation loop; checkpoint saves and queues production, queued is not Live, and explicit no-publication constraints still govern. No new per-checkpoint approval or billing authority.
9. One canonical concise guide, packaged with the server and reusable as native Skill. No independent framework recipes, arbitrary remote Skill URLs, new generic Skill registry, dynamic plugin publication, local terminal or mandatory provider-specific extension.

## Scope and sequence

418 delivers versioned content and authentic work context at the existing MCP boundary; it does not claim enforcement. 419 guards all in-scope delegated entry points using that verifier and preserves human/inspection paths. 420 refines the same guide, tool descriptions and existing prompts for requirements-first behavior, resumed-conversation context refresh and correct pending/unknown/fenced-operation handling, and removes active optional-reading claims. 421 certifies both zero-effects enforcement and actual agent behavior, including resuming an existing Project without a dashboard prompt or human tool-order coaching. Keep one coordinated development rollout for the coherent final change; do not advertise an enforced policy while only the loader is deployed.

Normal executable children follow `tasks/TEMPLATE.md` and `docs/task-authoring.md`: one outcome, 1–3 coupled owners, at most three milestones, current source map, bounds/trust/failure proof, focused iterations and clean final gates. Unexpected independent work gets a narrow task, not an expanded framework. No runtime changes are authorized by this planning commit.

## Official research checked 2026-10-12

- https://modelcontextprotocol.io/specification/2026-07-28/basic — stateless requests; a connection is not a conversation, and cross-request application state needs an explicit reference.
- https://modelcontextprotocol.io/specification/2026-07-28/server/tools — standard tool schemas/results and authorization; hints do not enforce application policy.
- https://agentskills.io/client-implementation/adding-skills-support — dedicated loading tools for agents without filesystem access; full content and host-owned compaction handling.
- https://skills.extensions.modelcontextprotocol.io/specification/stable/skills — retrieval and host activation/context handling are distinct. This extension is NOT a required transport for the baseline.
- https://developers.openai.com/plugins/build/mcp-server — content-only usability and submission-time Skill snapshots; published packages do not guarantee runtime freshness.

Recheck exact pinned MCP server/client, Cloudflare Worker/Web Crypto/storage behavior and current official sources before implementation; no dependency upgrade merely to copy a newer example. The explicit work-context field is a justified exception to “derive context”: the server cannot derive conversation continuity from the transport.

## Acceptance and stop

416 is complete; 422–423 retain their local completion evidence and queued 424–426 are superseded. 429–433 and 436–440 are implemented; 434 still owns integrated acceptance under [parent 428](428-container-browser-verification-plan.md). After 434, execute **418 → 419 → 420 → 421**, close parent 417 and proceed to the separate cloud-performance entry 339. The newer queue places 324–337 after 448 and before resuming 434; older child/acceptance evidence remains unchanged. [427](427-supported-assistants-connect-guidance.md) is already complete. Audit current native-exec/image tools and delegated REST; do not reintroduce the removed MCP browser family. Parent closes only after current guide retrieval is enforced before effects, both transports/exemptions and caller/version boundaries are proved, useful questions are evaluated on real supported agents, and ownership cleanup is complete. Scripted AX, protocol fixtures and hosted model observations must be labeled separately. Missing real-host evidence stays unverified, not passed.

Keep the incident Project untouched. Do not reopen source-safety tasks, create a new mandatory dashboard wizard, collect human conversations or turn the proposed optional structured brief into a second work gate. Historical source-regression attribution remains independent.
