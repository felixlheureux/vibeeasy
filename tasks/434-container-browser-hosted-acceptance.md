# Task 434 — Accept Native Agent Verification and the Retained Dashboard Preview

**Status:** Queued — 2026-10-12. **Priority:** P0 acceptance. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [429](429-container-playwright-tooling.md) → [430](430-workspace-verification-images.md) → [431](431-local-browser-app-origin.md) → [432](432-agent-browser-tool-retirement.md) → [433](433-browser-run-retirement.md) → [436](436-active-workspace-preview-eligibility.md) → [437](437-explicit-development-process-start.md) → [438](438-active-only-preview-runtime.md) → [439](439-human-preview-start-operation.md) → [440](440-dashboard-preview-start-flow.md). **Also accepts:** [435](435-human-controlled-preview-plan.md). **Next:** [418](418-versioned-agent-guidance-context.md).
**Type:** Integrated acceptance/audit, not exploratory implementation.

## Task-size / engineering-quality gate

One integrated verdict on the implemented replacement, with two acceptance milestones. Reuse existing development deployment/preflight, native/cloud Project fixtures, supported-host protocol evidence and exact cleanup. Newly discovered independent defects route to the smallest owning follow-up; this task does not authorize a new browser engine, provider benchmark or broad rewrite.

**A/B — real path:** authenticated MCP workspace.exec → existing IDE/native admission → installed upstream Playwright/Chromium → current Working app → workspace.read_image → actual supported host image consumption. Independently exercise human dashboard/BFF/preview ingress/iframe/HMR. Reuse tests/cloud fixtures and existing compiled dashboard browser journeys; old Browser Run fixtures are no longer the replacement oracle.

**C — lifecycle:** finite commands retain source/lease/retirement coordination and unknown-outcome semantics. Verify native browser settlement and old-provider drain with exact resources, not empty process lists as proof of non-execution. Physical replacement is performed only where an existing owned fixture requires it; saved state and ephemeral verification files have different lifetimes.

**D — trust:** use disposable synthetic Projects and fixture users only. Never wake, reset, edit, checkpoint, release or delete the reported Spyro/Sonic Feet Maker incident Projects for this proof. Screenshot/script/page data stays out of telemetry, URLs and generic text archives. Cross-Project artifact access and preview access remain denied.

**E/F — environment:** record exact Platform/image/preview/guide/artifact revisions and current Cloudflare runtime. Use development, existing credentials/host access and current standard-2/budgets. No production infrastructure, new paid inference, arbitrary wait campaign or timeout tuning. Missing native/provider/host proof remains pending, not waived by historical399 or completed422/423 records.

**G — evidence:** actual SDK discovery → no browser tools; real native interaction/image → agent application proof; named ChatGPT/Claude session → actual image usability; human dashboard path → preview/HMR/auth retention; config/provider receipts → no remaining remote Browser Run dependency. Mock/image-shape checks are not host consumption.

## Goal / required context

Read AGENTS.md, docs/README.md, testing.md, debugging.md, resource-naming.md, agent-interface.md, local-development.md, parents428/435,429–433 and436–440 completion reports and TEMPLATE.md. Inspect current package scripts, deployed image/config provenance, cloud preflight/World/cleanup fixtures, MCP host acceptance and human Working-view browser journey. Capture exact commands and nonempty selectors before running.

## Locked acceptance cases

