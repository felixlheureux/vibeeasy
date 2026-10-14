# Task 434 — Accept Native Agent Verification and the Retained Dashboard Preview

**Status:** Development deployed; remaining hosted acceptance queued after diagnostics 441–448 and local/deterministic performance 324–337 — 2026-10-13. **Priority:** P0 acceptance. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [429](429-container-playwright-tooling.md) → [430](430-workspace-verification-images.md) → [431](431-local-browser-app-origin.md) → [432](432-agent-browser-tool-retirement.md) → [433](433-browser-run-retirement.md) → [436](436-active-workspace-preview-eligibility.md) → [437](437-explicit-development-process-start.md) → [438](438-active-only-preview-runtime.md) → [439](439-human-preview-start-operation.md) → [440](440-dashboard-preview-start-flow.md). **Also accepts:** [435](435-human-controlled-preview-plan.md). **Next:** [339](339-cloud-e2e-baseline-and-proof-inventory.md) through 345, then 418–421.
**Type:** Integrated acceptance/audit, not exploratory implementation.

**Queue update — 2026-10-13:** Human direction places 324–337 immediately after 448, before resuming this task. Preserve every recorded acceptance failure, deployment, cleanup receipt and human deferral below. The same human queue direction places cloud performance 339–345 immediately after this task and before 418–421. This changes scheduling only; it does not resize or waive this task.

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

Run the selected existing cloud/native journey and named supported-host image/action check, plus the explicit-start human iframe/HMR/auth and inactive-refusal path. Record actual checks, assertions, screenshot consumption and source/save/Live distinctions. Remove only fixture-owned runtime/browser/profile/artifact/provider resources, preserve safe first-failure evidence and inspect the final candidate/residues. Close parents 428/435 only for the evidence actually obtained; then start 339 under parent 338. Guidance 418–421 follows cloud acceptance 345.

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

## Execution record — 2026-10-13

Human override: no supported assistant session is available now. The human will
perform the named-host image/action check later and explicitly authorizes marking
this task complete after the other gates and deployment; retain that criterion as
unverified, not passed. No other acceptance or cleanup is waived.

Baseline: clean main029961eabe0d1b06245d105ce4f521c6077ef356. Authoritative paths
remain actual OAuth MCP/IDE/native admission and Cookie-only dashboard BFF/preview
startup. PostgreSQL owns source/catalog state; coordinator/native generation and
roles own admission. Commands are never replayed on unknown outcomes. Verification
files remain outside source/D1. Docs impact: testing.md and acceptance/task/parent
records; public product semantics remain those of429–440.

Preflight: sandbox cannot access Doppler keychain or Docker socket; approved
execution passed cloud preflight and Docker29.8.1. Actual Auth/Platform both serve
266901712ee65fa401b66418d2d65a3ae89980a6, contract1. Read-only provider inventory
confirms old BROWSER and BrowserQuotaLedger namespace0d18c4b8db8047f1844b95e64528f098,
coordinator04b1d0f22e3e46cc892d54193cca0e39 and native sandbox
ed09350c2a0940cf8ac2bff08bdb472a. The first quota object page contains16 stored
objects; pagination/actual rows still require inspection. No deletion or rollout
has occurred. Existing coordinator getter requires an active lease and cannot
serve as non-waking historical inventory; do not acquire customer Project leases
for this audit.

Costly-run plan: migrate retained cloud drivers to current additive status/start
contracts, run selected native/affected harness proof, then one fresh repository
gate. Cheaper protocol fixtures cannot prove actual Chromium/D1/Container races.
All native targets are disposable owned local fixtures using existing image and
clocks; cleanup is their existing receipt-owned teardown. For rollout,433 requires
a temporary exact-old-revision drain candidate retaining all source/lease/preview
owners and v1–v9, refusing acquisitions before provider access. Inventory and
settle only old ownership, then guarded App catalog migration and full matching
development publication. Preserve unknown ownership rather than deleting it.
Transient checkouts/operator/profiles/logs are removed after redacted receipts are
recorded. No incident/customer source mutation or production deployment.

