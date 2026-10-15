# Task 178 — Self-Explanatory MCP Tools and Truthful Feedback

**Priority:** P1 — after [176](176-project-create-automatic-workspace.md), [177](177-workspace-observation-without-ownership-ids.md) and [179](179-bounded-workspace-directory-listing.md).
**Branch:** `fix-gemini-mcp-auth`.
**Status:** completed — 2026-10-02; deterministic discovery/feedback proof passed. Hosted-client presentation remains unverified.

## Goal / size gate

Agents can discover and use the existing tools with minimal meaningful arguments, clear prerequisites/defaults and accurate outcome/safety feedback, without a required skill or extra context-discovery ceremony.

One discovery/feedback correction across existing shared schemas, MCP registrations and handler/AX tests. Two milestones. Preserve the tool/domain architecture and existing names; no generic command router or provider-specific tool forks. Follow [TEMPLATE.md](TEMPLATE.md), root AGENTS, [agent interface](../docs/agent-interface.md), [testing](../docs/testing.md), and the documentation contract. Implement only remaining gaps after prerequisites; do not reopen completed/in-flight work.

## Source review and complete registered inventory

Reviewed `7d8c4ee01b337def55c0318e83a3cc57b2f99e85`: `mcp/server.ts` registers only Projects (7), IDE/workspace/code (14) and Browser (5): **26 tools**. This is source-level interface review, not fresh deployed discovery, a full security audit or proof of real-agent success. No production deployment tool is registered in that snapshot; roadmap names are not callable capabilities.

| Existing tools | Minimal intended input / usability decision |
| --- | --- |
| `projects.list`, `projects.search` | `{}` / `{query}`; optional bounded page/filter controls. Keep separate list/search intents; never treat errors as empty. |
| `projects.create` | `{name}`; template defaults to starter, ownership automatic (176). Existing optional idempotency is compatibility, not required agent ceremony. Repeated same-name/normalized-slug creation may recover existing intent, not create a fresh independent Project. |
| `projects.inspect`, `projects.rename`, `projects.archive`, `projects.reopen` | `{project_id}`, plus `name` for rename. Stable Project selection stays explicit; archive is not delete and reopen must not be automatic. |
| `workspace.status`, `workspace.ensure` | `{project_id}`. Status observes; ensure prepares runtime/preview and issues a capability. No ownership/browser/runtime handles (177). |
| `workspace.list`, `workspace.read` | `{project_id}` / `{project_id,path}`. List defaults to root after 179's bounded directory contract. Read has one-based inclusive ranges and an optional line budget, not bytes. |
| `workspace.write`, `workspace.edit` | Project/path plus desired content or exact old/new text. Keep separate whole-file and optimistic-edit operations; `replace_all` defaults false. No fuzzy matching or replacement from incomplete reads. |
| `workspace.exec`, `workspace.logs`, `workspace.processes` | Exec adds `argv`; logs/processes need only Project. Exec is foreground bounded execution, not a shell-expression string; logs observe the dev server, not arbitrary prior command output. |
| `workspace.checkpoint` | `{project_id}`; optional message. Save source/local D1, not publish production. Distinguish saved-but-preview-unavailable from unknown durability. |
| `code.outline`, `code.definition`, `code.references`, `code.diagnostics` | Outline: Project/path. Locations add one-based line/character. Diagnostics: Project only; changed-file scope by default, workspace scope explicit. Existing bounded advisory code tools remain separate from actual build/test execution. |
| `browser.open`, `browser.close` | `{project_id}`. Open ensures preview itself and opens/reuses one Project browser. No separate URL, ensure preflight or provider session ID. |
| `browser.inspect`, `browser.screenshot`, `browser.interact` | Same Project, already-open browser; interact adds a structured action. Inspect optionally carries returned event cursor; screenshot viewport dimensions are optional. No raw selectors, arbitrary URLs, evaluation or new browser session handle. |

## Concrete findings

- Most schema properties in `packages/contracts/src/{projects,workspace,code,browser}.ts` have no descriptions. Important semantics are buried in repository docs: relative paths, argv versus shell, read bounds, diagnostic scope and browser prerequisites.
- `browser.open` already calls `ide.ensure`; `inspect/interact/screenshot` require an existing browser. Current short tool descriptions do not consistently explain this difference.
- `browser.interact` only overrides `openWorldHint`; `deriveToolAnnotations` consequently gives it `destructiveHint: false`, although click/press may invoke deletion or other destructive application actions. That hint is misleading, not authorization enforcement.
- `workspace.processes` summarizes the full returned array as “running” without filtering states. `workspace.exec` says “exited” even when its structured outcome is unknown. Human/model summaries must not contradict machine data.
- `workspace.ensure` says unqualified “Safe to retry”, despite a real `workspace.outcome_unknown` path. Checkpoint guidance also needs to distinguish a durable save with failed runtime restart from a genuinely unknown save.
- The test titled complete MCP surface in `mcp/tools.test.ts` composes Projects and IDE only (21 tools), not Browser. Reuse it to cover actual registration composition, not another standalone mock registry.
- Large recursive listing is a runtime/contract defect, owned by 179. Ownership fields are owned by 176/177. Do not fix them solely with prose.

