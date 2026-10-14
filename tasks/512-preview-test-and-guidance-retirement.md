# Task 512 — Retire preview fixtures and reconcile the supported workflow

**Status:** Complete locally, 2026-10-14. Hosted rollout remains with 513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 511. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Remove preview-only verification and instructions without losing proof of retained product behavior.

## Why now / dependency

Cloud golden, recovery and lifecycle fixtures use DashboardPreview/PreviewBrowser alongside real source/auth/release assertions. Deleting whole tests or keeping a hidden proxy just to run them would both violate the request. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/testing.md; docs/agent-interface.md; docs/local-development.md; docs/debugging.md; docs/README.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- tests/cloud/{browser,dashboard-preview,fixtures}.ts and actual consumers — remove test-runner access to hosted development apps.
- tests/cloud/{control-panel-preview,preview-hmr,preview-private-boundary}.cloud.test.ts; tests/local/working-app-{embedding,hmr}.ts — classify exclusive versus mixed assertions.
- tests/cloud/native-app-auth.ts, container-verification and browser-loop journeys — retained in-container verification owners.
- apps/platform/src/mcp/{instructions,model-text}.ts; skills/build-with-vibeeasy/SKILL.md; template AGENTS/README; dashboard handoff prompts.
- AGENTS.md and active docs/feature-only historical task instructions — reconcile implemented preview removal, with 434's retained evidence preserved.

**Known-good pattern:** Reuse finite workspace.exec Playwright and workspace.read_image for application verification; use existing production.inspect/release journeys for human review. Reuse current fixture receipts and assertion ledgers.

## Engineering-quality gate and proof obligations

- Assertion ownership → old file/title/assertion to retained native/source/auth/release owner or explicit feature removal → no unexplained skipped tests.
- Harness lifetime → runner browser versus container Chromium → no browser-process sharing across those boundaries.
- Source safety → unchanged recovery/reset counts and real durable-source/DB assertions → no customer fixture resets or silent loss.
- Instructions → actual tool discovery and copied dashboard/Skill prompt → no fake preview URL or mandatory browser success before save.
- Docs → implemented code owners → delete obsolete dedicated feature instructions, repair links, keep unrelated failure/cleanup evidence truthful.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete hosted-preview helper/fixture code and tests whose sole product contract is removed. Move retained rendering/interaction/local HMR/auth/source/recovery assertions to existing native browser or Live owners with exact case mapping.
- Local agent verification stays on demand; no mandatory Chromium run for every edit/save. Platform acceptance may verify it. Keep image tooling and native App auth; do not reinstall a second browser.
- Preserve cold/replacement repetitions, independent identities and genuine source/DB/release coverage for retained features. Their later deliberate redesign under 471/493 is separate. No .skip, empty selector pass, reduced default suite or test retry.
- Human review instructions say confirmed Live release. Source saved, local check passed, release queued and Live are separate facts; autosave is not advertised before 471 implements it.
- Delete dedicated obsolete preview docs/plans/history when their owning implementation is fully removed, including superseded 435/436–440 feature-only instructions and old private/full-size viewer guidance. Preserve mixed unresolved evidence/owned cleanup from 428/434 and historical records that still support retained obligations; move only concise necessary facts to the current owner, never create a legacy feature archive.
- Update objective architecture/config/docs checkers for the new supported model; do not merely exempt preview paths or preserve empty packages to satisfy old checks.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

One migration of preview-dependent verification/guidance to retained product owners. No new test framework, performance optimization or product browser API. 340 is canceled by this plan; 339 later inventories the actual post-removal suite.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Verify pinned Playwright navigation/assertions and MCP image result support only for changed fixtures. Local app readiness is rendered evidence, not networkidle or screenshot-only success. Check supported command selectors rather than inventing runners.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Reconcile and migrate mixed fixture coverage

**Deliverable / implementation:** Create the old assertion→retained owner/removal ledger. Migrate mixed golden/source/DB/lifecycle checks using existing container exec/image/auth helpers; delete empty preview fixtures and local embedding harnesses. Keep runner versus native browser ownership explicit.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run focused harness and meaningful native tests; compare discovered assertions/variants/repetitions against the ledger, not raw file counts. Fix a red boundary before the next milestone.

### Milestone 2 — Remove obsolete guidance and certify the supported workflow