Research: official Browser binding API (updated2026-10-12) distinguishes exact
getSession/null and closeSession closing/closed; disconnect/empty list is not
settlement. Official legacy DO migration docs confirm deleted_classes permanently
removes namespace data. Playwright Docker guidance requires matched binaries and
system libraries; pinned1.63.0/image1243 and Wrangler4.147.0 remain unchanged.

Focused harness28/28 and tooling typecheck passed. Temporary drain candidate
cfd76552632d33c0c6f9b1c448562dc136a099ed is derived solely from the serving old
release, with acquisition registration/refusal and private Service-Binding-only
read-only quota/coordinator/session inspection. All source/lease/preview owners,
bindings and v1–v9 are retained. Typecheck and4/4 actual router refusal tests passed;
it is not yet published. App reference count is0 and the exact old descriptor is
505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0.

First native failure: selected unchanged Playwright/Basic/App fixture run uses
image sha256:09775ae22ffde8b449d97538303cd05ae5ae70b5fc8e229a6fb8532bc97dbd3c.
Basic prepared-source observation timed out at30021ms against its30s outer clock;
native receiver subsequently reported outcome unknown after deadline. Basic file
aggregate3/4 passed over282684ms; other selected files/cleanup are still running.
Last confirmed boundary is actual active-start/stop/replacement native execution;
the first failing assertion is the prepared-source observation fixture deadline.
Hypothesis: this unchanged fixture's failure depends on preceding native scheduling
or late execution, rather than the acceptance-only harness diff. Falsifier: the
same untouched fixture also fails in isolation after exact owned cleanup. Next
experiment is that one original selector, with unchanged clocks and no product
patch, after this run settles. Do not start a full gate or deployment/image build
while owned native work/cleanup is unresolved. This is one focused reproduction,
not a retry campaign or timeout justification.

Interruption reconciliation: the run ultimately finished4/10 passing,6 failing,
3116.19s. App's180s and four Playwright30s clocks expired; global teardown reported
a20s Docker removal acknowledgement timeout for exact target
6366beab57d329b0a09c6de237bc41c496181eeaf02fb0984fc815a8a49a1423. Read-only
inspection now proves that target and all ten exact main/sidecar names from this
run absent; no owned native/workerd process remains, only the pre-existing
PostgreSQL is running. Teardown attempted and completed unique-image removal;
unrelated old tags/proxies are untouched. Host power logs confirm clamshell sleep
16:32:37–17:35:57 with repeated maintenance wakes, explaining later clock/cleanup
delays without any runtime timeout change. The earlier Basic30s failure precedes
sleep and still needs the unchanged isolated experiment. Use a command-scoped
idle-sleep assertion for subsequent owned runs, removed automatically on exit;
no Docker restart, broad cleanup, product clock or source-fence change.

Unchanged isolated Basic observation passed1/1 (three unrelated cases unselected),
16.37s test /21.18s runner, same exact image/clocks,3 owned creations and zero
residue. This supports scheduling/host conditions rather than a demonstrated
product defect; it does not convert the failed combined run to a pass. Next final
native candidate run repeats the original three selected files while awake, with
no product/test changes; it must prove all10 selected cases and exact cleanup.
Only after it settles cleanly run the fresh deterministic repository gate, then
the mandatory drain and matched development rollout/hosted selectors. No timeout
increase, extra retry logic, global worker cap or weakened assertion.

