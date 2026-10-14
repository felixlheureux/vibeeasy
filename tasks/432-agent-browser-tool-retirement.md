# Task 432 — Move the MCP Verification Workflow to Native Playwright

**Status:** Complete locally — 2026-10-13. **Priority:** P0. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [431](431-local-browser-app-origin.md). **Next:** [433](433-browser-run-retirement.md).

## Task-size gate

One outcome: MCP discovery and all current agent instructions expose a usable native verification workflow instead of the old browser tool family. Three coupled owners: MCP registration/catalog, canonical guide/description consumers and agent protocol/evaluation fixtures. Two milestones, one public tool-retirement compatibility model. Provider lifecycle deletion is separate433.

## Engineering-quality gate

**A/B — path:** apps/platform/src/mcp/server.ts and current composition → browser/mcp.ts registration → shared tool manifest/discovery → mcp/instructions.ts, skills/build-with-vibeeasy/SKILL.md and existing dashboard handoff copy. Reuse workspace.exec, workspace.ensure and430 image transport. No new browser.run/evaluate/inspect API, command interpreter or persistent session abstraction.

**C — cutover:** remove old tool registrations from modern and legacy discovery/calls coherently. A stale client gets a truthful unsupported-tool response and refresh guidance, never a hidden Browser Run fallback. Pre-cutover in-flight work must settle under its original rules; remaining provider resources are handled by433 before final rollout. Do not launch native and remote browsers for one agent request.

**D — trust:** native browser scripts retain exec's DEVELOPMENT_WRITE/open-world consequences and inspect-first errors. Do not copy old origin-confinement/read-only annotations onto arbitrary scripts. Source/DOM/console/image content is untrusted, and application tests can write Working data. No preview credentials/URLs or new approvals disguised as script input.

**E — external:** exact current MCP SDK owns discovery/error behavior; use real protocol calls, not hard-coded tool counts. Standard Playwright local use is proven by429–431; ChatGPT/Claude image rendering remains434 evidence. No assumption that cached client catalogs disappear automatically.

**F — constants:** reuse existing model-text/guide budgets and image/exec limits. No new TTL, polling task handle, timeout or synthetic global browser quota for finite exec commands.

**G — proof:** actual tools/list and tools/call → all five browser tools absent/uncallable; existing exec+image rendering → replacement is executable and visible; authored guide/SDK fixtures → correct current names and error branches. If dashboard prompt copy changes, preserve existing shared components and rendered layout; no UI redesign.

## Goal / required context

Read AGENTS.md, docs/README.md, agent-interface.md, code-architecture.md, testing.md, debugging.md, parent428,429–431 completion reports, queued420/421 and TEMPLATE.md. Inspect apps/platform/src/browser/mcp.ts, MCP composition/instructions/manifest, actual registry/result catalog tests, skills/build-with-vibeeasy/SKILL.md, evals/ax and tests/llm-mcp consumers, plus the existing getting-started/project prompt builders.

## Locked scope

Remove MCP browser.open, browser.inspect, browser.interact, browser.screenshot and browser.close. Agents do not receive preview navigation URLs. Retain workspace.ensure and existing non-waking status/process/log inspection; no mandatory ensure before source reads and no external-preview availability gate for local scripts. The subsequent [retired preview scope](505-hosted-preview-removal-plan.md) separates ordinary workspace preparation from explicit start_development_process intent for local testing; migrate the current workflow at that boundary. [retired preview scope](505-hosted-preview-removal-plan.md) makes dashboard preview startup a human click on an already-active workspace, never workspace wake authority.

The supported workflow is: inspect existing source/instructions → edit → run source checks → establish managed runtime readiness if needed → execute a focused standard Playwright script against local origin → read its generated image through430 → report actual evidence → checkpoint/release only under existing authority. Await real pending calls; inspect returned unknown outcomes; stop at source-recovery fences. A build, screenshot or zero exit alone must not be presented as proof of unexercised features.

Use per-run listeners before navigation, assertions, concise stdout failures and finally cleanup in examples. No retained remote event cursor/history, permanent browser process, fake command job ID or arbitrary sleeps. Source conventions/tests belong to the Project; shared image invocation instructions have one canonical owner. Apply any published template guide changes through normal immutable artifact versioning, not in-place replacement.

Required Playwright example and image retrieval must work without the user's local terminal, without manually installing a host Skill, and without per-Project browser downloads. Do not invent a generic artifact listing tool.

## Implementation playbook

### Milestone 1 — coherent tool inventory cutover