**Deliverable / implementation:** Update MCP/server/Skill/template/dashboard instructions and active docs to local checks plus confirmed Live review. Remove obsolete preview-only task/docs with repaired links; keep 434 host deferrals and unresolved cleanup facts. Audit exports/scripts/dependencies and objective architecture rules.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run discovery/instruction checks, docs/architecture checks and fresh full deterministic validation; confirm no public workflow still directs users to Start preview or exposes a dev URL. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Mixed test includes source/auth recovery proof | Move that proof to real retained boundary before deleting helper. |
| Native browser cannot verify an app | Report failed/unverified; do not fabricate success or block durable source saving. |
| No successful Live release | Guidance says not deployed; no fake URL or automatic publication. |
| Obsolete document contains unresolved owned-resource evidence | Preserve necessary facts at the current cleanup owner before deleting feature instructions. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/fixtures.test.ts tests/cloud/preflight.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm docs:check
corepack pnpm check:architecture
~~~

Choose actual focused MCP/discovery selectors from the current package before broad affected tests. 513 executes matched hosted removal smoke; 434 retains named-host image consumption, while later 490/504 own source/runtime redesign acceptance. One owner's pass cannot waive another's distinct obligation.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [x] No hosted-preview harness, viewer-only test, obsolete instruction or feature archive remains in maintained code/docs.
- [x] Every removed/moved meaningful assertion has a retained real owner or explicit authorized feature retirement.
- [x] Local browser/auth/image, source/DB/recovery and Live evidence remain covered without mandatory per-edit browser use.
- [x] Current MCP/Skill/dashboard prompts consistently separate source/checks/release/Live and never advertise a development URL.
- [x] Fresh nonempty focused/full checks pass and unresolved 434 evidence/cleanup survives accurately.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Predecessor assertion handoff

509 removed exclusive local working-app-embedding/HMR modules and their direct
smoke calls because their product imports were deleted host/embedding owners.
Mixed control-panel-smoke source/auth/DB assertions remain to migrate here.
Cloud viewer fixtures temporarily use tests/support/preview-host.ts; remove that
test-only formatter when their mixed owners are migrated. No supported product
navigation API or compatibility parser remains. Retained HTTP lifetime/semantic
health and native ordinary startup/source/auth proofs are recorded in 509.

## Assertion ownership ledger — accepted local implementation

| Former owner/assertions | Retained owner or explicit retirement |
| --- | --- |
| PreviewBrowser/DashboardPreview capability, bootstrap/cookie/proxy/framing lifecycle and loopback issuance fixture | Hosted-viewer feature retired; helpers, dedicated unit fixture and test-only host formatter deleted. Runner `AcceptanceBrowser` owns only dashboard/Live contexts. |
| golden concurrent ensure, local rendered markers/document sentinel HMR, public read/write/exec, exact R2 checkpoint, two physical replacements, boot identities/tmp sentinels and dirty-source loss | Same golden journey; finite native marker/HMR/image checks replace external navigation. Both replacements remain. |
| Basic conversion/health/API/document sentinel HMR and recovered rendering | Same cloud journey + `native/basic.ts`, with image/checkpoint/archive/build exclusion and verified idle retirement retained. |
| Website navigation, noindex/canonical/OG exclusion, content/CSS HMR, errors, recovered rendering and both selectable variants | Same cloud journey + `native/website.ts`. Astro content reload and Vite CSS readiness stay explicit. Live SEO/assets/analytics checks remain runner-owned. |
| Game Phaser keyboard/touch/pause/focus/lifecycle/viewport/end/restart, HMR sentinel and destroyed old scene | Same game journey + `native/game.ts`, reusing actual `game-browser.ts`; recovered native movement and full Live journey retained. |
| App auth ordinary signup/keyboard login/session/cookie/origin/redirect/private Notes, second identity/forged owner/privacy, populated D1 reset/restored user IDs, closed signup | Same two selectable authentication journeys using `app-auth-browser.ts` in finite native scripts; fresh independent native contexts sign in normally. Live users/two releases/D1/secret metadata/dashboard Account remain runner-owned. |
| control-panel-preview exact App version/catalog/idempotent create/Git/manifest/check, Notes/HMR/D1 and exact Live source lineage | `app-template.cloud.test.ts`; native ordinary App signup/Notes/HMR and independent ordinary Live signup replace old unauthenticated preview assumptions. |
| preview-private-boundary revoked session and independent foreign account Project visibility | `project-access.cloud.test.ts` through supported Project workspace/read resources. Cold status remains passive. Signed capability/iframe/CSP/cookie/account-switch viewer assertions retire. |
| container-verification ordinary local App auth/image, prepare without app, one explicit role/reuse, owned inactive reset, provider identity/cold no-wake/checkpoint/release facts | Same two journeys. Human click/reentry/private-frame/HMR/stale preview HTTP refusal retire; local HMR owned by App-template/native auth and golden. Exactly one reset retained. |
| preview-hmr external namespace/bootstrap/cross-token/proxy query/POST/same-origin socket, open hosted socket maintenance veto | Hosted ingress/authorization/lifetime feature retired. Native browser-loop/golden retain local HMR/interaction/failure sensitivity; native Basic/Website/Game/App tests own their real local framework/server behavior. Project isolation remains in supported source/image authorization owners. |
| process-lifecycle and DB recovery repeated rendered markers | Same repetitions through native marker/image verification; source/SQLite/process/role assertions unchanged. |
| optional-database local UI/API before source-only checkpoint, Settings/enable/provider/Live | Same journey via native UI/API; Settings and Live retain independent runner pages. |
| source-integrity A/B rendering, lost completion/source/DB/archive/release recovery | A and settled B use finite native rendering. Fenced B admits no new command: external after-fence HTTP/module/DB response assertions retire with ingress; actual B source/local D1 preservation remains owned by `checkpoint-continuity.runtime.test.ts` request_lost/database cases and `project-sandbox.runtime.test.ts`. Existing cloud admission/refusal/generation/checkpoint/archive/release assertions and clean-retirement repetitions remain. No lease bypass or new operator execution is added. |
| browser-loop discovery/legacy unsupported tools/local HMR/failure/recovery/image foreign denial; readiness cold/process versus HEAD/GET | Same journeys; removed human mint/host parsing and preview status fields retire. Actual local HEAD rejection is inspected through finite exec independently of GET/rendering. |
| local dashboard smoke cold auth framing, UI keyboard/responsive/themes/statuses and retained source/DB/auth | Supported workspace GET replaces deleted preview POST; passive status labels refresh at all existing sizes/appearances. Stale viewer-start rejection retires. |