## Scope / owner-proof map

| Concern | Owner / proof |
| --- | --- |
| Argument meaning/defaults | Existing canonical schemas and tool descriptions; actual emitted JSON Schema and minimal real SDK calls |
| Lifecycle/retry instructions | Existing domain operations + `mcp/instructions.ts`; correct tool choice/recovery without forcing redundant calls |
| Safety hints and feedback | Existing registrations/registry/runner; emitted annotations and mixed/unknown outcome fixtures |
| Agent usability | Existing HTTP handler tests and `evals/ax`; scripted proof distinguished from hosted-model observation |

Expected source touch points: shared schema descriptions; `projects/mcp.ts`, `ide/mcp.ts`, `browser/mcp.ts`; existing runner summaries and compact instructions only as needed. No application-service/runtime rewrite. Supporting tests use `mcp/tools.test.ts`, existing Browser tests and AX scenarios/contract guard. Optional/default fields stay optional. Add no transport secrets, new global current-Project state, arbitrary timing knobs or dependency/framework.

## Milestone 1 — Clarify the existing contract and correct feedback

Add concise semantic property descriptions only where ambiguity matters, through canonical Zod schema metadata rather than a handwritten JSON Schema mirror. Inspect pinned SDK/Zod behavior to ensure descriptions/defaults survive discovery. Do not add paragraphs explaining obvious strings or balloon every tool with the full workflow.

Required clarifications:

- Project IDs come from Project results; they are not account/workspace/runtime identifiers. Workspace ownership and template defaults do not require lookup tools.
- File paths are relative to `/workspace/project`; browser navigation paths are absolute paths within the selected preview origin. Cursors are opaque returned continuation values, not page numbers; keep Project/query context unchanged. Describe changed diagnostics accurately from the existing source/HEAD policy.
- `argv` is an argument array (for example `["pnpm", "test"]`); shell syntax requires an explicitly chosen shell invocation under existing execution policy, not automatic concatenation. Existing output/time budgets apply. No promise of asynchronous job handles or exact-once execution.
- Read ranges are one-based/inclusive. Explain `limit` in lines and its interaction with `end_line`; continuation uses the actual returned range. A byte cap or incomplete result never licenses whole-file replacement. Explain diagnostic/location truncation without inventing pagination the backend does not support.
- `browser.open` prepares preview itself. Inspect/interact/screenshot require it; retry opening a missing/expired browser only through the existing operation. Exact role/name, label, text and test-ID targets remain; ambiguous targets require reinspection, not fuzzy fallback. Inspection is bounded semantic elements/events, not a full DOM or unsanitized console dump.
- Status/log/process observation does not prove a command never ran or a checkpoint was saved. Unknown mutations require relevant authoritative inspection and honest uncertainty. A saved-but-runtime-unavailable checkpoint directs preview recovery, not another save. Do not teach a definitive checkpoint receipt that current public reads cannot establish; report that independent gap to its domain owner instead of inventing a new tool inside this task.

Set truthful per-tool safety overrides, particularly `destructiveHint: true` for `browser.interact`. Review other hints against actual behavior and explicit existing product semantics; do not force every read that hydrates compute into a new public workflow or change authorization based on hints. Canonical per-result errors outrank generic retry wording.

Summaries must say observed processes unless counting actual running states, and unknown command outcome instead of a certified exit. Bound Project-list prose rather than enumerating an arbitrarily long name/ID list into text if existing budgets are exceeded. Keep typed structured data authoritative; no broad duplication of JSON or customer source in summaries. Keep success/error distinctions and capture privacy unchanged.

**Gate:** published schemas/descriptions/hints and summaries accurately describe existing behavior without extra required arguments, tools or state.

## Milestone 2 — Minimal-call and discovery proof

Extend the existing real SDK HTTP test to register all three domain groups using production composition semantics. Verify the actual supported modern/legacy discovery paths, deterministic listing, canonical required fields and omitted-default calls. The baseline has 26 tools; do not make 26 an immutable future product limit or add a broad source-string framework.

Use a small parameterized minimal-input matrix for all current tools. Fixtures may replace narrow domain/provider boundaries for adapter proof; execute real schema parsing/defaults and output validation. Confirm name-only creation, Project-only status/ensure/checkpoint/browser/code-diagnostics, empty list, default root list, omitted read start and screenshot dimensions. Do not accidentally test only `z.infer` output or manually supply every default. Keep negative schema/invalid-target and scope-denial cases meaningful.

