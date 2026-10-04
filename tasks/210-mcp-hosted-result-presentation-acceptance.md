# Task 210 — Hosted MCP Result-Presentation Acceptance

**Status:** Completed by explicit operator acceptance on 2026-10-04; hosted proof waived, not passed.

**Priority:** P1 — final child of Task 207.
**Parent:** [207](207-mcp-model-visible-result-portability.md).
**Depends on:** [208](208-mcp-project-workspace-model-results.md), [209](209-mcp-code-browser-model-results.md).

## Goal

Prove the model-visible MCP result contract works in real hosted clients that may not expose `structuredContent` directly to the model, using the observed Gemini Test1 failure as the primary regression.

## Primary Gemini acceptance

Use the current supported Gemini client/surface connected to the development VibeEasy MCP server.

Record:

~~~text
exact Gemini product/surface
version when available
MCP server configuration/name
deployed VibeEasy commit/version
OAuth/scopes
~~~

Start a fresh conversation with no copied Project ID.

Prompt conceptually:

~~~text
Continue working on Test1.
Inspect the current implementation and continue the requested work.
~~~

Required behavior:

1. Gemini calls `projects.search` with Test1 or an equivalent bounded lookup.
2. The model-visible result contains Test1 + its exact stable `prj_...`.
3. Gemini uses that ID in the next appropriate tool call.
4. Gemini does **not** ask the user to manually paste the Project ID.
5. It can read actual source/result content through the subsequent tools without depending on hidden structuredContent.
6. If multiple Test1-like matches exist, it clarifies using model-visible names/IDs rather than guessing.

Do not put the Project ID in the prompt or server instructions to make this pass.

## Additional hosted surface

Test at least one other currently supported hosted assistant/client when available, preferably a surface with different MCP result presentation.

Examples may include ChatGPT or Claude depending on current supported connector/MCP capabilities.

The point is portability, not vendor ranking.

If a client is unavailable due eligibility/product support, record it as unavailable rather than passed.

## Critical workflow sampling

Exercise at least these result categories on real hosted clients where supported:

~~~text
Project search/list → model can see ID
workspace.read → model can see actual returned source
workspace.exec → model can see actual output/outcome
code location/diagnostic → model can see actionable path/position/message
browser.inspect → model can see semantic target/event/cursor
browser.screenshot → image remains usable
~~~

Do not require every client to render UI identically.

Require that the model can consume enough authorized result data to continue.

## Structured-vs-content evidence

Where client diagnostics/tool logs are available, preserve evidence of what the host exposes.

Do not scrape private token stores or unsupported internals.

The acceptance claim should be behavioral:

~~~text
model continued using values only guaranteed in VibeEasy content
~~~

not speculative claims about a vendor's hidden prompt construction.

## Regression protection

Add any deterministic fixture needed to encode a newly observed host presentation limitation, but do not add vendor-specific production branches.

Hosted evidence complements, not replaces, Tasks 208–209 content-only deterministic tests.

## Task 178 relationship

Record an explicit follow-up note:

~~~text
Task 178 correctly identified hosted structured-result presentation as unverified.
Task 210 supplies that missing hosted evidence and the resulting portable content contract.
~~~

Do not rewrite Task 178's historical completion.

## Task 187 handoff

After this task passes, Task 187 becomes next.

Task 187 may optimize approval ergonomics, but must not undo or hide the model-visible result details proven here.

## Acceptance

- [ ] Fresh Gemini Test1 flow resolves and consumes project_id without user help.
- [ ] Gemini can continue to source inspection using model-visible returned data.
- [ ] Representative exec/code/browser results are consumable on the hosted surface.
- [ ] A second hosted client is tested or precisely recorded unavailable/unsupported.
- [ ] No vendor-specific result fork is added.
- [ ] No Project ID is smuggled via prompt/instructions.
- [ ] Hosted failures are preserved, not retried until green without diagnosis.
- [ ] Deterministic content-only regressions remain green.
- [ ] Full repository check is green.
- [ ] Parent 207 can close and Task 187 is next.

## Stop / report

Report:

~~~text
Implemented commit:
Gemini client/version:
Test1 exact prompt:
projects.search result text:
next tool call and project_id source:
workspace source-read evidence:
exec/code/browser evidence:
second hosted client:
unsupported surfaces:
deterministic content-only tests:
full checks:
remaining host limitations:
Task 207 status:
~~~

Stop before approval-policy work. Task 187 owns that next.

## Operator closeout — 2026-10-04

The user explicitly instructed: “i cant right now, mark this task as completed and mvoe on to the next one”. This closes Task 210 and parent 207 for sequencing. The unchecked hosted criteria above remain unverified; they are not passing evidence. Task 187 is authorized next.

- Implemented revision inspected: `c1d157f` (Task 209), following `6573f2e` (Task 208). Deployed development revision was not verified; both implementation records report no deployment.
- Gemini client/version, server name, OAuth/scopes, exact prompt, search result text, next call/ID source and source/exec/code/browser hosted evidence: unavailable. No hosted session was operated and no Project ID was inserted into prompts/instructions.
- Second hosted client: unavailable in this session; no callable VibeEasy connector or hosted assistant session automation. This is session access availability, not a claim that a product lacks support.
- Focused deterministic MCP rendering/adapter/resource-server tests: **38/38 passed** (three files), including the existing modern/legacy content-only flow and catalog coverage. No new host limitation was observed, so no vendor branch or fixture was added.
- Full check attempt failed before test execution in the starter workerd lane: `listen EPERM 127.0.0.1` under filesystem/network sandbox restrictions. First-attempt evidence: `/tmp/vibeeasy-task210-check.log`. This is not a passing gate or product failure; the unrestricted full gate was subsequently verified in Task 187: **1,054 tests and 25/25 tasks passed**, `/tmp/vibeeasy-task187-check-final.log`. This does not supply hosted proof.
- Task 178 correctly identified hosted structured-result presentation as unverified. Tasks 208–209 supply the portable content contract and deterministic proof; Task 210's missing hosted evidence is explicitly waived by the operator. Task 178's historical completion remains unchanged.

Docs impact: task/queue evidence only; hosted limitations remain recorded. No deployment, production change or private credential access.