Remove the five registrations and MCP-only glue/exports, update actual tool manifest/discovery/contract consumers and stale-client behavior. Keep any runtime/schema still needed by the temporarily retained internal/REST path until433. Prove unauthorized/invalid replacement calls still pass through existing service admission. Do not remove dashboard preview URL issuance, runtime startup or readiness fields merely because they mention preview.

### Milestone 2 — current guidance and executable agent fixtures

Migrate the canonical Skill/server/tool descriptions, handoff text and active protocol/AX examples to native Playwright + image reading. Remove old browser calls from executable agent workflows; preserve their behavioral assertions through the replacement, not skipped tests. Use429–431's actual command/origin/path contracts. Align queued418–421 action inventory/guidance wording with the cutover without implementing their separate mandatory-guide feature.

## Failure/recovery / verification

Stale tools → absent/unsupported with current catalog refresh, no hidden execution. Missing ephemeral image → capture/view unverified, not a claimed visual pass. Returned exec unknown → inspect-first, no automatic browser script replay. Current Working source inaccessible → operator boundary, not new Project or remote fallback.

Run focused modern/legacy SDK discovery/calls, relevant guide/AX and retained error-envelope cases, current exec/image contract tests, affected typecheck/copy checks, architecture/docs and fresh corepack pnpm check. Use scripted scenarios for deterministic ordering only;434 owns actual supported-host image/interaction proof.

## Documentation impact / acceptance criteria

Update agent-interface, canonical Skill/instructions and current agent-facing handoffs together; architecture docs describe the temporary internal provider remainder honestly until433. Historical completed tasks are unchanged.

- [x] All five browser tools are absent from current MCP discovery and cannot execute through stale calls.
- [x] Existing exec, managed startup and image reading form the documented usable replacement with exact current command/path/origin contracts.
- [x] Guide/examples consume actual assertions and images, preserve unknown/fenced semantics and never require routine human tool-order coaching.
- [x] No hidden remote fallback, new browser-session API or untruthful exec/read-only annotation remains in the agent workflow.
- [x] Dashboard Working preview, authorization/HMR and human handoff remain available; source/saved/Live evidence stays distinct.
- [x] Protocol/guide/affected tests and fresh deterministic gate pass; real-host compatibility is left explicitly to434.

## Stop / completion report

Stop at MCP and agent-guidance cutover. Report TEMPLATE fields, before/after tool inventory, actual example result/image contract, stale-client behavior, retained provider resources for433 and hosted evidence still pending.

## Implementation notes — 2026-10-13

Authoritative path: authenticated MCP composition → shared registry/runner →
existing Project/IDE/deployment services. Remove only the BrowserService MCP
composition and registrations; REST/session/provider ownership remains433.
PostgreSQL and Project coordination remain unchanged. Already-admitted requests
retain their existing settlement; stale browser calls are unsupported in SDK
routing, never mapped to a new native command. Exec stays DEVELOPMENT_WRITE,
open-world/non-idempotent/inspect-first; image read remains non-waking. Source,
DOM, output and images are untrusted. Existing output/image/guide limits apply.
Docs impact: agent-interface, architecture, code-architecture, testing and
local-development; canonical Skill and queued guidance inventory align.

Research: official MCP tools specification and TypeScript SDK releases, pinned
server/client2.0.0 and actual modern/legacy HTTP discovery/calls; SDK owns unknown
method/tool errors. Official Playwright library API checked against image-owned
1.63.0 with Chromium-only/no-shell install from429: use channel:'chromium', not
its absent default headless shell. No dependency upgrade or browser download.

First focused failure: protocol32 tests,30 passed; new description omitted the
expected Playwright spelling. AX26 tests,20 passed; ensure reached the existing
activity hook absent from the scripted fixture and instructions exceeded2048B.
These are fixture/guidance drift, not provider failures. Added the narrow existing
activity capability to AX, compacted current guidance and kept all budgets. Catalog
budget inspection rejected oversized example variants before native execution;
compact example remains standard upstream code, not a new execution API.

Next expensive experiment: execute the exact advertised example in the existing
offline native foundation fixture against a synthetic port5173 interaction, read
and decode its PNG, and prove finite Chromium/exact directory cleanup. Scripted
fixtures cannot prove library resolution/browser channel/image bytes. Select only
the new discovered-example case; no image build needed because image inputs did
not change. Disposable local native compute only; existing receipt-owned harness
removes its containers/tag. No hosted/customer target, checkpoint or deployment.

Native exact example passed1/1 (four existing Playwright cases intentionally
unselected),18.31s test/25.04s harness; image
sha256:d94621068989be5eda72bb7548959f4dc3bb9eda4c103dae1358691fdd07f274.
Real640×480 PNG decoded and browser/run cleanup passed; all3 owned creations
removed, zero residue. Sandbox initially denied Docker access before test startup;
rerun used authorized local-runtime access. No product or clock change.

