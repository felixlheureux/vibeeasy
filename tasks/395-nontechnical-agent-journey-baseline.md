# Task 395 — Establish a Nontechnical User Agent-Experience Baseline

**Status:** Complete 2026-10-11 — reproducible scripted baseline; optional inference and new hosted comparisons unrun, explicitly recorded. **Priority:** P1, after Sentry 111–113. **Parent:** [394](394-nontechnical-agent-experience-guidance-plan.md). **Successor:** 396.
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
- [x] Baseline scenarios distinguish actual **AI-created**, human-manually-created/continued, brainstorm/no-create and paid/quota-denied flows; untested cases explicit.
- [x] New assertions distinguish scripted from real model and hosted client proof.
- [x] No product workflow/source/auth/release changes and no duplicated existing tests.
- [x] Focused selection, true results, cleanup and three specific follow-ups recorded.

## Stop condition and completion report
Stop at baseline; no instructions or UI editing. Report fixture paths, exact models/versions, old tool choices, user-facing errors, technical-question counts, verification/release honesty, negative cases, focused/full tests, cleanup and evidence gaps.

## Execution record — 2026-10-11

- Base `a8e0af831772758fb600c62e6254dd6fffe6c2f0`; initial worktree clean
  (`core.fsmonitor=false` avoids the unavailable local fsmonitor socket).
- Prerequisites verified: 402–405 local completion, 406 actual OAuth MCP/DB
  creation and human Working/HMR hosted acceptance, 407–408 local UI and 409
  actual hosted dual-path acceptance. Task409's final text-only hosted checks
  were explicitly waived; named assistant hosts remain human-deferred. No new
  hosted/production deployment is performed or claimed here.
- Authoritative path remains discovered MCP adapters and application services.
  Reuse AX SDK clients/runtime fixture, MetricCollector, scenario index and root
  AX suite. PostgreSQL remains actual durable truth; controlled AX creation is
  never counted as real creation. No product/service/auth/source/release change.
- Docs impact: testing.md for the measurement boundary; durable synthetic rubric
  under evals/ax, task/index status. No runtime constants, dependencies, budgets,
  concurrency/lease/atomicity/retry policy or telemetry changed. Fixtures close
  owned SDK clients and reset controlled state; full gate uses existing cleanup.