Final native prerequisite run passed10/10 across all three original files,
313.39s runner /302.79s tests,22 owned creations and zero residue, unchanged image
and clocks. This includes ordinary/failing/canceled/missing-browser commands,
the actual discovered PNG, Working App/D1/preview authentication, active-only
concurrent/repeated start, stop/replacement fences and non-waking prepared-source
observation. Clean harness/config29/29, tooling, architecture, test conventions
and docs passed. The cleaned acceptance-only candidate is now credible for the
required fresh `corepack pnpm check --force --summarize`. Question: do all ordinary
repository contracts/runtime/DB/build/static lanes remain valid? Focused/native
proof cannot establish the full graph. Target is local deterministic workerd/
Testcontainers with existing owned cleanup, no provider/cloud/resource mutation.
The temporary drain inspection was bounded/redacted after current types review;
its final exact release is dbb29ecc955f0569c7192d4596a8fc9fe042b4e6, with no
debugger URLs/credentials/page data returned. Old source/lease/preview code stays
unchanged. No transition has been deployed yet.

First fresh deterministic gate passed32/32, zero cached,3m44.365s; retained summary
`.turbo/runs/3KepxNcTFXKsNzMb7e5wKesMwfd.json`. PostgreSQL524/524 and root357/357
passed. Final hosted no-wake driver additionally reuses the existing scoped private
source-control inspection fixture for actual active UUID → cold/null generation,
destruction attribution and unchanged subsequent recovery evidence. It performs
no fault write/release/stale mutation; its exact Worker/ownership receipts close
under existing owners. No product implementation changed during this harness
review; final tooling/static proof covers the driver.

Next costly operation: publish temporary drain release
dbb29ecc955f0569c7192d4596a8fc9fe042b4e6 using the established development launcher
with `--platform-only --servers-only`, retaining v1–v9 and BROWSER/quota/close
owners. Question: can every old admitted quota/coordinator/session ownership be
settled before v10? Source-level refusal and REST API namespace counts cannot
answer actual stored DO rows; private read-only RPC is required. Target is only
api-dev, with the old exact source/runtime/image inputs and standard budgets;
Auth/Dispatch/preview/dashboard stay at their current revisions for this phase.
Do not retry uncertain publication. After confirmed live version, use one owned
loopback remote Service Binding for paginated exact inventories and session reads.
Unknown acquisition/closure blocks final deletion/publication. Remove the local
operator and transitional checkout only after bounded reconciliation evidence is
recorded; final matching rollout removes its temporary RPC export.

Interrupted drain publication reconciliation: no deploy/push process remains.
Provider version/deployment history and /ready confirm source still2669017 and
v9 browser bindings. Only the acknowledged secret-sync version
6bc75dd5-938d-4f1a-b651-db4b234daa1e (100%,21:51:16Z) was published; no drain
source upload version exists. Pinned Wrangler's sanitized log ends in container
image preparation202 at21:54:01Z, before Worker publication. The already uploaded
source-map artifact remains owned at `vibeeasy-worker-maps-T5f3vb`, debug ID
bf73560f-9306-547e-9ce2-281a5c45d735. Resume only the final Wrangler publication
step with these exact bytes/config and allowlisted deployment environment; do not
repeat secret synchronization, map injection/upload or the whole launcher. Image
content hashes and existing container applications are reconciled by Wrangler;
no Project operation, source reset or v10 deletion is admitted in this phase.

Resumed exact-byte publication succeeded: Worker version
e51b3be8-19f3-4387-9a17-58597ac6f273, serving dbb29ecc955f0569c7192d4596a8fc9fe042b4e6.
Authenticated disposable-identity proof passed: four acquisition routes410/no-store,
no browser MCP discovery, retained close404 through ordinary ownership validation,
no Project/source/native creation and exact identity cleanup. One read-only loopback
operator52519 is owned for this audit. First complete inventory attempt failed on
its existing15s read clock; proxy reports provider internal references
7eij430le22sm349cktj3ej9,2plf8vnfr26m92v4htoa7img,3h1jl74kq5p4tbsairas93pg.
No receipts were finalized; no namespace deletion or App migration occurred.
Read-only cardinality confirms397 coordinator objects. Hypothesis is one unavailable
RPC/provider read rather than empty ownership. Next cheapest experiment: inspect one
exact known quota object, then checkpoint private progress/failed-selector receipts
in the collector before another bounded scan. Keep15s clock unchanged; unavailable
or incomplete inventory blocks v10. No customer compute/source is contacted.