1. On the candidate development image, native Chromium through actual workspace.exec opens a current local Working page, performs a meaningful requested interaction and detects an intentional application failure in a synthetic fixture. It also produces a bounded image subsequently returned by430. A screenshot-only or build-only run is insufficient.
2. App authentication works locally with real Working D1, while its canonical human preview still signs in with scoped cookies. Use one other representative existing non-auth starter/application journey to cover the plain local path; retain existing starter-specific assertions without creating a new all-combinations matrix.
3. A named officially supported host consumes the actual MCP image, uses it in a visual observation and completes an ordinary native verification step without browser.open/inspect or manual installation. Record host/client/version where available. Distinguish protocol compatibility from observed behavior; record the other supported host as unverified unless actually exercised, and do not claim universal acceptance.
4. Human dashboard inspects an already-active synthetic workspace with no dev server and shows Available + Start preview. Entry, status refresh and availability transitions cause no app-start/navigation POST or iframe. One explicit click starts the managed app and opens the authenticated frame; repeat/concurrent clicks converge on one role, and later refresh/HMR preserves the same healthy frame. Also cover an app already running from explicit agent-local verification: the human still clicks and reuses that role. Missing/wrong-Project/human authorization remains rejected. Local script success does not substitute for external preview proof.
5. After a browser command ends or is canceled, no owned browser activity may overlap a subsequent completed source/checkpoint operation; uncertain settlement stays fenced under existing rules. Reuse focused deterministic/native fault evidence, not a deliberate cloud outage. Ephemeral screenshots/profiles are absent from durable source archives and production artifacts.
6. Current modern/legacy MCP discovery contains the replacement image primitive and no browser family; stale calls cannot execute it. Candidate runtime/deploy config has no required Browser Run binding. Carry433's precise known-session drain/DO migration evidence through rollout; preserve unresolved ownership instead of blindly deleting it.
7. Inactive compute disables human start and a direct/stale human API request cannot create, wake or hydrate it. Carry438's deterministic/native stop-between-observation/admission/launch and replacement-race evidence, plus one owned hosted inactive-before-click refusal: inspect generation/activity/source evidence rather than accepting a disabled button as proof. Stale preview HTTP/HMR requests remain non-waking. No blanket sleeps or repeated destructive cloud races. Default agent ensure activates/prepares without app startup; explicit local start still supports native verification. Unknown outcomes and source-continuity fences remain inspect-first.

## Acceptance playbook

### Milestone 1 — final candidate and matched development rollout

Run the required fresh deterministic gate once the candidate is credible; verify native/image/auth and436–440 lifecycle prerequisite evidence and migrate all affected retained cloud test drivers. Follow the existing release procedure for matching development Worker/image/config and new immutable starter artifact. Execute433's supported old-session drain/migration in the documented order with resource receipts. Do not overwrite existing customer sources or restart them just to upgrade an image.

### Milestone 2 — integrated agent/human proof and cleanup

Run the selected existing cloud/native journey and named supported-host image/action check, plus the explicit-start human iframe/HMR/auth and inactive-refusal path. Record actual checks, assertions, screenshot consumption and source/save/Live distinctions. Remove only fixture-owned runtime/browser/profile/artifact/provider resources, preserve safe first-failure evidence and inspect the final candidate/residues. Close parents428/435 and advance418 only for the evidence actually obtained.

## Failure/recovery / verification policy

Use debugging.md: first failing boundary, falsifiable hypothesis and smallest focused correction before rerunning a final gate. Do not repeatedly run all cloud tests to discover whether Chromium works;429 already owns the concrete native implementation proof. Missing real host access blocks that criterion, not something solved with a fabricated image acknowledgment. Unknown exec/checkpoint/close results are inspect-first; source-continuity fences are never reset for acceptance.

Verification: affected focused tests/native prerequisite evidence → fresh corepack pnpm check → exact matching development rollout → selected retained cloud and human preview journeys → named host proof. Current scripts/selectors, owned targets, counts, failures and cleanup must be recorded. No-tests-selected and skipped prerequisites are not passes.

## Documentation impact / acceptance criteria

Update task/parent/queue and active implemented docs with installed version/path, supported image/host evidence, ephemeral artifact lifetime, retained preview architecture and limits. No raw customer transcript/screenshots in telemetry or public completion evidence.

- [ ] Actual candidate native execution verifies meaningful app behavior and returns a real bounded image through MCP.
- [ ] App local authentication/current D1 and representative non-auth verification work without remote Browser Run.
- [ ] A named supported host demonstrably consumes the image and uses the replacement; other host claims match actual evidence.
- [ ] Human Available → click → app/frame works without a pre-running server; automatic starts, inactive wake/hydration and cross-Project/human-authority bypass are excluded with native and hosted evidence.
- [ ] Native lifecycle, source/checkpoint fences and ephemeral-artifact exclusions retain their actual proof.
- [ ] Old tools/provider dependency are retired with safe rollout/accounting; matching revisions, fresh gate and exact cleanup are recorded.

## Stop / completion report

Stop at an honest integrated verdict. Use TEMPLATE completion fields plus a compact evidence table: native/runtime, protocol, named host, human preview, provider retirement and unrun limitations. Follow-ups are scoped tasks; no opportunistic redesign or source incident recovery.