Protocol32/32, AX26/26, contracts63/63 and real PostgreSQL MCP21/21 passed.
Architecture found an example-data false positive: its regex classified Node import
text inside the pure script string as executable contracts dependencies. Use the
existing AST import/export traversal for contracts, retaining rejection of actual
static imports, re-exports and dynamic Node/provider dependencies. Added paired
negative/positive regressions; no boundary allowance or rule suppression.

Clean candidate focused regression: protocol32/32, AX26/26, architecture47/47,
contracts63/63 and real PostgreSQL MCP21/21 passed. AX corpus19/19, zero unsafe
retries. Platform/tooling/cloud/LLM TypeScript checks passed; architecture/docs and
whitespace passed. Catalog29 tools,7644 characters/1911 estimated tokens; server
instructions2038B, within unchanged7650/1920/2048 ceilings. Dashboard handoff
builders already request verification generically and have no removed tool names;
no UI/prompt layout change is required. Published template artifacts are unchanged.

Final expensive acceptance question: does the clean integrated cutover preserve
all deterministic repository contracts? Focused tests cannot certify every
transport/runtime/template consumer. Run fresh `corepack pnpm check --force
--summarize` once against baseline a2e4da9cdcd12827370dd752bdaeae2e1f5c828f plus
this diff, after native/PG cleanup. Local Docker/Workers/PostgreSQL only; no provider
credentials, hosted/customer mutation or deployment. Existing fixture owners must
settle/remove owned processes/containers. Retain ordinary Turbo summary, remove
exact task-owned temporary gate log after bounded outcome evidence is recorded.
Hosted image/interaction/HMR/host-rendering execution remains explicitly434.

First fresh full gate failed27/30 scheduled, zero cached,4m47.92s; summary
`.turbo/runs/3Ke6FFHQtOkXKmek5WzwpkOIMtJ.json`. Integration509 passed/1 failed:
`mcp-instructions.integration.test.ts:222` measures JSON discovery overhead plus
instruction text and observed2063B against its unchanged strict2048B delta ceiling.
The plain2038B text passed, so focused text-only checks did not establish that
wire bound. No tool-count mismatch occurred (the initial commentary diagnosis was
corrected). Hypothesis: repeated fixed image-root text consumes unnecessary wire
budget; full root remains in exec/read_image discovery and the canonical Skill.
Remove that repetition from cross-tool instructions; retain every workflow/retry/
fence/authority concept and all ceilings. Smallest next experiment: unchanged
real PostgreSQL instructions/discovery fixture plus AX/contract regression.
Falsified if wire delta still reaches2048 or required concepts disappear. Native
script/image/runtime inputs are unchanged; no native rerun/build/reset is needed.
All first-gate tasks settled; no second gate before focused correction passes.

Unchanged real PostgreSQL instructions/discovery regression passed4/4, including
strict serialized2048B delta. Canonical instruction text is now2006B; catalog
remains7644 characters/1911 tokens. All required concepts and full path/command
examples remain in their owning discovery/Skill content. This focused result
supports one second fresh full gate on the corrected final candidate, with the
same acceptance question/local target/owned cleanup plan; no cloud/native/input
or timeout change. First failure remains preserved above.

## Completion report

Implemented:
- Removed five MCP browser registrations, composition and MCP-only module. Current
  inventory34 →29; retained REST/provider/session/observer/quota resources belong433.
- Shared standard Playwright example in exec discovery, canonical Skill/current
  instructions and migrated protocol/AX/cloud consumers. Dashboard handoff copy
  already requests verification without tool names; no UI or template artifact edit.

Engineering evidence:
- Authoritative path reused: authenticated SDK handler → shared registry/runner →
  existing Project/IDE/deployment services; exec/image retain service admission.
- Invariants/atomicity/concurrency: no new state, lease, job or session API. Existing
  admitted request settlement is unchanged; stale calls cannot invoke preparation,
  exec, image reading or remote fallback. Arbitrary scripts remain write/open-world/
  non-idempotent/inspect-first. Local tests do not gate on external preview status.
- Config/constant ownership: existing execution/image/guide/catalog budgets unchanged;
  one browser finite script, exact library/local origin/verification root. No TTL,
  timeout, instance, infrastructure or provider configuration change.