Incremental inventory preserved16 quota objects/8 retained rows, zero
acquiring-without-session claims. At coordinator268/397, the private RPC failed
with peer WebSocket1006; prior records show zero active observers. Resume only
unread selectors from the private receipt, with the same15s read bound; do not
repeat settled reads or delete accounting. Binding exact getSession for one
receipt returns provider "Session not found (status=404)" as a thrown remote
error, despite current documentation/types describing null. Generic loopback500
is not accepted as authoritative absence. The documented exact HTTP GET session
endpoint with test credentials returns401/code10000. Attempting read-only dev_ops
credentials was rejected by automatic approval review as an unauthorized credential
switch; human approval requested explicitly. No switch executed, no close/reset,
App catalog mutation or v10 deletion has occurred. Session proof remains pending.

Human authorized exact read-only session checks with existing dev_ops credentials;
that request also returns401/code10000, so no HTTP closure evidence was obtained.
Partial resume reached370 coordinator objects before503 at exact selector
f2c108ca5809481104fcfdc7445975ee4b677649aaae76ad31b1d6716433e731. Reassess
inspection transport rather than repeat the broad scan: isolate this one read,
then finish only27 missing objects if it succeeds. Local proxy hot reload adds
bounded session-error metadata only (never page/debugger URLs); exact native
getSession reports Error, message `Session not found (status=404)`, no structured
status/code, remote error marker. This is provider404 evidence, distinct from the
loopback HTTP500/502, and must be recorded as observed binding behavior rather
than documented null. Generic errors/401/503 remain unresolved and never count
as absence. No session mutation or ownership deletion has occurred.

Fresh owned inspector transport completed all397 coordinator objects; zero active
observers. All16 quota objects contain8 retained rows and zero unidentified
acquisitions. Exact native getSession reads for all8 distinct receipt-owned IDs
report explicit provider `Session not found (status=404)`; every other error is
rejected. This observed native absence reconciles each ownership without a close
mutation; generic proxy502 is never the oracle. No account-wide session list,
customer workspace mutation or fixed expiry assumption was used. Reconfirm the16
ledgers and all session-bearing coordinators immediately before publication;
leave coordinator legacy keys untouched. No retired browser override keys exist
in development operator configuration.

Next admitted mutation: existing Drizzle migrator applies only pending0029 in
the development database. Fresh read-only preflight shows29 applied migrations,
zero App-v1 Project references including archives and the exact old descriptor.
The migration's table lock/zero-reference/descriptor guards must hold atomically;
no source edits or Project deletion. Then matching `deploy:development` publishes
Auth/Platform/Dispatch/preview/dashboard at029961eabe0d1b06245d105ce4f521c6077ef356,
including native image and retained immutable App artifact, and applies only the
retired quota v10 deletion. Question: do actual deployed provider bindings/image,
serving revisions and template catalog match the locally accepted replacement?
Static/native proof cannot establish deployed inputs. Development only, existing
standard-2/budgets and exact mapping launcher, no production rollout. Inspect
unknown publication outcomes before replay; fixture-owned hosted cleanup follows.

Final drain reconfirmation passed24 exact reads: all16 quota ledgers plus8
session-bearing coordinators match their retained receipts, with zero observers
and all8 sessions authoritatively absent by observed native404. Private bounded
receipt SHA256876a3c27d5165b22c9b8cf884eef893c2559a580094fd2587708ee5ef2adbe3a.
No close replay was necessary; legacy coordinator entries remain untouched.

