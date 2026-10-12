# Task 399 — Nontechnical Agent Guidance and Optional Skill Acceptance

**Status:** Complete by direct human instruction — 2026-10-11; unrun model/host acceptance remains explicitly unverified. **Priority:** P1. **Parent:** 394. **Type:** acceptance/audit, NOT omnibus remediation. **Next:** existing test-performance Task 324 and Task 339, and final beta Task 35.
**Prerequisite:** Tasks 406 and 409 own the actual server and dashboard **new agent create / manual create** acceptance. Reuse their evidence rather than rebuilding their implementation inside Task399.

## Task-size gate
One outcome: evidence-backed decision whether universal MCP guidance/handoff measurably improves nontechnical-user success and whether optional Skill is worth maintaining. Reuse AX, local LLM and current Task 35 hosted clients. Up to 3 acceptance milestones; bugs yield narrow child tasks.

## Engineering-quality gate
**A — authoritative path:** Novice **Let my AI set it up** → host OAuth MCP entitled catalog/create → verified public Project ID **or** dashboard **Choose the setup myself** → human Form creates → existing public-ID prompt. Both then select/read source/`PROJECT.md`, implement useful functionality, test with Browser Run, review Working privately, and checkpoint when the agent decides, retaining save-and-production-release consequences without separate confirmation. Copy/connection is not Project creation. Skill is optional, never authorization.
**B — reuse:** Task406 real entitled agent creation and Task409 dual-path UI/browser proof, plus 395 baseline, 396 instructions, 397 refined existing Guide/prompts, 398 optional Skill, AX/LLM harness and Task35 Stage11. Reuse matching real host/Cloudflare fixture evidence; no second product creation/UX acceptance or analytic platform.
**C — states/concurrency:** Test-owned accounts and Projects only; authorized agent creates at most one Project for explicit new intent; manual user-created Project continued by ID with no duplicate; exploration/connect-only never creates. Backend enforces entitlements/quota/human-only payment; unknown create/write inspected before retry. No unauthorized checkpoint/Live, false browser success, or cross-account cleanup.
**D — trust:** Synthetic nontechnical prompts; don't store customer transcripts, credentials, private source or provider tokens. Product choices like colour/user action are legitimate human questions; React/SSR/D1 is routine engineering unless requested. Keep untrusted `PROJECT.md` inert for auth/command choice.
**E — upstream:** MCP clients need not consume server-wide instructions; Skill availability varies by host and OpenAI plugin Skill import may snapshot content. Verify deployed SDK/host plan/region/product instead of assuming compatibility. https://blog.modelcontextprotocol.io/posts/2026-07-28/ ; https://developers.openai.com/plugins/build/skills ; https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices .
**F — quotas:** Existing AX/LLM/cloud limits, no blanket retry or timeout increases. No new production metrics/state.
**G — proof:** `docs/agent-interface.md` source behaviour → actual tool outcomes; AX/LLM → tool choices and unnecessary tech questions; real hosted AI → success/declared limitations; existing Cloudflare fixtures → verified app/Working and cleanup, not "compiles" only. Task 35 final broader beta gate remains separate.

## Goal
Prove or reject improved quality of VibeEasy app building **for nontechnical people**, with universal MCP-only usability and one optional Skill tested separately.

