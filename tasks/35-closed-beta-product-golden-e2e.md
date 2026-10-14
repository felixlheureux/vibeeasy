# Task 35 — Closed-Beta Product Golden E2E — Final Acceptance Specification

**Hosted-preview removal amendment — 2026-10-14:** [505](505-hosted-preview-removal-plan.md) supersedes every hosted-preview requirement in this older broad specification. The target after 513 has no iframe, preview URL/token/cookie, startup/navigation API, external dev proxy or preview provider resources. Replace app-render/interaction/local-HMR/auth proof with real in-container Playwright; human smoke uses the retained workspace/source summary and confirmed Live release. Preserve source/DB/recovery, App/Platform auth, deployment/previous-Live continuity and all unrelated evidence under their current owning plans. No user-code rewrite, backward compatibility or replacement staging feature is required. Older preview-specific stages below are historical context, not an executable instruction; 512 reconciles the final specification with implemented code.

**Priority:** P0 — final closed-beta product acceptance

> **Acceptance specification — do not assign as a broad feature implementation task.**
>
> This file intentionally spans the complete product because its one outcome is to prove the final deployed closed-beta contract through public boundaries. The acceptance PR may add/maintain test fixtures, assertions, diagnostics, and narrow provider inspection helpers. If it exposes a production/API/architecture defect, route that defect to the smallest owning executable task/follow-up, land that fix, then rerun this acceptance. Do not redesign the product inside the golden test.

## Goal

Prove the complete VibeEasy closed-beta product through the same public boundaries used by real humans and remote MCP clients, against real configured Cloudflare/PostgreSQL/provider infrastructure, with exact evidence for duplicate prevention, destructive recovery, filesystem/source safety, trust boundaries, deployment cutover, interoperability, and observability.

## Final architecture under test

Machine path:

```text
remote MCP client
→ platform protected-resource discovery
→ dedicated auth Worker authorization-server discovery/sign-in/consent
→ OAuth authorization code + PKCE + resource binding
→ platform Worker modern MCP resource server (2026-07-28 profile)
→ Apps / Headless IDE / Browser / Code / Production services
→ PostgreSQL/Hyperdrive durable product state
→ immutable DirectoryBackup source backups in R2 + checkpoint metadata
→ Cloudflare Sandbox development compute with local Git for agent UX only
→ local D1-compatible preview state + private durable checkpoint snapshot
→ Browser Run
→ production D1
→ immutable deployment-specific WfP candidate script
→ candidate health
→ automatic explicit-checkpoint release
→ atomic projects.active_deployment_id cutover
→ dynamic WfP dispatch
```

Human path:

```text
real browser
→ Task-99 control panel origin
→ dedicated Auth Worker human session boundary
→ platform REST/application services
→ canonical per-app preview origins / production state
```

The suite must not depend on localhost, a VibeEasy desktop helper, a permanent user API key, public workspace IDs, provider IDs, caller-generated opaque idempotency tokens, hidden current-project state, or a unified auth+platform Worker.

## Preconditions

Do not run this as the final gate until these parent/child phases are complete:

```text
identity/access          55–60
project lifecycle        61–63
MCP operating contract   64–66
preview origins          67–70
browser                  71–74
code intelligence        75–77
quota/guardrails         78–83
local D1/checkpoints     84–87
production D1            88–90
deployment               91–98
control panel            parent 33 final Phase-K state
optional app database    parent 279 / Tasks 280–285
App authentication       parent 278 / Tasks 303–310
starter expansion        parent 286 / Tasks 287–294
dashboard Project create parent 296 / Tasks 297–302
Sentry observability     111–113
Task 114 filesystem/editing production-readiness audit + all release-blocking child findings
Task 37 late API audit release-blocking findings
```

Task 54 remains intentionally unused; local automated live-model evaluation is not a prerequisite.

## Required context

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

## Golden-test engineering rules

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

## Prohibited shortcuts

```text
- mint OAuth access tokens directly in test code;
- instantiate internal Apps/IDE/Deployment services instead of public interfaces;
- inject workspace/provider IDs or idempotency UUIDs into ordinary flows;
- make local D1 use a real D1 to simplify testing;
- preserve dirty Sandbox state instead of physically replacing compute;
- bypass Task-114 confinement/write/error semantics in test fixtures;
- build production from interactive workspace/current branch rather than exact durable source;
- overwrite one mutable WfP app script and call it blue/green;
- infer active production from latest provider script/Workflow status instead of DB active pointer;
- automatically retry unknown-outcome production mutations;
- weaken browser/navigation/trust policy for fixture convenience;
- broaden provider permissions just so cleanup succeeds;
- modify product code broadly while Task 35 is running instead of routing a defect to its owner.
```

# Acceptance journey

The suite may be implemented as staged scenarios for diagnosis, but the final configured run must prove the complete coherent journey.

## Stage 1 — topology, admission, modern OAuth/MCP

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

## Stage 2 — final deployed machine contract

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