Guarded Drizzle0029 completed, read-only journal30 and exact new immutable App-v1
source_ref confirmed; references remain0. The source guard/trigger is retained,
no Project source upgraded/deleted. Matching full development rollout is admitted;
loopback inspector stopped before it, drain checkout/receipts retained temporarily
until final provider revision/namespace verification.

Next costly acceptance: select only hosted
`container-verification.cloud.test.ts` first. Question: does the matching deployed
native App signup/login/D1/image plus human Available/click/frame/HMR/reuse and
actual inactive generation/no-wake path work together? Local proof cannot establish
external ingress/cookie/BFF/provider inputs. OAuth synthetic identity, exact owned
App Project/native verification directory and existing scoped private inspection
Worker are the only resources; existing World/receipt cleanup owns teardown and
unknown-outcome handling. No real-host inference check (human deferred), production
deployment or customer/incident source action. After this settles, select retained
browser-loop, workspace-readiness, preview-private-boundary and Basic-source/Live
journeys for their distinct negative/plain/exclusion/security evidence. Stop on
first failure and diagnose the first boundary; clocks unchanged.

Full development rollout completed: Auth17ae4400-8b65-4185-bf9e-c625b31a448c,
Platform39f09f57-100e-4d39-ac44-8ded453665e9,
Dispatch06dd0aa0-532a-4519-a2e5-d6bd53b15d3a,
preview1c331283-4ebe-4ee7-a6b3-bb4fd5628437,
dashboardc161ffb0-aed2-406d-944c-eb99bd5c135e. Actual /ready Auth+Platform confirm
029961eabe0d1b06245d105ce4f521c6077ef356/contract1. Read-only provider settings
confirm compatibility2026-09-21, no BROWSER/BROWSER_QUOTA bindings, retired quota
namespace absent, all five surviving DO namespace IDs unchanged. Deployed native
image8e52e24ba4ef509e77983db01d135b6b828c01a2aaa861db6cdee242ab3f2a90;
build image9397383722337d59d97b9aefd79dd065078a10bc3ad7c8e9e0b20eeecafa28af;
migration image6840bf325726e0366c18c16e6f76de108fe3ab30d5649ca801d0e80dd1534491.
Both new images prepared successfully, no deployment retry/timeout change. Dashboard
App route asset `_dashboard.projects._projectId.app-B7oZsuPH.js` uploaded with exact
source maps. Temporary drain RPC is replaced by final source; private ownership
receipts remain temporarily for cleanup audit. Fresh tooling typecheck passed.

First hosted integrated run failed1/1 in134.87s; exact owned Project
prj_01m4vp1gk9ex9sq48dbc3y92jv/user/operator cleanup completed22:29:32Z. Actual
native image matches8e52e24b. Last successful boundary: exact App source,
prepared-source/no-role status, dashboard Available with no automatic requests,
human click200/private frame Sign in and one role. First failure: finite native
App script returned known completed exit1, no timeout/truncation; generic catch
hid its phase. No source/release/reset was reached. Hypothesis: ordinary native
App interaction/query lifecycle causes script failure; pure launcher availability
is not established by this failure. Add bounded owned phase/error classification
(no URL/body/password/stack), extract the same script for reuse, and add a separately
selectable login-sized real App fixture as debugging.md requires. Keep the complete
integrated journey/assertions, all clocks and product code unchanged. Next exact
experiment selects only `authenticates a native App session`; cheaper local proof
cannot reproduce deployed App/D1/network conditions. Normal World owns synthetic
Project/user/runtime/run-directory cleanup, no checkpoint/release/physical reset.

