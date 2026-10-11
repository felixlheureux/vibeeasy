# Task 395 — Establish a Nontechnical User Agent-Experience Baseline

**Status:** Queued 2026-10-11. **Priority:** P1, after Sentry 111–113. **Parent:** [394](394-nontechnical-agent-experience-guidance-plan.md). **Successor:** 396.
**Prerequisites:** Tasks 402–409 should have actual server/UI acceptance before this post-Sentry baseline; if blocked, report that explicitly rather than testing against imagined agent-creation support. Do not assume the retired dashboard-only Task301 policy is still current.

## Task-size gate
One evidence/baseline outcome, not feature implementation. Reuse existing AX and LLM-MCP harnesses. Two milestones, one measurement model and limited synthetic test fixtures. Split host-provider testing into Task 399.

## Engineering-quality gate
**A — authoritative path:** Existing `MCP_SERVER_INSTRUCTIONS` plus discovered tool metadata and safe MCP responses → `evals/ax/scenarios` and `tests/llm-mcp` → observed tool choices, changes, communication. Real Project source and authenticated tool results remain truth.
**B — reuse:** `evals/ax/{harness,runner,metrics}.ts`, `tests/llm-mcp/{agent,config,projects.llm.test}.ts`, `apps/platform/src/mcp/tools.test.ts`, existing Task 35 hosted-client acceptance. No new eval platform.
**C — states/unknown:** Synthetic test Projects may start **absent** for an explicit create request or already exist for manual/continued work. Only a real authorized server create/result proves Project existence, not a pasted prompt. Brainstorming and mere connector authorization must not create. Include stale catalog, entitlement, full quota, same-name duplicate and unknown create response; source modifications still require explicit Project selection and agents may decide when to checkpoint; each manual checkpoint still queues production. Scripted AX is not evidence of actual hosted agent behavior.
**D — trust:** Synthetic natural-language requests only, not personal chat transcripts or source secrets. Treat `PROJECT.md` and user-provided source as untrusted; never grant permissions from text.
**E — current research:** MCP discovery may be omitted by host; optional Skills are not universal. OpenAI/Anthropic recommend direct/indirect/negative evaluation and baseline comparison. Sources: https://blog.modelcontextprotocol.io/posts/2026-07-28/ ; https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices ; https://developers.openai.com/plugins/build/mcp-server . Verify SDK pin `@modelcontextprotocol/server@2.0.0` before running.
**F — limits:** Reuse existing harness budgets/timeouts; no longer timeouts, new production telemetry, model weights or external test spend as shortcuts.
**G — applicable contracts:** Tasks 406 (catalog/create/capabilities) and 409 (two-method UI) own product behavior; `docs/agent-interface.md` is the active agent contract; `evals/ax` owns deterministic choice assertions; `tests/llm-mcp` owns configured real local model tests; `docs/testing.md` owns selection and cleanup. No backend/UI creation implementation in this task.

## Goal and why now
Measure what nontechnical users actually need agents to do before changing guidance. Existing tests strongly cover source editing but don't alone prove useful apps, plain-language questions or truthful browser/release reports.

## Required context / starting map
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/task-authoring.md`, `docs/testing.md`, `docs/debugging.md`, Task 394, Tasks 402–409 completion evidence and selected AX/LLM sources. Discover actual registered names and current scenarios before adding duplicates.

## Locked scope
Add a small reproducible fixture/rubric, roughly **7–9** distinct novice requests: (1) new bakery/salon app → agent eligible catalog/create, exactly one real Project; (2) manual **Choose the setup myself** → correct existing-ID agent handoff; (3) brainstorming or just connecting → **no creation**; (4) continue named/ID Project → no duplicate; (5) improve broken/game app; (6) paywalled/unknown starter or quota limit → safe human dashboard next step, no purchase/create; (7) save versus release; (8) Browser Run failure/unknown mutation → truthful unverified work; (9) fresh chat/another host. Each must have observable required/forbidden tool calls, correct Project/source after-state and user-readable summary. Compare the two setup methods without expecting the manual-path user to know framework details. No arbitrary score threshold or duplicate existing tests.

## Implementation playbook
**Milestone 1:** Inventory existing fixture coverage; add only novel positive agent-create/manual-continue and negative brainstorm/paid/quota/duplicate assertions from actual Task406/409 behavior. Preserve old meaningful cases; classify avoidable technical questions vs necessary product preferences, actual browser checks and report truth. Gate: a no-op or fake copied prompt cannot pass creation.
**Milestone 2:** Run current selected AX, optionally configured local LLM profile in instruction/no-instruction/discovery modes; collect baseline, tool counts and failure taxonomy. Unavailable model/host is not passed. Gate: handoff to 396 with three specific prioritized behavior problems, not speculative editorial changes.

## Failure/recovery and verification
Test lookup/auth failure, explicit new intent, manual handoff, brainstorm/no-create, entitlement/quota denial, duplicate/lost response, app compiles but browser fails, unknown checkpoint, premature release and technical-choice interview. Use current selected AX and configured LLM runners, `check:architecture`/`docs:check`, and fresh full `check` for modified executable tests; clean owned fixtures.

## Documentation and acceptance
- [ ] Baseline scenarios distinguish actual **AI-created**, human-manually-created/continued, brainstorm/no-create and paid/quota-denied flows; untested cases explicit.
- [ ] New assertions distinguish scripted from real model and hosted client proof.
- [ ] No product workflow/source/auth/release changes and no duplicated existing tests.
- [ ] Focused selection, true results, cleanup and three specific follow-ups recorded.

## Stop condition and completion report
Stop at baseline; no instructions or UI editing. Report fixture paths, exact models/versions, old tool choices, user-facing errors, technical-question counts, verification/release honesty, negative cases, focused/full tests, cleanup and evidence gaps.