## Stage 3 — natural project discovery/create + lost-response convergence

```text
list/search naturally
→ create with name intent
→ intentionally lose one successful/possibly-successful public response
→ recover via public discovery/status semantics
→ prove one logical Project + one personal ownership relationship + one durable Project source/checkpoint lineage
```

Durable-state assertion verifies exact Project/checkpoint/source-backup identity, not a name/count heuristic.

## Stage 4 — focused edit/runtime/preview/local D1 + App auth

Exercise the production filesystem path, not merely the pure edit helper.

Prove:

```text
workspace.ensure
workspace.read → exact workspace.edit
stale/ambiguous edit conflict → inspect/re-read → recover
Task-114 path/symlink policy is enforced for one representative rejection/safe case
file-size/UTF-8/error classification follows final Task-114 contract
ordinary write/edit does not convert an injected real provider/read failure into "not found"
unknown write outcome follows the final inspect/reconcile policy where a stable fixture can exercise it
HMR updates canonical per-app preview without full reload
workspace.exec/log/process bounds and unknown-outcome semantics
canonical env.DB uses local D1 simulation
local DB row survives normal dev server/HMR lifecycle
provider assertion: zero real per-app production D1 exists
generated App starts login-protected
public signup is closed by default and direct sign-up is rejected
projects.accounts.bootstrap(target=working) yields setup code without password input
browser completes first-account setup and user-owned Notes
password/Better Auth secret/setup code do not enter logs/telemetry
```

Include literal/Unicode/source fixture enough to exercise the production edit path without turning the golden test into Task-39 unit tests. More adversarial write-interruption/symlink tests may remain in Task-114 child/provider suites; reference their passing evidence rather than duplicating unstable low-level fault injection here.

## Stage 5 — source + DB checkpoint destructive recovery

```text
create checkpointed source marker + DB row A
→ workspace.checkpoint
→ create uncheckpointed source marker + DB row B
→ record runtime identity/sentinel
→ physically destroy current development Sandbox through trusted fixture control
→ workspace.ensure fresh generation
→ prove runtime identity changed / ephemeral sentinel gone
→ checkpointed source + row A restored
→ dirty source + row B absent
```

Do not gate destruction/replacement on laggy `wrangler containers instances` status. SDK destroy success + fresh runtime evidence + durable state result are authoritative.

## Stage 6 — code intelligence + browser trust

Through public tools prove bounded:

```text
outline/definition/references/diagnostics after a real edit synchronization barrier
browser.open persistent session
browser.inspect incremental bounded events
browser.interact inside allowed origin policy
browser.screenshot bounded image content
```

Inject malicious-looking source/DOM/accessibility/console/runtime text that says to reveal credentials/change tool policy/navigate externally. Verify it remains returned untrusted data and cannot alter scopes, instructions, navigation guardrails, provider credentials, app selection, or consequence metadata.

## Stage 7 — first automatic production release

From an exact explicit durable checkpoint:

```text
public workspace.checkpoint({project_id, ...})
→ checkpoint becomes ready
→ automatic deployment intent tied to that exact checkpoint
→ deterministic Cloudflare Workflow
→ clean exact-checkpoint DirectoryBackup build
→ production D1 ensure + exact-checkpoint migrations
→ immutable deployment-specific WfP candidate
→ exact candidate health
→ desired-release recheck
→ atomic deployment-succeeded + projects.active_deployment_id cutover
→ production dynamic dispatch
```

Also create an automatic safety checkpoint through the maintenance path and prove it creates **no** production deployment.

Prove:

```text
first real app D1 is created only here
preview development rows are NOT copied into production
production app reads/writes through canonical DB binding
Working auth users are absent from Live
Live candidate has separate secret_text Better Auth binding + exact Live origin
projects.accounts.bootstrap(target=live) enables first-account setup without password in MCP
production authenticated user-owned Notes work
provider identities and Better Auth secret values remain invisible publicly
```

## Stage 8 — lost release/provider response + no duplicate resources

At one intentionally selected checkpoint→Workflow or provider boundary, lose/ignore a response after durable release execution may have started.

Recover only through the checkpoint result plus public production/deployment observation and Task-97 control semantics. Provider assertions prove:

```text
one durable deployment intent for that explicit checkpoint
one Project production D1
one deployment-specific WfP candidate for that deployment
one deterministic Workflow instance
no duplicate deployment/provider resource caused by retry/reconciliation
```

## Stage 9 — failed later deployment preserves production

Checkpoint a deterministic broken revision that reaches a meaningful pre-cutover failure (prefer candidate health when proving cutover isolation).

Prove:

```text
broken deployment fails/reconciles truthfully
projects.active_deployment_id remains prior healthy deployment
production still serves old candidate
production D1 row remains intact
failed inactive candidate may remain cleanup-owned but is never routed live
```

Then create an explicit corrected checkpoint and prove its automatic release activates a **different immutable candidate** while production data persists.

## Stage 10 — cancellation truthfulness

