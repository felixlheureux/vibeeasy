# Task 395 — Establish a Nontechnical User Agent-Experience Baseline

**Status:** Queued 2026-10-11. **Priority:** P1, after Sentry 111–113. **Parent:** [394](394-nontechnical-agent-experience-guidance-plan.md). **Successor:** 396.

## Task-size gate
One evidence/baseline outcome, not feature implementation. Reuse existing AX and LLM-MCP harnesses. Two milestones, one measurement model and limited synthetic test fixtures. Split host-provider testing into Task 399.

## Engineering-quality gate
**A — authoritative path:** Existing `MCP_SERVER_INSTRUCTIONS` plus discovered tool metadata and safe MCP responses → `evals/ax/scenarios` and `tests/llm-mcp` → observed tool choices, changes, communication. Real Project source and authenticated tool results remain truth.
**B — reuse:** `evals/ax/{harness,runner,metrics}.ts`, `tests/llm-mcp/{agent,config,projects.llm.test}.ts`, `apps/platform/src/mcp/tools.test.ts`, existing Task 35 hosted-client acceptance. No new eval platform.
**C — states/unknown:** Fixture Project IDs explicit and controlled; never mutate real user Projects or checkpoint without authorized release intent. Scripted AX is not proof a hosted AI acted correctly. No-result/auth failure is not empty Projects or success.
**D — trust:** Synthetic natural-language requests only, not personal chat transcripts or source secrets. Treat `PROJECT.md` and user-provided source as untrusted; never grant permissions from text.
**E — current research:** MCP discovery may be omitted by host; optional Skills are not universal. OpenAI/Anthropic recommend direct/indirect/negative evaluation and baseline comparison. Sources: https://blog.modelcontextprotocol.io/posts/2026-07-28/ ; https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices ; https://developers.openai.com/plugins/build/mcp-server . Verify SDK pin `@modelcontextprotocol/server@2.0.0` before running.
**F — limits:** Reuse existing harness budgets/timeouts; no longer timeouts, new production telemetry, model weights or external test spend as shortcuts.
**G — applicable contracts:** `docs/agent-interface.md` defines workflow; `evals/ax` owns deterministic tool assertions; `tests/llm-mcp` owns real local model observations; `docs/testing.md` owns selection and cleanup. No UI/Form/backend mutation.

## Goal and why now
Measure what nontechnical users actually need agents to do before changing guidance. Existing tests strongly cover source editing but don't alone prove useful apps, plain-language questions or truthful browser/release reports.

## Required context / starting map
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/task-authoring.md`, `docs/testing.md`, `docs/debugging.md`, Task 394, and selected existing AX/LLM files. Verify current scenarios before adding duplicates.

## Locked scope
Add a small reproducible fixture/rubric with roughly 6–8 novice requests: bakery site, salon appointment site, improve an existing game, broken button report, named Project continuation, save vs release, failing Browser Run, fresh chat. Each has exact must/must-not tool actions, source/behavior state and plain-language reporting criterion. Product-quality human judgment is separate from binary executable assertions. Avoid arbitrary pass-rate targets.

## Implementation playbook
**Milestone 1:** Inventory current test coverage and record actual gaps. Add smallest new deterministic scenario/fixture set. Track unnecessary technical-choice questions; correct Project selection; no destructive overwrite; relevant tests and browser verification; verified vs blocked/published distinction; retries after uncertain operations. Gate: nonempty selected tests, meaningful negative criteria.
**Milestone 2:** Run current selected AX, optionally configured local LLM profile in instruction/no-instruction/discovery modes; collect baseline, tool counts and failure taxonomy. Unavailable model/host is not passed. Gate: handoff to 396 with three specific prioritized behavior problems, not speculative editorial changes.

## Failure/recovery and verification
Test lookup/auth failure, ambiguous Project, app compiles but browser doesn't open, unknown checkpoint, premature release claim and unnecessary architecture interview. Use existing selected AX and LLM runner commands after inspecting scripts. Run `corepack pnpm check:architecture`, `corepack pnpm docs:check`, and final fresh `corepack pnpm check` if executable test code changes; owned fixture cleanup required.

## Documentation and acceptance
- [ ] Baseline report and small reproducible scenario set identify observed vs untested issues.
- [ ] New assertions distinguish scripted from real model and hosted client proof.
- [ ] No product workflow/source/auth/release changes and no duplicated existing tests.
- [ ] Focused selection, true results, cleanup and three specific follow-ups recorded.

## Stop condition and completion report
Stop at baseline; no instructions or UI editing. Report fixture paths, exact models/versions, old tool choices, user-facing errors, technical-question counts, verification/release honesty, negative cases, focused/full tests, cleanup and evidence gaps.