Login-sized selector failed1/1 (integrated test unselected),79.99s, known completed
native exit1 at `phase=observations error=AssertionError`; signup/protected note,
local cookie, signout/signin/reload all reached their assertions. Exact Project
prj_01m4vp8h1ge48vccqcdzwra2xg and identity cleanup completed22:32:29Z. This
rejects failed login as the first boundary. Next cheapest hosted experiment keeps
the same selector/script and distinguishes pageErrors, exact localhost GET
Notes/session net::ERR_ABORTED query cancellations, and other failed requests;
all remain failures until evidence proves their classification. Only fixed names
and counts enter diagnostics; no bodies/URLs/errors/credentials. The App's source
explicitly cancelQueries() after authentication transitions, a falsifiable cause
of expected client aborts. No auth-origin/cookie/provider/product patch, timeout
increase, hidden skip or weakened assertion.

Classifying reproduction failed1/1,73.86s; cleanup complete22:34:24Z for exact
prj_01m4vpc4rgexasmp4s2bs85tbq. Observed pageErrors0, exact queryAborts11,
otherFailures1. Expected query cancellation explains most but not all observations;
do not allow the remaining failure blindly. Source and pinned App TanStack5.104.1
consume AbortSignal for Notes and call cancelQueries before private-cache removal.
[Official cancellation docs](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation)
confirm that consumed signals abort fetch. Next narrow read/fixture-classification
adds only fixed method/resource/phase/abort/local/path-index labels for the remaining
one failure, without raw URL/body/error. Same legitimate hosted fixture/clocks and
all failures still rejected; no speculative product correction. This new evidence
must determine whether a real failed auth operation or expected navigation abort
exists before any assertion correction/full acceptance. Owned cleanup is settled.

Final classification reproduction failed only the original all-failures counter,
71.27s: pageErrors0, queryAborts9, otherFailures0; exact owned
prj_01m4vpfr0zee4bbhvhngenmv7f cleanup complete22:36:20Z. The earlier one other
failure did not recur and remains rejected by the corrected fixture; it is not
silently classified. One coherent harness correction admits only net::ERR_ABORTED
for exact localhost GET Notes/session endpoints, preserving every page error and
other request failure. Add actual signup/signin/signout200, note-save201,
post-signout protected401 and reload Notes200 assertions; UI/cookie/persistence
assertions remain. Generic shared native example/product code is unchanged.
Temporary phase/counter/error-label prints and helper diagnostic parsing removed;
script syntax passes on the clean candidate. Keep the focused App selector as
proper reusable real authentication coverage. Next required focused run proves
that correction; if it fails, return to first-boundary diagnosis. Then full selected
integrated/retained hosted acceptance and final fresh deterministic gate, with
existing exact cleanup. No timeout/retry change or production publication.

Clean correction focused run failed1/1,79.57s; exact
prj_01m4vpkj2nfcfbvhbje8kbt8vf cleanup completed22:38:31Z. New strict HTTP/privacy
assertions and retained unexpected-request counter now lack phase context, so do
not infer which failed. Restore temporary bounded phase/remaining-request labels
for one focused diagnosis, preserving them until the corrected candidate actually
passes before cleanup. No additional behavioral correction or broad run admitted.
This is the first unsuccessful harness correction; product/auth/source code stays
unchanged. The other request remains a real unresolved observation, never ignored.

Focused corrected App selector passed1/1,89.23s with real auth200, note201,
post-signout401/reload200, protected UI/cookie persistence and actual PNG/image.
All unexpected requests remain fatal; fixed endpoint read cancellations alone are
admitted. No provider/product change. The preceding clean failure remains recorded
as unclassified, not overwritten by this pass. Retain only bounded failure-context
formatting in this synthetic acceptance fixture as intentional test reporting:
production rollout diagnosis needs exact owning phase without dumping argv,
credential-bearing assertion text, URL, response body or native stack. It is not a
product log/telemetry probe or debug override. Current actual script and full
assertions remain identical across focused/integrated tests. Final selected hosted
run selects all five planned files (six cases), serial existing runner with bail1;
new evidence is focused real success and matched rollout, not a timeout increase.
Any remaining unexpected failure stops that run for its first classified boundary;
no repeat-until-green campaign. Existing World/receipts own exact cleanup.