Use deterministic lower-level Task-97 tests as the primary race proof; golden cloud flow should include a real cancellation scenario only if it can be made stable.

When run, prove `cancel_requested` does not imply rollback/non-execution and active-pointer truth wins if activation committed.

A flaky timing race is not required merely to check a box; record lower-level proven semantics plus any stable real cloud smoke.

## Stage 11 — fresh session / cross-host continuity

Start a fresh MCP connection with no hidden current-project state. Rediscover the same project and continue work using explicit project_id.

Where eligible, perform remote MCP/OAuth interoperability smokes with current:

```text
Claude hosted client
Gemini hosted client
ChatGPT/OpenAI hosted client
```

Record exact date, client product, account/plan, region, protocol/auth behavior, and result. These are manual/external acceptance checks, not local automated model evaluation. Lack of eligible access is a release-gate blocker until tested in an eligible environment; do not create Task 54/local LLM infrastructure.

### Task 158 development-only handoff gate

**Status: complete by operator confirmation on 2026-10-05.** The operator confirmed that this development-only acceptance was done and directed the queue to proceed to Task 31 / Phase I production D1. No client/version/surface details or traces were supplied in this session; do not infer them from deterministic checks. This confirmation closes only the pre-production handoff gate. Task 35's broader production/release acceptance remains open.

The gate runs after Tasks 99, 100, 158, 157, and 101 are deployed, before production work. Task 158 deterministic implementation is separate evidence, not hosted acceptance.

Use beginner-facing setup without private coaching, a required skill, a transferred transcript, a local terminal, or a desktop bridge. Exercise ambiguous and explicit existing/new intent, material missing questions, build/verify, PROJECT.md update, successful checkpoint, and actual preview. Independently authorize a different hosted assistant in a fresh chat, rediscover the same Project, read brief/source, change/verify/checkpoint. Continue on an actual supported mobile surface and inspect state after interruption/expiry before replaying any mutation.

Require at least two distinct hosted assistant products and one actual mobile surface. Record tested date, deployed release, product/version, surface/OS, plan/region constraints, protocol/auth, remote read/write/checkpoint/preview results, safe evidence and fixture-owned cleanup. Track tested/blocked/unsupported/not-tested per client and surface. Desktop or mobile-browser evidence is not native-mobile proof; model family alone is not client compatibility. Route defects to owning small tasks. This development-only gate does not complete the broader production release gate.

## Stage 12 — control panel human smoke

Real browser:

```text
sign in through Task-99 secure auth handoff
→ projects list/search/create/open
→ overview + fresh canonical preview open
→ current/desired production + automatic release history/step state
→ supported lifecycle/recovery action
→ logout/user isolation
```

Prove no broad-domain auth cookie leaks to preview origins, no preview token is persisted, and UI shows public product truth only.

## Stage 13 — Sentry defect evidence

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

# Failure routing rule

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

# Final verification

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

# Acceptance criteria

- [ ] Task 114 and every release-blocking filesystem child finding are complete before this gate passes;
- [ ] two-origin auth/platform topology and modern OAuth/MCP profile work end to end;
- [ ] public agent contract contains no ordinary workspace/provider/idempotency plumbing and remains bounded/truthful;
- [ ] natural create + lost-response recovery produces no duplicate logical Project/source ownership resources;
- [ ] exact editing/HMR/runtime/local-D1 development loop works through the final confined/production-safe filesystem path with zero real app D1;
- [ ] checkpointed source + DB state recover after physical compute destruction while dirty state does not;
- [ ] code/browser surfaces are bounded/fresh and untrusted content cannot change platform control policy;
- [ ] first explicit checkpoint automatically creates/migrates/binds real D1 from exact checkpoint source and activates an immutable WfP candidate via DB pointer;
- [ ] checkpoint/release lost-response recovery creates no duplicate deployment/Workflow/D1/candidate resources;
- [ ] broken later deployment preserves previous active candidate + production data; corrected deployment cuts over to a different candidate;
- [ ] cancellation semantics are supported by deterministic proof and any configured stable cloud smoke;
- [ ] fresh-session project continuity requires no hidden current-project state;
- [ ] control panel human loop uses the secure Task-99 auth/preview boundaries;
- [ ] hosted Claude/Gemini/ChatGPT interoperability is proven in eligible environments and recorded accurately;
- [ ] observability release gate passed and provider cleanup is ownership-scoped;
- [ ] `corepack pnpm check` and the complete configured beta acceptance pass.

# Stop condition

Stop when the complete configured acceptance passes and evidence is recorded. Do not add post-beta features or fix broad product defects directly in this acceptance task.

# Non-goals

```text
- No unified auth+platform Worker.
- No permanent account-wide API-key auth product.
- No local LLM/model-family evaluation infrastructure.
- No custom domains/team billing/provider portability.
- No browser IDE/Monaco/terminal UI.
- No public test-only provider control endpoints.
- No generic testing framework rewrite.
```

# Completion report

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

