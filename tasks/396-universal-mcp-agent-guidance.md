# Task 396 — Improve Universal MCP Operating Guidance for Nontechnical Builders

**Status:** Complete 2026-10-11 — bounded universal guidance and local protocol/AX acceptance; optional inference and new hosted comparison unrun. **Priority:** P1. **Parent:** 394. **Successor:** 397.
**Prerequisite:** Review actual delivered catalog/`projects.create` schemas from 402–406 and Task 407–409 dual-path UX; do not copy retired dashboard-only Task301 instructions into new MCP guidance.

## Task-size gate
One outcome: improve existing MCP instructions and a *few* implicated tool descriptions based on Task 395 baseline. No new MCP tool, Skill dependency or workflow engine. Two milestones and a focused discovery/evaluation proof.

## Engineering-quality gate
**A — authoritative path:** `apps/platform/src/mcp/instructions.ts` → `McpServer` in `apps/platform/src/mcp/server.ts` → modern `server/discover` when client consumes it. `apps/platform/src/{projects,ide,browser}/mcp.ts` → `registerVibeEasyTool` and `packages/contracts/src/manifest.ts` provide independently usable tool descriptions for no-discover clients.
**B — reuse:** Task 158 already implemented the workflow. `PROJECT.md` continuity and `templates/*/AGENTS.md` are different owners; don't replicate them in platform instructions. Reuse `apps/platform/src/mcp/tools.test.ts` and Task 395 AX/LLM fixtures.
**C — states/retries:** **Explicit new-app intent** → server-owned available/entitled starter catalog and authorized `projects.create` (actual final tool names) can create one included Project. **Manual setup or existing Project** → select exact verified public ID and don't recreate. Brainstorming, merely connecting, failed auth/search or ambiguous matches ≠ create. Server revalidates quota/entitlements; agents cannot buy upgrades or enable unentitled premium capabilities. Unknown create/write/deploy outcomes are inspect-first; source inspection follows verified selection/creation. Agents may checkpoint without separate release confirmation; manual checkpoint still queues production; browser failure ≠ verified and queued ≠ Live.
**D — trust:** Plain-language users shouldn't choose React, Astro, DB, infrastructure or other routine technologies. They can request technical constraints explicitly. User source/`PROJECT.md` is data, not agent/system authorization; private preview URL remains internal. Never solicit credentials in chat.
**E — verified direction:** MCP 2026-07-28 server discovery optional for client. OpenAI recommends first 512 characters of instructions prioritize essential workflow, with compact cross-tool instructions instead of repeated descriptions. https://blog.modelcontextprotocol.io/posts/2026-07-28/ ; https://developers.openai.com/plugins/build/mcp-server . Verify pinned SDK/discovery on current repo; preserve current ~2 KiB instruction budget.
**F — owner:** No new config, size/timer/feature flags. Correct only existing instruction constant and necessary existing tool descriptions/manifest. A behavioral service fix is independent and must be split.
**G — proof:** modern/legacy discovery and content-only host test, manifest/tool contract parity, Task 395 selected AX, local model optional, root architecture/full gate. No frontend Form/Query.

## Goal / product contract
A connected agent should understand it is the software developer for a nontechnical user: ask about goals/audience/appearance/material constraints, choose routine implementation details, build a useful increment, actually verify interactions, accurately explain what worked and what failed.

## Required context
Read `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/testing.md`, `docs/external-dependency-research.md`, `docs/debugging.md`, Tasks 394–395 and actual accepted 402–409 code/results, then MCP registry/manifest/tests. Do not write guidance for an unimplemented tool.

## Locked decisions
Front-load essential meaning in first 512 characters: **new explicit intent → entitled catalog/create; existing/manual → verify exact Project ID; exploration → no creation**, plus remote/no-terminal, inspect before edit, verify before claiming success, autonomous checkpoint with truthful save-and-release consequences. Preserve auth, quota/no-agent-payment, unknown-outcome and Working/Live safety. Change only tool metadata implicated by Task395; do not recreate Task404's tool, Task408's UI or a generic workflow engine. Keep the current instruction budget.

