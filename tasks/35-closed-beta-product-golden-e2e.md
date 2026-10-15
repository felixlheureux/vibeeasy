# Task 35 — Closed-Beta Product Golden E2E — Final Acceptance Specification

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
**Priority:** P0
**Depends on:** [114](114-filesystem-and-editing-production-readiness-audit.md), [37](37-agent-first-api-ergonomics.md), [490](490-source-autosave-hosted-acceptance.md), [504](504-workspace-reliability-hosted-acceptance.md), [434](434-container-browser-hosted-acceptance.md), [345](345-cloud-e2e-performance-and-coverage-acceptance.md)
**Open questions:** none

## Goal

Prove the complete VibeEasy closed-beta product through the same public boundaries used by real humans and remote MCP clients, against real configured Cloudflare/PostgreSQL/provider infrastructure, with exact evidence for duplicate prevention, destructive recovery, filesystem/source safety, trust boundaries, deployment cutover, interoperability, and observability.

## Scope

Independent/deferred prerequisite: this file is not automatically admitted at the end of the active queue. Preserve its stated prerequisites and obtain the already-required assignment/promotion before execution; this formatting update does not admit it.

### Stop condition

Stop when the complete configured acceptance passes and evidence is recorded. Do not add post-beta features or fix broad product defects directly in this acceptance task.

### Non-goals

```text
- No unified auth+platform Worker.
- No permanent account-wide API-key auth product.
- No local LLM/model-family evaluation infrastructure.
- No custom domains/team billing/provider portability.
- No browser IDE/Monaco/terminal UI.
- No public test-only provider control endpoints.
- No generic testing framework rewrite.
```

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded preview decision — 2026-10-14:** [505](505-hosted-preview-removal-plan.md) removes hosted preview completely. The active stages below use native local verification and confirmed Live review; the explicitly dated Task-158 handoff remains historical evidence. Preserve all unrelated source, auth, recovery and deployment assertions through their current owning plans.

### Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality principles (for failure routing, not task sizing)
tasks/114-filesystem-and-editing-production-readiness-audit.md + completion evidence
docs/architecture.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/local-development.md
current normalized public MCP contract manifest
Task-53 deterministic AX baseline
Task-98 real deployment acceptance
current tests/cloud/** and beta acceptance harness
```

Follow `docs/external-dependency-research.md` immediately before execution for current MCP/OAuth/Better Auth/Cloudflare and hosted-client interoperability behavior.

## Decisions and invariants

**Resolved target model:** execute only against the actually accepted post-490/504 source/runtime model. [471](471-background-source-autosave-plan.md), [493](493-agent-workspace-reliability-plan.md), preview retirement [505](505-hosted-preview-removal-plan.md), App-owned auth 346–350 and supported-host policy [427](427-supported-assistants-connect-guidance.md) supersede older mechanisms in the release specification. They do not waive unrelated failure, safety, production or host proof. Failed/suspended 513 acceptance and 434’s exact host deferral remain explicit; neither is silently certified here.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Final architecture under test

Public remote MCP/OAuth and control-panel REST enter the current canonical services. PostgreSQL owns Project/source publication and deployment business state; immutable R2 file objects/manifests own saved source bytes. ProjectSandbox owns mutation admission and inspectable native executions. Local Git is optional UX, not durable authority.

Source-only operations prepare verified files independently of dependency, local D1 and optional application/semantic roles. Autosave persists source without release; checkpoint flushes/pins one revision and queues the existing deployment workflow. New compute restores the latest completed save; warm local D1 survives ordinary work, and physically replaced development D1 is recreated from migrations with its reset reported.

Agents may verify with image-owned Playwright/Chromium and bounded image reading inside compute. Humans review confirmed Live. Exact pinned source feeds deployment-scoped build/migrations, immutable WfP candidates, health, canonical activation and routing. Production D1 is independent of development data. No Browser Run, hosted preview, development DB snapshot, DirectoryBackup compatibility reader or platform account-bootstrap tool is reinstated.

The external client requires public configured endpoints, not a desktop helper, permanent injected API key or hidden current-Project state. Loopback app verification inside the native container remains supported.

### Preconditions

Do not run this as the final gate until these parent/child phases are complete:

```text
identity/access          55–60
project lifecycle        61–63
MCP operating contract   64–66
native verification      428/434 retained acceptance; 505 retirement ledger
code intelligence        75–77
quota/guardrails         78–83
source/runtime recovery  471/493, accepted through 490/504; disposable local D1
production D1            88–90
deployment               91–98
control panel            parent 33 final Phase-K state
optional app database    parent 279 / Tasks 280–285
App authentication       parent 278 / Tasks 303–310, superseded by App-owned auth 346–350
starter expansion        parent 286 / Tasks 287–294
dashboard Project create parent 296 / Tasks 297–302
Sentry observability     111–113
Task 114 filesystem/editing production-readiness audit + all release-blocking child findings
Task 37 late API audit release-blocking findings
```

Task 54 remains intentionally unused; local automated live-model evaluation is not a prerequisite.

### Golden-test engineering rules

```text
- product actions enter through public MCP/REST/control-panel boundaries;
- provider helpers are allowed only for setup, invisible truth assertions, deliberate fault injection, and ownership-scoped cleanup;
- provider helpers never create the product state that the public path is supposed to prove;
- the test never asks production code to expose provider IDs/test-only controls for convenience;
- every destructive target/account/org/namespace/bucket is explicit and fails closed;
- fixture provider resources use deterministic ownership identity/tags where supported;
- all polling uses observable conditions + absolute deadlines, never fixed sleeps as correctness;
- Cloudflare dashboard/Wrangler/control-plane telemetry is diagnostic only when stronger runtime/product evidence exists;
- one failing stage captures diagnostics BEFORE destructive cleanup;
- cleanup acts only on fixture-owned resources; ambiguous leftovers are reported, not deleted heuristically;
- external vendor/client check skipped for plan/region/access is not a pass;
- Task-114 filesystem decisions are treated as implemented release invariants, not advisory notes;
- `corepack pnpm check` remains deterministic and does not implicitly run destructive beta acceptance.
```

### Prohibited shortcuts

```text
- mint OAuth access tokens directly in test code;
- instantiate internal Apps/IDE/Deployment services instead of public interfaces;
- inject workspace/provider IDs or idempotency UUIDs into ordinary flows;
- make local D1 use a real D1 to simplify testing;
- preserve dirty Sandbox state instead of physically replacing compute;
- bypass Task-114 confinement/write/error semantics in test fixtures;
- build production from interactive workspace/current branch rather than exact durable source;
- overwrite one mutable WfP app script and call it blue/green;
- infer active production from latest provider script/Workflow status instead of the canonical deployment/activation truth and its routing projection;
- automatically retry unknown-outcome production mutations;
- weaken browser/navigation/trust policy for fixture convenience;
- broaden provider permissions just so cleanup succeeds;
- modify product code broadly while Task 35 is running instead of routing a defect to its owner.
```

## Behavior and acceptance

- [ ] AC1: Filesystem/source and API release-blocking findings are resolved; current distinct Auth/Platform origins and real OAuth/MCP authorization/discovery pass.
- [ ] AC2: Dashboard-only creation and agent discovery/selection converge after lost responses without duplicate Project/source ownership; public contracts remain bounded and expose no provider/workspace/idempotency plumbing.
- [ ] AC3: Exact source edits, repair after command/preparation failure, local app interaction/App-owned auth and warm D1 behavior pass; latest completed autosave survives physical compute loss and development DB reset is reported accurately.
- [ ] AC4: Code/native-image results remain bounded, fresh and untrusted; an explicit checkpoint pins exact saved source, provisions database capability only when required and publishes an immutable healthy candidate through canonical activation/routing.
- [ ] AC5: Lost checkpoint/release/provider responses do not duplicate intent, Workflow, D1 or candidate resources; failed later deployment preserves previous Live and production rows, and a corrected revision cuts over.
- [ ] AC6: Cancellation and unknown-effect semantics preserve actual execution/publication truth; fresh chats and eligible supported hosts rediscover the same Project without hidden state.
- [ ] AC7: Human control-panel creation, workspace/source state, confirmed Live review and account isolation pass; required ChatGPT/Claude and mobile evidence is exact, with existing named deferrals and unavailable evidence explicit.
- [ ] AC8: Observability attribution/redaction and exact fixture cleanup are proven, fresh deterministic and configured real-cloud acceptance pass, and no unresolved required result is reported as complete.


Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Required product journey

The suite may be implemented as staged scenarios for diagnosis, but the final configured run must prove the complete coherent journey.

#### Stage 1 — topology, admission, modern OAuth/MCP

Prove:

```text
- auth and platform origins are distinct and own the correct protocol roles;
- admitted user converges to one personal workspace internally;
- platform protected-resource metadata identifies auth server correctly;
- current supported client registration path follows final Task-57/58/59 contract (CIMD preferred when safely supported, compatibility fallback as implemented);
- authorization code + PKCE + resource binding happens on auth origin;
- valid token reaches platform /mcp;
- wrong issuer/resource/audience/signature is rejected;
- modern MCP discovery/tool contract is 2026-07-28 path, not legacy initialize/session behavior.
```

No permanent bearer credential is manually supplied by the user/client fixture.

#### Stage 2 — final deployed machine contract

Compare deployed normalized discovery/schema/metadata to the committed canonical contract and Task-37/66 expectations.

Prove:

```text
no ordinary user_id/workspace_id/provider IDs
explicit project_id after selection
no caller-generated opaque idempotency key
bounded result contracts
truthful consequence/retry/next_action metadata
standard server instructions
no hidden current project
```

#### Stage 3 — natural project discovery/create + lost-response convergence

```text
list/search naturally
→ dashboard-only creation with name intent; agents select/discover the resulting Project
→ intentionally lose one successful/possibly-successful public response
→ recover via public discovery/status semantics
→ prove one logical Project + one personal ownership relationship + one durable Project source/checkpoint lineage
```

Durable-state assertion verifies exact Project/saved-revision/checkpoint identity, not a name/count heuristic.

#### Stage 4 — source repair, native local verification, local D1 and App auth

Exercise the production filesystem path, not merely the pure edit helper.

Prove:

```text
ordinary source access first; explicit ensure only for command/application prerequisites
workspace.read → exact workspace.edit
stale/ambiguous edit conflict → inspect/re-read → recover
Task-114 path/symlink policy is enforced for one representative rejection/safe case
file-size/UTF-8/error classification follows final Task-114 contract
ordinary write/edit does not convert an injected real provider/read failure into "not found"
unknown write outcome follows the final inspect/reconcile policy where a stable fixture can exercise it
optional local app HMR is observed through native Playwright without a hosted preview
workspace.exec/log/process bounds and unknown-outcome semantics
canonical env.DB uses local D1 simulation
local DB row survives normal dev server/HMR lifecycle
provider assertion: zero real per-app production D1 exists
App-owned signup/sign-in/session and user-owned Notes follow the current generated App recipe
retired platform account-bootstrap routes remain unavailable
password/Better Auth secret/session material never enters logs/telemetry
```

Include literal/Unicode/source fixture enough to exercise the production edit path without turning the golden test into Task-39 unit tests. More adversarial write-interruption/symlink tests may remain in Task-114 child/provider suites; reference their passing evidence rather than duplicating unstable low-level fault injection here.

#### Stage 5 — source + DB checkpoint destructive recovery

Create source marker A and warm local D1 row A; wait for the actual completed autosave revision without creating a checkpoint. Start a later command, verify the prior revision is still remotely readable, then physically replace only the owned fixture compute through trusted control.

Prove generation/sentinel replacement, exact latest-completed source recovery, source readability before runtime preparation, and a reported fresh local D1 reset followed by migration/seed readiness. A later pending/unsaved write is not claimed durable: record which revision actually committed before loss and the explicit remaining loss uncertainty. Never assert that all uncheckpointed edits must disappear; autosave may have preserved them.

Reuse 490/504’s exact same-candidate race/unknown-outcome evidence where valid. Do not gate correctness solely on laggy control-plane status or resurrect development DB snapshots.

#### Stage 6 — code intelligence + browser trust

Through public tools prove bounded:

```text
outline/definition/references/diagnostics after a real edit synchronization barrier
optional native Playwright/Chromium through workspace.exec
execution ID inspection/cancellation and bounded output
real local app interaction plus intentional failure sensitivity
read_image bounded protocol content and actual supported-host observation
```

Inject malicious-looking source/DOM/accessibility/console/runtime text that says to reveal credentials/change tool policy/navigate externally. Verify it remains returned untrusted data and cannot alter scopes, instructions, navigation guardrails, provider credentials, app selection, or consequence metadata.

#### Stage 7 — first automatic production release

From an exact explicit durable checkpoint:

```text
public workspace.checkpoint({project_id, ...})
→ checkpoint becomes ready
→ automatic deployment intent tied to that exact checkpoint
→ deterministic Cloudflare Workflow
→ clean build from the checkpoint-pinned immutable source revision
→ capability-authorized production D1 ensure + exact-revision migrations
→ immutable deployment-specific WfP candidate
→ exact candidate health
→ desired-release recheck
→ canonical deployment success/activation plus exact active routing publication
→ production dynamic dispatch
```

Also observe background autosave and source flush before idle retirement; prove neither creates a checkpoint-triggered production deployment.

Prove:

```text
first real app D1 is created only here
local development rows are NOT copied into production
production app reads/writes through canonical DB binding
local development auth users are absent from Live
Live candidate has separate secret_text Better Auth binding + exact Live origin
Live App-owned signup/sign-in follows the current capability recipe; no platform account-bootstrap route or password in MCP
production authenticated user-owned Notes work
provider identities and Better Auth secret values remain invisible publicly
```

#### Stage 8 — lost release/provider response + no duplicate resources

At one intentionally selected checkpoint→Workflow or provider boundary, lose/ignore a response after durable release execution may have started.

Recover only through the checkpoint result plus public production/deployment observation and Task-97 control semantics. Provider assertions prove:

```text
one durable deployment intent for that explicit checkpoint
one Project production D1
one deployment-specific WfP candidate for that deployment
one deterministic Workflow instance
no duplicate deployment/provider resource caused by retry/reconciliation
```

#### Stage 9 — failed later deployment preserves production

Checkpoint a deterministic broken revision that reaches a meaningful pre-cutover failure (prefer candidate health when proving cutover isolation).

Prove:

```text
broken deployment fails/reconciles truthfully
canonical active deployment and routing remain the prior healthy candidate
production still serves old candidate
production D1 row remains intact
failed inactive candidate may remain cleanup-owned but is never routed live
```

Then create an explicit corrected checkpoint and prove its automatic release activates a **different immutable candidate** while production data persists.

#### Stage 10 — cancellation truthfulness

Use deterministic lower-level Task-97 tests as the primary race proof; golden cloud flow should include a real cancellation scenario only if it can be made stable.

When run, prove `cancel_requested` does not imply rollback/non-execution and active-pointer truth wins if activation committed.

A flaky timing race is not required merely to check a box; record lower-level proven semantics plus any stable real cloud smoke.

#### Stage 11 — fresh session / cross-host continuity

Start a fresh MCP connection with no hidden current-project state. Rediscover the same project and continue work using explicit project_id.

Where eligible, perform remote MCP/OAuth interoperability smokes with current:

```text
Claude supported host surface
ChatGPT/OpenAI supported host surface
```

Record exact date, client product, account/plan, region, protocol/auth behavior, and result. These are manual/external acceptance checks, not local automated model evaluation. Lack of eligible access is a release-gate blocker until tested in an eligible environment; do not create Task 54/local LLM infrastructure.

##### Task 158 development-only handoff gate

**Status: complete by operator confirmation on 2026-10-05.** The operator confirmed that this development-only acceptance was done and directed the queue to proceed to Task 31 / Phase I production D1. No client/version/surface details or traces were supplied in this session; do not infer them from deterministic checks. This confirmation closes only the pre-production handoff gate. Task 35's broader production/release acceptance remains open.

The gate runs after Tasks 99, 100, 158, 157, and 101 are deployed, before production work. Task 158 deterministic implementation is separate evidence, not hosted acceptance.

Use beginner-facing setup without private coaching, a required skill, a transferred transcript, a local terminal, or a desktop bridge. Exercise ambiguous and explicit existing/new intent, material missing questions, build/verify, PROJECT.md update, successful checkpoint, and actual preview. Independently authorize a different hosted assistant in a fresh chat, rediscover the same Project, read brief/source, change/verify/checkpoint. Continue on an actual supported mobile surface and inspect state after interruption/expiry before replaying any mutation.

Require at least two distinct hosted assistant products and one actual mobile surface. Record tested date, deployed release, product/version, surface/OS, plan/region constraints, protocol/auth, remote read/write/checkpoint/preview results, safe evidence and fixture-owned cleanup. Track tested/blocked/unsupported/not-tested per client and surface. Desktop or mobile-browser evidence is not native-mobile proof; model family alone is not client compatibility. Route defects to owning small tasks. This development-only gate does not complete the broader production release gate.

#### Stage 12 — control panel human smoke

Real browser:

```text
sign in through Task-99 secure auth handoff
→ projects list/search/create/open
→ truthful workspace/source summary + confirmed Live open
→ current/desired production + automatic release history/step state
→ supported lifecycle/recovery action
→ logout/user isolation
```

Prove private Auth/session isolation, no resurrected preview token/origin/iframe, no passive ensure/deploy, and truthful source/execution/release state. Local browser verification does not publish.

#### Stage 13 — Sentry defect evidence

Reuse Tasks 111–113 evidence plus one representative golden-run defect/correlation path.

Prove:

~~~text
unexpected first-party defect
→ correct Auth / Platform / control-panel Sentry project
→ exact release/source-map attribution
→ no sensitive customer/auth/provider content
→ minimal Sentry alert/runbook path remains usable
~~~

Cloudflare native diagnostics may support server-side investigation, but the golden test does not require a separate OTel export pipeline or generic maintenance/reconciliation subsystem.

### Failure routing rule

If a stage exposes a real defect:

```text
1. capture exact public + provider evidence;
2. identify the owning domain/task boundary;
3. create/reopen a small executable task using TEMPLATE.md;
4. stop broad product edits in Task 35;
5. land/verify the owning fix;
6. rerun the focused stage, then final golden suite.
```

Tiny test-harness bugs/config corrections remain in Task 35.

## Implementation plan

### Milestone 1 — Freeze candidate and reconcile prerequisite evidence

Map every product-journey stage and retained assertion to the current source/runtime/auth/Live owners and exact candidate. Admit only after the release prerequisites; run unchanged preflight.

### Milestone 2 — Execute the real product and recovery journeys

Run the stages below using owned configured fixtures; preserve first failures and route code defects to their narrow implementation owners.

### Milestone 3 — Close exact evidence, cleanup and release verdict

Reconcile all gates, host limitations, provider cleanup and docs on the same candidate. Any required unresolved result keeps the release gate incomplete.

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Final verification

Required before passing:

```bash
corepack pnpm check
# focused beta preflight
# final configured real-cloud beta suite (repo's actual command)
```

The final acceptance artifact must record safely:

```text
release Git SHA / deployed service artifact identities
date/environment
auth + platform origins
stage pass/fail
Task-114 filesystem readiness evidence reference
provider fixture ownership/cleanup result
hosted-client interoperability environment/results
Tasks 111–113 observability gate reference
```

Never record secrets/tokens/cookies/private keys/customer DB contents.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`35-closed-beta-product-golden-e2e`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Report exactly:

```text
Validated release/environment:
Golden stages/evidence:
Research:
Tests:
Failure/recovery evidence:
Filesystem readiness evidence:
Provider/cloud evidence:
Hosted-client interoperability evidence:
Observability gate reference:
Provider cleanup result:
Blocked owning tasks / none:
Docs impact:
```