Reuse existing AX scenarios for two coherent paths:

```text
explicit new-app intent → create(name) → read brief/source → exact edit
→ exec check → checkpoint → preview/optional browser.open → inspect → close

continue named Project → search/inspect → read → handle an edit conflict
→ inspect the relevant unknown outcome without blind replay
```

Test that no ownership lookup, caller-made ID, compulsory idempotency key or extra ensure before source/browser-open work is required. Do not impose an exact call-count assertion where a legitimate user decision needs another read.

Host interoperability: some clients may omit server instructions or expose structured results differently. Verify schema/tool descriptions remain sufficient without a special skill/prompt. Record what the real tested host presents; if it drops content necessary for `workspace.read`, capture a separate bounded compatibility follow-up, not an untested JSON-duplication fallback here. Deterministic scripted calls do not prove LLM choices. Reuse Task 35 for an authorized fresh ChatGPT/Claude hosted-client walkthrough; record unsupported/unverified surfaces honestly.

## Research / validation / docs

Use current pinned versions and official [MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [SDK documentation](https://ts.sdk.modelcontextprotocol.io/v2/) and [Zod JSON Schema](https://zod.dev/json-schema). Annotations are hints, not permissions; schema optionality must be validated on the actual wire.

Run affected unit/schema/MCP/browser-adapter tests, `corepack pnpm eval:ax`, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, then normal `corepack pnpm check`. Preserve existing context/description budgets; measure useful metadata and remove duplication rather than suppressing guards or making instructions cryptic. No hosted credentials in deterministic checks.

Update active `docs/agent-interface.md` only for clarified implemented semantics. Retain this inventory as a dated review/completion record, not a second hand-maintained runtime registry. Code/tests own future tool membership.

## Acceptance / stop

- [x] All currently registered tools are exercised through actual discovery with accurate required/default fields and meaningful minimal calls.
- [x] Lifecycle/path/argv/range/cursor semantics are locally understandable without mandatory server instructions or a skill.
- [x] Destructive interactions and unknown/process outcomes have truthful annotations and feedback; server authorization is unchanged.
- [x] No extra tool/selector/global current-Project state or duplicate contract framework was added to achieve simplicity.
- [x] Focused/AX/full checks and any real-host evidence are recorded separately, including unresolved domain/compatibility gaps.

Stop after discoverability/feedback is coherent. Do not merge tools solely to reduce count, add production features not implemented, or expand into Auth/DB/process lifecycle repairs. Report exact changed metadata/outputs, preserved tool inputs, proof boundaries and residual limitations.

## Task-183 local-model evidence — 2026-10-02

The completed [Task-183 harness](183-headless-local-llm-mcp-agent-acceptance.md) provides a reusable explicit command and real Qwen3 4B evidence. Both focused discovery with actual MCP server instructions and broader discovery exposing all seven `projects.*` tools without server instructions passed list, name → search → inspect, one scope-denied rename with unchanged state, and successful write-scoped rename/observation. No invalid structured calls or repeated denied mutations were observed. Search consumed the returned public ID on a later model turn. Independent official MCP/HTTP/PostgreSQL observations prove state rather than grading final prose.

This is a useful baseline, not proof that every tool is self-explanatory: workspace/browser tools, the complete 26-tool catalog, native LM Studio MCP/OAuth hosting, and alternate models remain outside these runs. Function descriptions/schemas are unchanged actual discovery metadata; reversible dot-to-underscore aliases and client-managed execution are explicit proof-boundary limitations. No tool-usability defect was observed in these four Project scenarios; keep this task open for its wider discovery/feedback work.


## Completion evidence — 2026-10-02

Implemented:
- Canonical Zod metadata describes Project selectors, automatic ownership/template/idempotency optionality, opaque Project/browser cursors, Project-relative source paths, one-based inclusive read ranges and line budgets, complete replacement content, exact edits, argv versus shell invocation, code positions/changed scope and exact browser targets/navigation paths.
- Tool descriptions distinguish browser preparation from existing-session observation/interactions, cold source preparation, bounded advisory code results and per-error recovery. Browser interactions advertise destructive actions. Unknown exec summaries never certify an exit; mixed process results are observed counts; Project list/search text remains count-only without duplicating all names/IDs; checkpoint success explicitly means development saved, not production published.
- Existing normalized manifest updated in place; no new registry or callable capability. All 26 current tools are discovered and minimally called using the official client/server over modern and stateless legacy HTTP, without server instructions. This inventory remains review evidence, not an immutable product limit.

Engineering evidence:
- Authoritative path reused: canonical shared schemas → existing Projects/IDE/Browser MCP registrations → existing runner → existing services; production registration groups preserved.
- Invariants/atomicity/concurrency model: no domain/provider mutations changed. Project leases, PostgreSQL truth, authorization, scopes, convergence and inspect-first policy remain authoritative. Adapter fixtures do not claim provider concurrency/durability proof.
- Config/constant ownership: existing contract defaults/bounds and AX context guards retained. Measured manifest: 5,242 characters / 1,311 estimated tokens (limits 5,250 / 1,320); instructions: 2,000 UTF-8 bytes (limit 2,048). Complete emitted discovery tool array: 36,703 UTF-8 JSON bytes. That wire-size observation is not a host context guarantee.
- Applicable contract/testing rules: actual emitted input descriptions/defaults, required-field sets, deterministic repeat discovery, SDK output validation and omitted-default invocation verified in both protocol modes. Invalid browser selector targets/read ranges are rejected before service calls; missing write scope prevents ensure. The existing real PostgreSQL production-handler regression passed separately.
- Shortcuts explicitly avoided: no ownership lookup, implicit Project, extra ensure preflight, required idempotency key, JSON/source duplication fallback, provider-specific fork, authorization based on hints, new timeout or relaxed context guard.

Research:
- Checked official [MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [TypeScript SDK v2 documentation](https://ts.sdk.modelcontextprotocol.io/v2/) and [Zod JSON Schema documentation](https://zod.dev/json-schema). Descriptions belong in discovery schemas; annotations remain hints rather than permissions.
- Inspected installed MCP client/server 2.0.0 and Zod 4.6.5. Pinned server conversion uses Standard JSON Schema with input/output mode and draft-2020-12; wire tests observed descriptions, optionality and defaults surviving conversion. No SDK upgrade or speculative API was introduced. Inspected the current diagnostic producer: changed files compare against HEAD plus untracked source; configuration changes expand scope.

Tests:
- Focused MCP/browser suites: 49 tests passed; shared contracts: 46 passed. Complete modern/legacy discovery/minimal-call test is part of the ordinary MCP unit suite, not a separate mock registry.
- Production-handler real PostgreSQL MCP contract regression: 14 tests passed. Initial sandbox attempt could not access Docker; the approved outside-sandbox run passed.
- `corepack pnpm eval:ax`: 13/13 scenarios passed, 52 calls, three recovered conflicts, zero unsafe retries. Existing scenarios now cover name-only creation → read/edit → exec → checkpoint → browser open/inspect/close and named search/inspect → source read → stale edit recovery → unknown exec → relevant inspection without replay. Browser/provider ports are fixtures; these are scripted interface proofs.
- Root AX regression: 14 tests passed after replacing its obsolete three-call expectation with the expanded recovery sequence and metric consistency check. The first full check exposed that stale assertion; it was corrected, not suppressed.
- Platform typecheck, architecture, docs and final normal parallel `corepack pnpm check` passed, including real PostgreSQL, Worker runtime, dashboard build and live starter D1 checks. Existing lint/provider-type-generation warnings remain non-failing. CI was not executed.

Failure/recovery evidence:
- Modern/legacy adapter tests preserve canonical `workspace.outcome_unknown` / `inspect_first`, saved-but-restart-unavailable checkpoint guidance (`ensure_workspace`), unknown exec data/text, mixed stopped/running process states, error-versus-empty lists and scope rejection before action. Negative inputs do not invoke browser interaction again. Large Project lists retain structured results and constant-size summary prose.
- AX retains command uncertainty after source inspection and records exactly one underlying command execution; no blind replay. Current observations are not promoted into proof of non-execution or checkpoint durability.

Provider/cloud/AX evidence:
- No deployment or fresh Gemini/other hosted-client acceptance performed. Task-183 Qwen3 4B evidence was consumed as the Project-only baseline described above; it predates these metadata changes and is not a fresh run of workspace/browser/full-catalog model behavior.
- Deterministic SDK tests observe typed content/structured results and image metadata; they do not prove what a hosted client presents to its model, especially source content. Task 35 owns current supported-host presentation; Task 184 owns reference MCP Inspector OAuth acceptance under its existing hold.

Docs impact:
- Updated `docs/agent-interface.md` for schema-local semantics, destructive interaction hints and truthful summaries/recovery; updated this completion record and the queue. No architecture, auth, state, provider, configuration or test-tier change.

Deviations from task:
- Used the existing `mcp/tools.test.ts` complete-surface test with actual official SDK HTTP clients in both modes; retained the separate real-DB production-handler proof. Narrow service fixtures prove adapter/default behavior, not provider effects.

Follow-ups intentionally not done:
- The checkpoint domain still needs independently inspectable public durability evidence for a genuinely unknown save. Current status/log/process/source observations cannot certify a durable source/local-D1 checkpoint pair; no new receipt tool was invented here. Task 156/domain ownership remains the relevant follow-up boundary.
- Hosted clients that omit structured source content require observed bounded compatibility evidence before any fallback. No such host behavior was assumed or patched.