- Research: installed server/client both **2.0.0**; checked current official
  [MCP release](https://blog.modelcontextprotocol.io/posts/2026-07-28/),
  [OpenAI MCP guidance](https://developers.openai.com/plugins/build/mcp-server)
  and [Anthropic evaluation guidance](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices).
  Optional discovery cannot establish universal instruction delivery; Skills
  remain optional. Use fixed positive/negative requests and distinct evidence
  tiers, with no provider/Skill/API implementation in this task.
- Inventory/rubric: `evals/ax/novice-baseline.md` maps nine novice requests to
  required/forbidden calls, independent after-state and truthful summaries;
  records existing evidence instead of duplicating source/retry/DB/cloud tests.
  Novel executable assertions: exact-ID manual continuation, included catalog
  followed by excluded/unknown/quota creation denial, and successful checks
  followed by failed browser acquisition. Existing meaningful cases retained.
- First focused failure: AX **24/25**, new browser-error assertion expected
  `browser.unavailable`, received `unknown_error`. Last good: actual MCP error
  response; first bad: old AX client read structured `type`, discarding canonical
  text JSON. Canonical PublicErrorSchema parsing retains real failure taxonomy.
  Next focused result still **24/25**, now `internal.unexpected`: inspected error
  constructor and found new fixture omitted mandatory cause. Corrected fixture
  cause, no product correction or weakened assertion. Final AX **25/25**.
- Unchanged local-model harness first **10/14** in sandbox: four owned loopback
  lifecycle tests failed at `listen EPERM 127.0.0.1`, before their intended
  readiness condition. Unchanged normal-access run **14/14** passed. No timeout,
  retry, worker cap or model change. Temporary synthetic files/children use
  existing finally teardown. These tests are bridge/lifecycle proof, not inference.
- Real inference **unrun**: VIBEEASY_LLM_MODEL_PATH unset; no GGUF found in existing
  local cache search. llama-server exists, but no model/version/hash/token counts
  can truthfully be reported. No weights downloaded or external inference spend.
  Existing local-model suite supports list/search/inspect/rename, not full
  create/source/browser flows; all-profile novice-build results remain untested.
- Focused scripted baseline: **18/18** scenarios, **33** discovered tools,
  **71** calls, **51,035** request+response bytes, three recovered conflicts,
  zero unsafe retries. New manual flow: inspect→read brief→read source (**3**);
  existing explicit create/lost-result flow: list→catalog→create→search→inspect→read
  (**6**); denied creation: catalog→create(error)→list (**3**) with no source,
  commands or checkpoints. Failed browser branch remains a failed journey with
  source check and one checkpoint already committed, never verified interaction.
- Necessary/technical question counts and user-summary honesty are **unmeasured**:
  scripted decisions do not ask real questions. No claim of zero model questions,
  useful bakery/salon software, browser-verified gameplay or named-host support.

### Three prioritized handoffs to 396–399

1. **Verification/report truth:** the existing edit/test script saves and queues
   before browser acquisition; the new negative proves browser failure can follow
   a committed save. Guidance/evaluation must separately report completed checks,
   missing interaction, durable save and pending release; it must not infer failure
   undid prior effects. Actual model overclaim frequency is unknown.
2. **Useful goal outcomes:** current local source scenario substitutes a Math.imul
   optimization and a fixture test result; that does not measure bakery menus,
   salon services or phone gameplay. Keep the fixed novice goals and validate
   requested interactions/source preservation in the eventual model/host comparison,
   rather than considering compile-only success an application outcome.
3. **Conversation/host continuity:** current model tests verify call/DB state but
   discard final prose; technical interview and plain-language next-step counts
   cannot be derived. The rubric supplies categories and expected summaries for
   exact-ID/manual and denied flows. Measure real summaries/questions with the
   existing bounded harness when configured; do not turn scripted defaults into
   observed agent defects or universal cross-host compatibility.

### Final-gate preflight

Question: does the clean new scenario, controlled negative fixture and canonical
metric parsing preserve all deterministic owners and real DB/Worker invariants?
New evidence: focused AX 25/25, baseline 18/18, unchanged model bridge 14/14;
reviewed scope touches only tests/evaluation/docs. Cheaper tests cannot certify
all retained integration/type/static owners. Target: fresh `corepack pnpm check`,
local uncached graph and existing disposable PostgreSQL/workerd/runtime fixtures;
no cloud/deploy/reset/image build/inference resources. Existing runners own cleanup.
Temporary log `/tmp/vibeeasy-task395-full-check.log` is removed after recording
redacted results; no scratch probes or debug overrides retained.


## Completion / cleanup

- Fresh full `corepack pnpm check`: **32/32 successful, zero cached,
  6m3.265s**. Platform PostgreSQL **505/505**, unit **612/612**, direct Worker
  **71/71**, frontend **385/385**, root **337/337**; retained Auth, starter,
  contracts/config/DB/dispatch, type/build/static and local App Live-D1 owners
  passed. No fresh cloud/inference acceptance is claimed.
- Standalone tooling typecheck, architecture and docs checks passed. Focused AX
  **25/25**, scripted runner **18/18**, unchanged local-model bridge **14/14**.
  First fixture/sandbox failures remain redacted above, not reclassified as passes.
- Debug residues: removed. Only intentional eval/scenario/test/docs changes remain;
  diff and tracked/untracked files reviewed. Removed exact owned typecheck/full
  gate logs after preserving results and first-failure evidence here. Existing
  SDK/Testcontainers/local fixture finally teardown completed; no hosted resources,
  weights, temporary scripts, probes, browser traces or unresolved owned cleanup.
  Post-cleanup AX/docs/diff validation confirms the clean candidate.
- Task395 stops at baseline. **Next executable: 396**, with the fixed nine-request
  rubric and three prioritized evidence-backed handoffs above. Parent394 remains
  open; untested model usefulness, technical questions, conversational honesty
  and named-host/mobile behavior remain visible for 399/35.