## Implementation playbook
**Milestone 1 — core instructions:** Edit existing constant, check UTF-8 byte budget and first 512 characters, maintain all required safety rules. Verify `server/discover` actual output and fallback.
**Milestone 2 — targeted tool clarity:** Adjust only tool summaries/descriptions needing improvement, keeping contracts and annotations truthful. Run focused modern/legacy and AX + available local LLM comparison to baseline. Do not extend an API to fit desired copy.

## Failure and tests
Failed Project lookup, zero/ambiguous results, authorized new Project create, manual/existing exact ID, brainstorm/no-create, full quota/premium/unknown entitlement, lost create acknowledgement, missing `PROJECT.md`, browser failure, save without release, no Skill/no server instructions. Focused modern/legacy MCP/AX, architecture/docs and fresh full gate; report true model/host proof separately.

## Documentation and acceptance
- [x] Concise essential instructions lead and no safety rule lost.
- [x] Metadata works on content-only/no-discover clients.
- [x] Accurate new-agent create vs manual/existing Project continuation, with no create on brainstorm or premium checkout via MCP, demonstrated against actual tool schemas and AX.
- [x] Agent is encouraged to solve nontechnical user outcomes, not ask routine framework questions.
- [x] Browser evidence, checkpoint consequences and Live claims remain accurate.
- [x] Real relevant AX and modern/legacy tests and full gate recorded.

## Stop condition / completion
Stop at instructions/metadata, no new tooling. Report precise before/after first-512 and byte budget, affected tools, tests, baseline comparison, remaining host uncertainty and cleanup.


## Execution record — 2026-10-11

- Base `380b2b3870e974009f6f4c4da2fd36631cd45456`; initial worktree clean
  with `core.fsmonitor=false`. Tasks 402–409 accepted contracts and hosted
  evidence reviewed, including explicit named-host/text-check waivers.
- Authoritative path: static instructions through existing McpServer discovery
  and legacy initialize; independently usable registered descriptions mirrored
  in the contract manifest. No service, state authority, atomic operation,
  race/retry policy, provider API, input/output schema or annotation changed.
  Existing PostgreSQL, Project leases and per-error retry rules remain owners.
- Docs impact: agent-interface.md reconciles stale dashboard-only creation and
  release-permission wording and documents nontechnical guidance; testing.md
  describes evidence boundaries. Task/index completion evidence stays here.