Debug cleanup before final gates: owned loopback inspector52519 is stopped/absent.
After acknowledged final rollout and provider retirement checks, verified exact
private drain receipt digest, then removed transitional checkout
`/private/tmp/vibeeasy-task434-drain.72cPFj` (including receipts/probes/copied
current types/scratch tests and private git), without following its infra backend
symlink. Removed only exact old interrupted map artifact `vibeeasy-worker-maps-T5f3vb`.
Bounded redacted drain evidence/digest remains in this task; coordinator evidence
keys and unrelated resources are untouched. New deployment maps were cleaned by
the standard launcher. Standard build/native image caches are intentionally retained,
not active debug processes. Hosted fixture ownership remains active only for the
selected run and will close through its established receipts.

Final selected suite stopped at Basic1/1 failure,217.20s; four other files did not
execute. Real hydration/check/install/Working/HMR, native temperature interaction,
image, checkpoint and archive exclusion passed. Exact owned
prj_01m4vpvyx2f71ray66s2w6765w cleanup and release receipt verification completed
22:45:17Z, zero failures. Read after attributed physical reset failed
workspace.source_continuity_unknown/error c9efe565-19d7-4416-b557-dc49d2f17fae.
The initial post-checkpoint cleanup-command hypothesis is incomplete: existing
Task416/active recovery contract explicitly makes owned_test_reset sticky-risk,
so the inherited Basic dirty-reset→automatic-restore assertion is obsolete even
without that command. Do not weaken the protective fence.

Reuse Task416's exact supported proof in the Basic driver: while the image still
exists outside source and after exact checkpoint/archive inspection, close the
Working page, observe actual idle retirement through the existing scoped private
SourceControl fixture, assert verified_retirement/no risk, then ordinary source
read restores the exact saved tree and read_image proves the image absent. The
normal verification helper cleans its exact directory afterward; no mutation
occurs between save and verified retirement. Preserve the distinct uncheckpointed
case at the end: warm edit/read, one owned physical reset, ordinary recovery must
fail source_continuity_unknown while the durable checkpoint and Live remain exact.
This retains clean recovery, ephemeral loss, new-source protection and production
assertions under current semantics, rather than replacing real paths with mocks.
No source/coordinator/runtime/provider change or new reset authority. Use the
existing90s idle condition +330s checkpoint owning bounds from416 unchanged, not
an arbitrary sleep/timeout increase. Focused Basic hosted run is required after
review/type/static proof; its actual provider retirement/recovery cannot be proved
by unit expectations. Existing SourceControl and release receipts own exact cleanup.

Concurrent human planning commit e3529f94 adds441–448 and makes442 next, while
explicitly preserving already-admitted434 work/cleanup. Preserve that priority;
do not advance the queue to418 over it or implement442 inside434. Serving code
remains029961ea; e3529f94 is documentation/policy only. Follow its updated
error contract in the acceptance fixture: fixed phase/resource context plus the
bounded original exception message, with exact synthetic password and observed
session-cookie-value redaction; no script/stack/body dumping. Script syntax/static
proof covers this reporting-only edit; final hosted App proof will execute it.
Existing generic product/native error propagation remains the separately queued
443/445 concern, not falsely claimed fixed by this test harness.

Focused Basic updated driver failed1/1,184.93s at native verification; cleanup
reported1 unresolved ownership. Exact Projectprj_01m4vq8py7ff0bm2x8a858j7sr
(internal01a13774-5bc7-7bc0-ba0b-a8520a891f38), run e2e-6e10394169d4,
error3569a152-1338-43c8-87f0-a37803734eec/operation
a6f3aa0b-9f31-4dc3-864d-113be7b825fe. Existing development diagnose finds the
correct029961ea event22:51:46.152Z,120ms, but no underlying cause in its current
projection. This is partial evidence, not permission to clear the recovery fence.
Stop further cloud runs while cleanup is unresolved. Match original private
receipt by Project UUID (release helper runId is uninitialized until a control
Worker is created); inspect exact Project/deployments/provider execution read-only
before any cleanup retry. Retain failed-state/owner receipts. A cheap script syntax
check caught a reporting-only template-literal typo; fixed before any App cloud run.
Native verification's finally cleanup may mask a primary callback failure; preserve
both as causes before another test, per the updated error contract. No fence/reset
repair or broad provider replay is authorized.