- Applicable contract/developer proof: actual modern/legacy discovery/calls and
  content-only outputs, real PostgreSQL admission/discovery, actual native script
  and PNG decode, syntax-aware cross-runtime dependency checks. Literal examples
  are data; real Node/static/export/dynamic dependencies remain rejected.
- Shortcuts avoided: no hidden browser fallback, alternate exec, fake job handle,
  host Skill requirement, browser download, origin-confined/read-only exec claim,
  source upgrade, remote session migration or in-place immutable artifact change.

Research:
- Official [MCP tools specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
  and [SDK releases](https://github.com/modelcontextprotocol/typescript-sdk/releases),
  pinned client/server2.0.0 and actual protocol behavior: SDK owns discovery and
  unsupported stale-call errors; VibeEasy supplies current refresh guidance.
- Official [Playwright library API](https://playwright.dev/docs/library), pinned
  image-owned1.63.0/429 install inputs: use full Chromium channel with the existing
  no-shell image. Exact advertised script executed, rather than copying assumptions.

Tests:
- Focused protocol32/32, request-lifecycle7/7, AX26/26, architecture47/47 and
  contracts63/63 passed. Scripted AX corpus19/19, zero unsafe retries.
- Real PostgreSQL MCP21/21 and instructions/discovery4/4 passed; fresh full gate
  also passed the complete integration lane. Invalid image paths, missing images,
  scopes, source/unknown envelopes and truthful image/exec metadata remain covered.
- Exact native example1/1 passed; four existing Playwright cases deliberately
  unselected. Real640×480 PNG decoded, Chromium stopped and exact run removed.
  All3 owned container creations cleaned; no image build/deployment required.
- Final `corepack pnpm check --force --summarize`:32/32, zero cached,5m53.681s;
  `.turbo/runs/3Ke7GwC2lgujz6uKCpscnsue0Do.json`.
- Plain instructions2006B; canonical catalog7644 characters/1911 tokens. Actual
  serialized discovery delta remains below its unchanged strict2048B ceiling.
  Earlier focused/full failures are retained above, never counted as passes.

Failure/recovery evidence:
- All five stale tool calls reject through actual modern/legacy SDK HTTP routing
  with no IDE preparation/exec/image effect. No remote service exists in MCP composition.
- Unknown native verification observes processes before any replay; no image or
  checkpoint success claim. Missing ephemeral image leaves visual work unverified,
  performs exact owned cleanup and creates no checkpoint. Existing source fences,
  command unknown metadata and completed-save error distinction remain unchanged.
- Shared examples/Skill await pending calls, inspect returned unknown outcomes and
  stop at source-recovery fences. Scripted behavior is not model comprehension proof.

Provider/cloud/AX evidence:
- Offline local native workerd/Docker executed the exact standard script against
  a synthetic local app. Existing amd64/arm64 and harness privilege limits apply.
- Cloud browser-loop/readiness fixtures migrated while preserving HMR, interaction,
  application failure/recovery, untrusted text, private navigation and actual PNG
  assertions. Persistent remote cursor/session/quota assertions intentionally retire
  from the agent workflow; provider/REST tests remain433's owner. Those migrated
  cloud fixtures were typechecked, not executed or called hosted passes.
- No rollout, hosted/customer mutation, Browser Run acquisition or inference test.
  Task434 owns matching native/auth/image, human iframe/HMR/security and named-host
  image consumption. Task437 owns explicit process startup separation.

Docs impact: updated agent-interface, architecture, code-architecture, testing and
local-development for the implemented MCP cutover and honest REST/provider remainder;
canonical Skill/current instructions, novice rubric and queued418–421 inventory align.

Deviations from task: corrected the architecture check's example-string false
positive using existing AST traversal plus real dependency rejection regressions;
no dependency boundary is relaxed. The first full gate required further instruction
compaction for serialized discovery overhead, without increasing any limit.

Follow-ups intentionally not done:433–434/436–440 and mandatory-guide418–421.
Parent428 stays open; queued next executable is433. Existing source/template/preview
and release behavior remains under its current owners.

Debug residues: removed exact task-owned temporary instruction/gate logs after
preserving bounded failure/results. Native and PostgreSQL fixtures settled under
existing owners. Ordinary Turbo summaries, pre-existing developer image and normal
ignored generated caches are intentionally retained. No temporary instrumentation,
trace, profile, screenshot, bypass or unresolved owned provider resource remains.
Tracked/untracked diff reviewed; final post-cleanup focused/docs checks follow.

Final post-cleanup verification: architecture/AX73/73 and docs/whitespace checks
passed after removing temporary logs and updating completion/queue records. Final
worktree contains only intentional implementation, tests, guide and docs changes;
no unresolved task-owned debug residue.