No new browser, provider resource, public API or product runtime value is introduced.
Finite fixture bundling follows existing esbuild usage; compiled assertions import
Playwright's image-owned `test.mjs` export (pin 1.63.0). Fixture scripts retain exact
owned image/run cleanup and never automatically replay unknown exec. Only synthetic
App credentials enter native commands; platform/OAuth secrets remain runner-owned.
User-ID fixture metadata precedes the PNG path and is checked against restored IDs.

Research: official Playwright [assertions](https://playwright.dev/docs/test-assertions),
[Page navigation](https://playwright.dev/docs/api/class-page#page-goto) and
[release notes](https://playwright.dev/docs/release-notes) checked; pinned
`playwright@1.63.0` package exports/source confirm `test.mjs` includes expect and
Chromium without another installation. Use rendered locator assertions/polling,
not networkidle/screenshot-only success. MCP image support is unchanged.

Expensive-run record: selected existing native discovered-example fixture must
prove the image's Playwright test export executes real locator/poll assertions,
interaction, PNG and exact cleanup. Static bundles/types cannot establish image
contents or actual Chromium behavior. Target: local disposable leased native
fixture, no hosted publication/resource deletion; existing finally owns destruction.
Final full deterministic acceptance is required after focused/cloud type/architecture
checks; cheaper selections cannot establish complete retained regression coverage.
Baseline HEAD: 2624af9fb8dbfa8ec20f25465f800cc0df756ff6 plus this implementation diff.

Obsolete dedicated feature instructions deleted: 02/27/67–70/140/142/248/261/263/264/270/340/387 and 435–440. Incoming local links resolve to current removal ownership. Mixed App/D1/source/semantic/UI/download evidence (including 247/372/388/393) remains, as do 428/434's unresolved evidence and deferrals. The only necessary historical TLS/deferred-acceptance facts from 270 are retained at 513 for fresh exact inspection; no feature archive or compatibility guide is created.

## Completion report — 2026-10-14

Implemented: retired hosted-viewer helpers/exclusive suites and obsolete feature
instructions; migrated mixed cloud/local assertions to finite native, supported
Project access or confirmed Live owners. The ledger above maps each outcome.

Engineering evidence:
- authoritative path reused: workspace.exec/read_image, existing public source/checkpoint/release services, actual local Playwright/App auth and existing runner dashboard/Live contexts.
- invariants/atomicity/concurrency model: no product persistence/admission changes; finite commands retain the Project mutation lease and unknown outcomes are never replayed. All golden/DB/lifecycle recovery repetitions and independent user identities remain. Fenced B admits no successor command.
- config/constant ownership: image Playwright 1.63.0 and current exec/image limits remain; no dependency/configuration/timeout/retry/sleep change or provider resource added.
- applicable contract/frontend/developer rules and proof: architecture negative fixture rejects restored hosted owners; source/process contracts remain the public truth. Compiled fixture bodies and actual image assertion export are checked; retained responsive/status/auth smoke selectors follow current Working summary.
- shortcuts explicitly avoided: no remote browser/proxy, fake URL, lease bypass, provider reset, skip, retry, acceptance waiver or hidden installation. No autosave claim.

Research: exact Playwright pin/export, official assertion/navigation/release sources
and implementation consequence are recorded above. MCP image behavior is unchanged.

Tests:
- Focused root harness/preflight/native-verification/architecture: 69/69; expanded compilation selection 70/70 before the added diagnostic case; final root full gate 353/353 across 35 files includes both compilation and cause/redaction/cleanup cases.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/mcp/tools.test.ts`: 36/36 (modern/legacy discovery, wire results and instructions).
- `corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/native-browser.test.ts`: 2/2; finite-body compilation plus original cause preservation, synthetic credential exclusion and actual Node/filesystem driver cleanup. Its narrow image stub is not Chromium proof.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/playwright.runtime.test.ts -t 'executes the discovered'`: selected 1/1 passed; four unrelated cases unselected, no test skip added. Real Chromium, locator/poll assertions, interaction and PNG used image sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a. Cleanup verified three owned creations, zero residue.
- Cloud/tooling TypeScript, docs and architecture passed; fresh `corepack pnpm check`: 32/32 tasks, zero cached, 3m47.661s, exit 0. Existing nonfatal lint/provider-local warnings remain, without config changes.
- Effective candidate: HEAD 2624af9fb8dbfa8ec20f25465f800cc0df756ff6 plus this final task diff. CI is workflow_dispatch-only; no push/hosted CI execution claimed.

Failure/recovery evidence: initial finite-body compilation failed at an import inside
try; the focused compiler check falsified the assembler, import declarations were
hoisted without a dependency/browser change, and the identical regression passed.
Driver failure preserves useful cause while removing credentials and exact run
files/closing its browser. Existing aggregate cleanup test preserves the primary
failure when cleanup also fails without replay. Source/D1 fences and physical
recovery evidence retain their owners; none is labeled a fresh cloud pass.

Provider/cloud/AX evidence: no provider mutation or hosted acceptance executed.
513 owns coherent development publication/removal and migrated hosted journeys;
434 retains native/named-host image proof and its prior explicit human deferral.
Unchanged discovery contracts were exercised through the SDK; no model/host
image-consumption or differential AX improvement is claimed.

Docs impact: updated AGENTS.md, README.md, docs/README.md, agent-interface.md,
architecture.md, code-architecture.md, testing.md and local-development.md; Skill
review directs humans to confirmed Live and makes local checking optional. Template
instructions/dashboard prompts already match the supported model and remain intact.
Deleted feature instructions and repaired incoming links; 513 retains the concise
historical TLS/deferred-acceptance inspection context. Configuration/infrastructure
ownership is unchanged; 511's current resource-retirement plan remains authoritative.

Deviations from task: exact owner extraction uses image assertion scripts plus small
existing-fixture bundling. After-fence external HTTP proof is explicitly retired,
with real source/local-D1 preservation mapped to existing native continuity cases;
starting a new command there would violate the retained fence. No hosted proof is
pulled into local task 512.

Follow-ups intentionally not done: 513 rollout/resource retirement; 434 named-host
image acceptance; later 470/471/493 diagnostics and source/runtime redesign.

Debug residues: removed exact temporary migration/docs scripts and all helper-test
temporary files. Native fixture cleanup verified zero residue. Inspected tracked/
untracked changes and diff whitespace; only intended task/source/test/docs changes
remain. Ordinary ignored build/test outputs remain as tooling outputs, not debug
probes. No temporary logging, bypass, credential file, browser/profile, trace or
owned provider resource is retained. Existing unresolved 428/434/pre-415 ownership
and failure records remain untouched with their existing safe inspection handoffs.

Final clean-candidate regression after scratch cleanup and queue/report updates: the five root selectors above passed 71/71; docs:check passed and git diff --check was clean. 428/434 have no diff.