## Settled handoff to the newly prioritized diagnostic sequence

No further434 cloud run is admitted until the earliest native/callback failure is
observable. Private receipt inspection found recovery48fa28e4-4e17-458c-a528-78032337dccc,
blocked/native_barrier_required, source generation9, native-effects owner epoch49;
compute starting, actual native generation2c3a9758-656d-42c4-abbf-f5412f4bc42b,
no destruction receipt. Never cleared the fence or replayed development work.
Read-only PostgreSQL/provider inventory proves the failed owned Project had no
releases/candidates/build artifacts/production DB. Explicit fixture cleanup then
succeeded through existing attributed authority22:57:41Z; exact workspace/user
ownership checked first. Final read-only checks prove both Basic fixture Projects
absent and provider instances stopped. Four matching no-control-Worker receipts
removed only after that proof. Private source-control inspection Worker/operator
closed normally. Native helper now preserves primary + cleanup causes instead of
letting finally replace the first failure; cleanupAcceptance returns originals and
Basic preserves its primary with targeted diagnostic redaction. Focused harness
regression33/33 passed (initial5 loopback EPERM cases reran with proper permission),
current tooling/docs/conventions passed. No product runtime/fence/error implementation
was changed to make hosted acceptance green.

| Boundary | Actual evidence / remaining gap |
| --- | --- |
| Deterministic/native | Fresh32/32 zero-cache gate on original acceptance candidate; native10/10,22 owned creations/zero residue; current harness33/33 and static pass. Final fresh gate follows resumed credible hosted candidate. |
| Development rollout | All five applications deployed at029961ea, exact native/build images, App0029 guarded catalog update and safely drained quota v10 verified. Later e3529f94 is policy/planning only. |
| App/native/image | Focused real signup/login/Notes/cookies/PNG/MCP image passed; later reporting-only change awaits final full hosted proof. |
| Human preview | First integrated run passed prepared/no-role Available, no automatic startup, explicit click200/private Sign in frame/one role. Same-D1 human login/HMR/reuse/inactive generation refusal remains unexecuted. |
| Basic/retained paths | Working/API/HMR/native conversion/image/archive exclusion passed before stale dirty-reset recovery refusal. Corrected verified-retirement/full Live/dirty-fence journey hit a distinct native recovery blocker; remaining four-file cases did not run due bail1. |
| Actual assistant host | Unverified; explicitly deferred/waived for task closure by human. Never called a pass. |
| Retirement/cleanup |16 ledgers/397 coordinators/8 exact native404 sessions,24 reconfirmed reads; quota namespace removed, other namespaces unchanged. Exact failed fixtures now settled, no owned active runtime/operator/control Worker remains. |

Task434 and parents428/435 remain open because hosted gates besides the deferred
host check are incomplete. New human priority makes442 next, followed by443–448,
then resume434 and418. Do not overwrite that priority or claim diagnostic changes
already deployed. Debug residues: temporary drain checkout/maps/scripts/receipts,
owned probe logs and operator processes removed; final fixture failure reporting
and regression tests intentionally retained under tests/cloud; ordinary build/native
image caches and shared inactive provider DO evidence retained by their existing
owners. No unresolved owned cleanup; runtime failure causality remains unresolved.

Human handoff: next task will start in a new conversation.442 remains queued;
only its required context was inspected here, with no442 implementation changes.
434 changes remain uncommitted for review/resumption.