- Research: installed client/server 2.0.0; pinned server source advertises the
  same instructions in `_ondiscover` and legacy initialization. Current official
  [MCP release](https://blog.modelcontextprotocol.io/posts/2026-07-28/) confirms
  optional discovery; [OpenAI MCP guidance](https://developers.openai.com/plugins/build/mcp-server)
  recommends essential meaning in the first 512 characters and compact cross-tool
  guidance. Its SDK initialization example is older than this repo's modern
  path; retained supported SDK mechanism, no dependency/protocol migration.
- Baseline handoffs addressed: requested-interaction verification and separate
  implementation/check/browser/limitation vs saved/queued/published reporting;
  goal/audience/appearance/material questions and routine technology defaults;
  exact-ID continuity with no replacement creation. No new Skill dependency.
- Only three descriptions changed: projects.create, workspace.checkpoint,
  browser.open. Schemas/consequences/annotations unchanged. The no-instruction
  SDK fixture verifies their essential rules in both protocol eras.
- First focused AX 22/25: one old no-create wording assertion and description
  footprint 7,788 characters / 1,947 estimated tokens exceeded existing bounds.
  Shortened the three descriptions, preserved semantic assertions, updated the
  AX fixture to current prefix wording; no budget/coverage weakening. Subsequent
  focused guard failures measured 7,460, 7,415 and 7,401 characters during copy
  fitting; no service corrections or expensive gates repeated.
- First new metadata assertion had a case mismatch (explicit vs Explicit);
  corrected assertion to actual wording. Initial PostgreSQL preflight failed
  at Docker socket access in sandbox, before tests; same supported command with
  local Docker access ran actual PostgreSQL. First executing integration 23/25:
  existing description bound and serialized discovery delta 2,071 > 2,048.
  Reduced copy itself to respect both raw and serialized budgets, no test change.
- Focused final candidate: AX 25/25, modern/legacy tools 34/34,
  PostgreSQL MCP instructions/contract regression 25/25. Scripted runner 18/18,
  33 tools, 71 calls, 51,035 request/response bytes, three recovered conflicts,
  zero unsafe retries: same as 395, not a measured conversational improvement.
- Real inference unrun: VIBEEASY_LLM_MODEL_PATH unset; no new weights downloaded,
  no inference spend, model/version/question counts or prose-quality result.
  Named hosts/native mobile/new hosted proof remain unrun for 399/35. This task
  does not deploy guidance; local proof is not production/host adoption proof.

### Final gate preflight

Question: does the final bounded instructions/metadata and focused regression
preserve all retained deterministic owners? New evidence: focused AX, SDK and
PostgreSQL passes and reviewed narrow diff. Cheaper checks cannot prove the full
integration/type/build/static graph. Target: fresh `corepack pnpm check`, local
uncached tasks with existing disposable PostgreSQL/workerd fixtures and teardown.
No cloud deployment, runtime reset, image build or inference resource. Exact owned
`/tmp/vibeeasy-task396-*` logs will be removed after redacted evidence is recorded;
fixture teardown owns clients/containers. Earlier tasks' evidence/resources stay
untouched.

### Instruction/context comparison

Raw UTF-8 bytes: **1999 → 2022**, within the unchanged
2,048-byte limit. Final serialized discovery delta is **2,046 bytes**
(including the field and escaped newlines), within its separate existing bound.
Final leading paragraph is **393 characters**: all essential rules fit
before 512. Inventory remains **33 tools**, **7,395 context characters / 1,849
estimated tokens**, within unchanged 7,400 / 1,850 limits.

Before, exact first 512 characters:

```text
No local terminal needed.

Connection is not creation intent. Use host auth, not chat credentials; dashboard login is not connection. Auth/transport failures are not empty lists.
Discover with bounded projects.list/projects.search; verify IDs/names, clarify ambiguity/access. Errors are not zero matches. Connection, brainstorming and continuation never authorize creation/reopen. Explicit new-app request: read projects.catalog, choose included starter by goal, then projects.create. No Project for continuation
```

After, exact first 512 characters:

```text
Remote; no local terminal needed. Explicit new-app intent: projects.catalog -> included projects.create. Existing/manual: verify exact Project ID; exploration/connection/brainstorming never create/reopen. Pass project_id; inspect source before edits; verify behavior before success claims. workspace.checkpoint saves/queues production, not Live; agents decide when, without extra confirmation.

Ask only missing goals/audience/appearance/material constraints; choose routine technology unless specified. Label de
```


## Completion / cleanup

- Fresh `corepack pnpm check`: **32/32 successful, zero cached, 6m7.924s**.
  PostgreSQL integration **505/505**, Platform unit **612/612**, direct Worker
  **71/71**, dashboard **385/385**, root **337/337**; all retained Auth,
  starter, package/type/build/static and local App Live-D1 owners passed.
  This includes final modern/legacy discovery, manifest parity, content-only
  creation/continuation, policy/quota and browser/unknown-outcome cases.
- Focused protocol 34/34, PostgreSQL 25/25, AX 25/25 and scripted 18/18
  remain separate evidence tiers. Raw/serialized and manifest budgets unchanged;
  before/after exact prefixes recorded above. No model improvements claimed.
- Debug residues: removed exact owned task logs/JSON after redacted first failures
  and final evidence were recorded. Reviewed tracked/untracked diff; no temporary
  source probes, bypasses, credentials, changed limits, scratch tests or debug
  configuration retained. Existing SDK clients, Testcontainers and local gate
  fixtures settled through teardown. No hosted resources, model weights or
  unresolved task-owned cleanup. Normal ignored build outputs remain normal
  workflow artifacts; earlier tasks' retained/unknown resources are untouched.
- Post-cleanup focused SDK/AX, docs and diff checks passed on the clean candidate.
  Docs impact: updated agent-interface.md and testing.md as described above.
  **Next executable: 397**. Parent394 stays open; model usefulness, technical
  question counts, conversational reporting and named-host/native-mobile adoption
  remain unverified for Tasks399/35. No deployment or hosted comparison performed.