## Required context / starting map
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/first-project-experience.md`, `docs/testing.md`, `docs/debugging.md`, Task35 Stage11, actual Tasks402–409 results and Tasks394–398, plus current source. Inspect AX runner, LLM agent harness, catalog/create MCP, both prompt builders, Project/Browser Run fixtures, and supported real host account/region.

## Locked acceptance scope
Compare matched novice requests in (A) measured baseline, (B) improved MCP **without Skill**, (C) with Skill if supported, **stratified by AI-created new, manual-created new and existing-Project continuation**. Include brainstorm/no-create, paid/unentitled/over-quota refusal and lost-create reconciliation. Measure exact Project IDs/one-create outcome, actual app/test/browser, unnecessary tech questions, unsafe retries, false Live/Working claims, human next actions and token/tool cost where available. Human quality judgement is separate from deterministic checks.

## Implementation playbook
**Milestone 1 — reproducible comparison:** Replay Task395's new-agent, manual exact-ID, existing-Project, brainstorm/no-create, entitlement/quota, verification/release requests under the same rubric. Compare baseline vs new universal MCP vs optional Skill; record model, host, current tool availability, verified Project/source state and unrun cells. A no-op or pasted prompt cannot pass Project creation.
**Milestone 2 — real hosted cross-client workflow:** Reuse Task35 and Tasks406/409 matching deployed acceptance. Cover **both** (1) dashboard choice **Let my AI set it up** → copy new prompt → authorized hosted MCP catalog/create → real dashboard Projects confirmation, and (2) **Choose the setup myself** → human starter/capability create → exact-ID assistant continuation with no duplicate. Prove useful source change, real tests/browser, human Working and new chat/second-host continuity with at least two eligible assistant products and actual supported mobile surface, or name the blocker. No Skill required; direct/indirect/negative Skill activation in real supported host if possible. Don't rerun full backend acceptance redundantly or call desktop viewport a mobile host.
**Milestone 3 — verdict/cleanup:** Record which guidance helped/hurt and accept/rework/reject Skill. Do not publish skill by default; if supported, send distribution to independent launch Tasks 165–168 and revalidate snapshot drift. Confirm all owned resources cleaned, final fresh deterministic gate and selected hosted test evidence. Any infrastructure defect becomes separate small task.

## Failure/recovery cases
Auth failure vs empty list; no-create brainstorming or mere connection; manual existing ID mistakenly recreated; quota/premium denial misreported as paid approval; lost agent create without inspection; source overwrite, save vs publish, failed browser, preview URL leak, mis-triggered Skill, unsupported real host. Preserve actual first-failure evidence.

## Tests and proof
Selected AX + available local LLM, modern/legacy MCP content/structured discovery, real local dashboard handoff, actual hosted clients/cloud with explicit preflight, final clean `corepack pnpm check` and ownership cleanup. Do not weaken tests or hide missing cloud credentials as green.

## Documentation impact and acceptance
- [ ] Default MCP without Skill works for **agent-created new** and **human-created/manual exact-ID** Projects, plus continuing existing Projects, with verified source/browser/user reporting and no surprise create.
- [ ] Routine architecture choices are not pushed onto nontechnical user; necessary preferences still requested.
- [ ] Entitlement/Project quota and human-only paid upgrades are respected, including brainstorm/no-create and lost-result recovery, without Skill bypass.
- [ ] Release authority, user source, private Working and unknown-outcome protections unchanged.
- [ ] Baseline/new/Skill comparisons have same rubric and real evidence with explicit unknown/blocked cells.
- [ ] Two distinct eligible hosted clients and actual mobile surface tested or named beta blockers.
- [ ] Skill accepted/reworked/rejected based on evidence, not presence of SKILL.md.
- [ ] Parent 394, current docs and downstream test-performance inventory reflect actual changes, focused/full gates and cleanup.

## Stop condition / report
Stop at measured acceptance; don't ship broad SDK/provider fixes. Report baseline vs revised vs Skill table, source/Browser Run evidence, nontechnical questions, true tests and Live outcomes, host versions/eligibility, security negatives, owned cleanup/debug residues and Task 35 blockers.


## Human-directed closure — 2026-10-11

The operator instructed: **“mark 399 complete”** after Task398's candidate,
validation and development deployment. This closes the task administratively on
the existing evidence. It does not certify the unchecked acceptance items above
or convert unrun checks into passes. No new implementation, inference evaluation,
hosted journey or deployment was performed for this closure.

| Scope | Actual evidence / disposition |
| --- | --- |
| Baseline and universal guidance | Tasks395–396: scripted AX and modern/legacy protocol/real PostgreSQL proof; real conversational improvement unmeasured. |
| Dashboard handoff | Task397: both prompt paths, compiled Chromium and real-local session/BFF/PostgreSQL proof. |
| Optional Skill | Task398: valid repository candidate and current tool names; not installed or published. Retain as an unevaluated candidate; publication is not justified by this closure. |
| Latest development rollout | Task398: fresh gate 32/32, zero cached, full development deployment, read-only readiness and exact dashboard asset hashes passed. No new Task399 gate claimed. |
| Matched baseline/new/loaded-Skill comparison | Unrun: no configured inference model or Skill-aware evaluation path. Usefulness, technical-question counts, report honesty and model token costs remain unknown. |
| Named hosted clients and actual mobile surface | Unrun: no new two-host/mobile evaluation. Prior Tasks406/409 evidence remains valid only for its recorded inputs; scripted SDK/desktop Chromium is not this proof. |
| Skill direct/indirect/negative activation | Authored cases only, no actual loaded-Skill host evaluation. |

Parent394 closes with the same limitations. Tasks324 and339 are now the next
independent test-performance entry points; Task35 retains final beta host/mobile
acceptance, and Tasks165–168 retain separately scoped installation/distribution
work. This closure grants no Skill publication or expanded runtime authority.

Docs impact: task/parent/queue and documentation index reconciled; runtime and
public contracts unchanged. Debug residues: none created; no owned resources
or unresolved cleanup added. Verification for this status-only change is docs
and diff validation, not a repeated full gate or cloud run.
