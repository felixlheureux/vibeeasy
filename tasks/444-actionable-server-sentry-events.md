# Task 444 — Send Meaningful Server Errors to Sentry

**Status:** Complete locally — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [443](443-native-error-propagation.md). **Next:** [445](445-actionable-rest-mcp-errors.md).

## Task-size gate / goal

One outcome: Auth/Platform Sentry events explain server failures with real redacted messages and linked causes. Two milestones across their existing capture adapters and the central reporting decision. No frontend or new instrumentation platform.

## Engineering-quality gate

**A/B:** existing Platform Telemetry.capture and Auth HTTP/RPC owners → sentry.ts adapters → pinned Sentry SDK. Keep current release/debug-ID/source-map upload and lifetime handling.
**C:** one occurrence retains one server-owned identity and causal chain. SDK delivery problems never replace product failures; isolate concurrent requests and report delivery failure through an independent bounded sink without recursive capture.
**D:** preserve redacted failure text, error type, cause/aggregate relationships, useful stack/function/module data and operational context. Keep request/body/header/cookie/user/session/console instrumentation disabled. Source-map credentials never enter runtime.
**E/F:** pinned @sentry/cloudflare 11.6.0 supports LinkedErrors; inspect its event mechanisms before editing beforeSend. Retain existing collection settings and log bounds, not blanket generic substitution. No SDK upgrade, sampling/timeout increase or new environment option.
**G:** real SDK transport envelopes → positive cause/message assertions plus canary exclusions; classification owner → operational blocker capture vs ordinary validation silence; exact artifacts → retained source-map metadata. No UI/Form.

## Context / current gap

Read AGENTS.md, docs/{README,architecture,code-architecture,beta-defect-runbook,configuration,testing,debugging}.md, parent 441 and TEMPLATE.md. Inspect apps/{platform,auth}/src/sentry.ts and their capture callers/tests; contracts/errors.ts reporting metadata; actual release/source-map harness.

defectException and beforeSend both overwrite every exception value. Platform's top-level reporting flag alone suppresses source-continuity/recovery blockers from Sentry. Handled does not mean diagnostically unimportant.

## Implementation playbook

### Milestone 1 — preserve the exception event

Replace generic message copies/reconstruction with bounded targeted redaction of meaningful exception evidence. Preserve linked exception mechanism/parent identity and valid first-party source-map coordinates. Keep the actual SDK integration and capture owner; do not add a global catch-all or instrument customer apps. Reuse existing appropriate helpers within application boundaries; no new general observability package.

### Milestone 2 — capture actionable operational failures

Separate public error/retry classification from operator reporting policy. Capture unexpected provider/native/DB failures and workspace source/recovery blockers that require intervention, including when mapped to a handled domain error. Keep ordinary invalid input, access denial and expected not-found outcomes quiet. Group repeated occurrences by real defect/reason and source evidence, not random error IDs or a universal generic label. Retain one occurrence correlation across 443's source/caller boundary.

Audit the existing Auth unexpected HTTP/RPC hooks for fixed-cause replacement and raw console logging; use the same diagnostic policy there without logging credentials. Do not classify every customer syntax/exit failure as a platform defect: preserve useful operator evidence with truthful category/severity.

## Verification / recovery

Platform: corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sentry.test.ts src/observability.test.ts. Use the verified Auth tests/sentry.test.ts and root tests/server-sentry-artifact.test.ts commands below. Inspect actual SDK envelopes for different root messages, linked causes/AggregateError, type/frame preservation, source/recovery blockers, normal validation silence, concurrent isolation and rejected transport.

Positive diagnostic retention is required alongside credential negatives. Capture acceptance is not provider ingestion. Focused → affected artifacts/types/architecture/docs → fresh corepack pnpm check; 448 retrieves hosted Sentry events. Update the runbook's “generic messages are deliberate” advice only with the new implemented behavior.


## Exact owners and implementation decisions

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). Expected owners: apps/platform/src/sentry.ts (defectException, platformDefectEvent, platformDefectCapture), the corresponding Auth adapter, Platform Telemetry.capture and canonical error reporting metadata. Trace actual Auth index.ts unexpected HTTP/RPC hooks. Adjacent edits must serve this same capture outcome; no new global instrumentation.

Before milestone 1, inspect the exact resolved Sentry SDK source and current transport tests. Record how LinkedErrors encodes cause/AggregateError parent relationships, how beforeSend receives them, and which debug IDs/frame fields match the existing artifact pipeline. Reuse 442 projection/redaction semantics without a browser/backend-crossing dependency or new package.

1. Remove **both** destructive stages: generic exception copying and generic beforeSend replacement. Fixing only one leaves the same loss. Retain meaningful custom Error names and nonsecret messages, source frames/function/module coordinates and supported exception relationship/mechanism fields. Do not rebuild a list that drops all but the top exception.
2. Bound and redact every emitted exception node and selected context, preserving their relationships. Keep collection settings restrictive: no automatic request/body/header/cookie/user/console collection, frame variables, replay or broad context dumps. Do not strip useful exception evidence merely because request metadata is excluded.
3. Write a short explicit reporting table in code/test evidence before changing policy: ordinary validation/access denial/not found; genuine platform/provider/DB failure; workspace source-continuity/recovery blocker; user application compiler/test failure. State sink/severity/reportability independently of public code/HTTP/retry. A broad “all errors with cause are defects” rule is insufficient.
4. Retain one occurrence owner across 443's origin/caller boundary. Repeated separate failures of the same defect should retain grouping-relevant type/message/source, with error_id/operation_id as correlation tags, not a unique fingerprint. Distinct underlying reasons must remain distinguishable. Do not add random identifiers to the message.
5. Audit only the existing Auth capture entrypoints for fixed cause replacement/raw console handling. Include a bounded catch inventory stating fixed/already correct/not relevant with evidence. Preserve expected authentication outcomes; do not log request credentials or broaden auth behavior.
6. Inspect the actual asynchronous capture lifetime. Capture returned/queued does not prove flush or ingestion. A rejected SDK transport must not replace the product error, create an unhandled rejection, or recursively re-enter Sentry; retain a bounded diagnostic in an independent functioning sink.

Milestone 1 exits when a real SDK transport envelope preserves meaningful linked exception data and artifact identity. Milestone 2 exits when the reporting table and capture/lifetime cases pass. Map uploads and successful capture calls alone do not satisfy either milestone.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 444-A | Two different server root causes with a repeated-type nested chain, through both Auth and Platform adapters | Actual SDK envelopes retain distinct messages/types and cause order/relationship; no generic defect replacement at either transformation |
| 444-B | AggregateError through the actual SDK integration | All bounded retained children associated with their parent; mechanism/exception identities consistent after filtering; truncated branch labelled |
| 444-C | Compiled first-party failure with injected debug ID/source map | Envelope retains artifact filename, line/column, useful function/frame and matching debug metadata; current artifact check succeeds without fabricated source coordinates |
| 444-D | Reporting table exercised through capture callers | Ordinary validation/auth denial/not found stay quiet; actual operational source/recovery and platform/provider failures reach the intended sink; user code failure not mislabeled as a platform defect |
| 444-E | Same occurrence crosses owners; separate equal failures and concurrent requests | Intended capture count, stable grouping inputs, distinct occurrence IDs and isolated request/Project context; no global shared request scope |
| 444-F | Useful error with credential canaries in message/cause/stack and request/body/header context nearby | Useful error text survives; serialized full envelope has no canary/payload/customer-source snippets, automatic request data or tooling token |
| 444-G | Transport rejects, capture helper throws or invocation finishes before async work settles | Product outcome/cause unchanged; correct supported lifetime owner used; independent bounded fallback where available; no recursive SDK call or delivery overclaim |
| 444-H | Existing Auth unexpected hooks, including any necessary fixed-cause/raw-console correction | Original failure visible with bounded redaction through the actual owning hook; normal auth semantics and secret exclusions unchanged |

## Exact focused proof and handoff

From repository root:

~~~sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sentry.test.ts src/observability.test.ts
corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.config.ts tests/sentry.test.ts
corepack pnpm exec vitest run --config vitest.root.config.ts tests/server-sentry-artifact.test.ts
~~~

Use actual SDK transport interception in these fixtures; a mocked captureException argument cannot prove beforeSend/LinkedErrors output. Extend the relevant Auth hook fixture if 444-H is not reached by the adapter tests. Report exact discovered counts and case names.

Handoff to 445/447/448 includes 444-A–H mapping, both before/after adapter envelopes, reporting table, exact capture/lifetime owners, resolved SDK version, retained frame/debug-ID fields and unverified hosted grouping/ingestion. Update current docs to describe implemented redaction/reporting accurately; preserve completed historical acceptance.

## Acceptance criteria

- [x] Server Sentry events retain meaningful redacted exception values/types and causal relationships. **Proof: 444-A/B.**
- [x] Relevant frames/debug IDs/source maps and bounded operation/provider correlation survive filtering. **Proof: 444-C.**
- [x] Actionable infrastructure/source/recovery failures are captured independently of public retry classification. **Proof: 444-D/H.**
- [x] Routine expected outcomes remain quiet and one failure does not create duplicate issues at every layer. **Proof: 444-D/E.**
- [x] Secret/payload exclusions, request isolation and nonrecursive delivery-failure behavior are proved. **Proof: 444-E/F/G.**
- [x] Actual SDK-envelope/fresh deterministic proof and current diagnostic docs pass. **Proof: 444-A–H.**

## Stop / report

Stop at server Sentry fidelity and reporting. No alert-rule changes, test notifications, tracing platform, frontend work or customer source changes. Report TEMPLATE fields, before/after event evidence, classification map, source-map proof, failure delivery, hosted gaps and debug residues.


## Implementation entry — 2026-10-13

Starting commit: `4db1c7dcde5d47d43afd43e98f9fc3d9853c0cfd`; clean worktree.442–443 are complete locally;434 hosted work/cleanup is preserved. Authoritative path: Platform `Telemetry.capture` → `platformDefectCapture` and Auth Hono/RPC hooks → `authDefectCapture` → isolated pinned SDK invocation. Reuse442's Platform projection, targeted redaction and capture map; Auth needs an application-local bounded exception copy (no cross-application dependency/new package). No durable state, admission, retry or product response changes.

Resolved SDK/core:11.6.0. Inspected installed `integrations/linkederrors`, `utils/aggregate-errors`, `client.sendEnvelope`, Cloudflare `wrapRequestHandlerWithInit`, `transport` and `flush`. LinkedErrors prepends children and uses `exception_id`, `parent_id`, `source`, `is_exception_group`; beforeSend must retain those fields. Cloudflare owns a two-second `flushAndDispose` through waitUntil. `sendEnvelope` and default buffer can swallow delivery rejection, so observe the supported transport/fetch seam before that loss. SDK queuing/flush is not hosted ingestion. Checked official11.6.0 release notes and Cloudflare context/waitUntil docs; no upgrade or new product timeout.

Reporting table before policy edits:

| Outcome | Console | Sentry | Severity/category |
| --- | --- | --- | --- |
| Routine validation/access denial/not found | No exception unless existing attached evidence | Quiet | Expected product outcome |
| Unexpected provider/native/DB failure | Bounded original evidence | Capture once | Error/infrastructure |
| Source continuity/recovery blocker | Bounded original evidence | Capture once independently of public retry | Error/operational blocker |
| User command/compiler/test failure | Existing restricted diagnostics; no arbitrary output | Quiet | Expected application failure |
| Handled provider availability/unknown effect | Bounded original evidence | Capture once | Warning/operational; unchanged retry |

Retain bounded redacted names/messages, cause/aggregate mechanisms, first-party compiled artifact coordinates/function/module, matching debug IDs and allowlisted phase/provider/origin correlation. Exclude requests/user/bodies/locals/source context, console instrumentation and arbitrary payload fields. Serializer safeguards remain code-owned; no environment options. Docs impact: architecture.md, code-architecture.md, configuration.md, testing.md, beta-defect-runbook.md.

Focused commands are the three exact commands above (Platform SDK/Telemetry, Auth SDK/real Hono hook, root compiled map). They require no hosted credentials.448 owns hosted grouping, symbolication and retrieval.

## Local evidence / final-gate entry

Focused final candidate: Platform `src/sentry.test.ts`12 + `src/observability.test.ts`28 =40/40; Auth `tests/sentry.test.ts`11/11; root `tests/server-sentry-artifact.test.ts`1/1 plus `tests/worker-source-maps.test.ts`2/2 =3/3. Commands: exact focused commands above; root affected command appends `tests/worker-source-maps.test.ts`. Both application `exec tsc --noEmit` commands passed; architecture322 source files and docs13 active/428 task docs passed.

Actual before/after output: a temporary esbuild/Node fixture imported the starting-commit adapter (`git show HEAD:apps/{auth,platform}/src/sentry.ts`) and the candidate, using the real SDK's intercepted transport. Both services emitted one event per fixture. Before: two `Error` nodes, each `Unexpected auth defect` / `Unexpected platform defect`, no linked mechanism or phase. After: two `ProviderConnectionError` nodes, `Archive checksum mismatch token=[REDACTED]` → `Restore failed`; cause mechanism `{type: chained, exception_id: 1, parent_id: 0, source: cause}`, parent `{type: generic, exception_id: 0}`; tags `error_id=synthetic-occurrence`, `phase=source.restore`. Full envelopes had no synthetic token canary. Temporary exact directory was removed in finally. This is actual emitted SDK content, not ingested provider evidence.

An added provider-field assertion initially exposed the SDK's existing context normalization-depth loss (meaningful messages passed, nested code/status/request identity became empty fields). Hypothesis confirmed by actual envelope; flattened selected `node_0_code=D1_ERROR`, `node_0_status=503`, `node_0_requestId=provider-request-1` now survive through Telemetry with positive assertions. No SDK normalization-depth/collection upgrade. Preliminary TypeScript failures were local helper/test typing errors and are corrected; focused and both affected type checks pass.

Auth catch inventory: Hono expected HTTPException<500 is already quiet/correct; unexpected Hono HTTP capture retains original error and console now uses a redacted bounded native copy with contained sink failure; escaping fetch replaces no non-Error value; validateToken RPC now captures original Error or primitive before rethrowing that exact original. Their diagnostic catch blocks preserve product outcomes. `/ready`'s health-status catch is not an existing Sentry capture entrypoint and remains outside this hook-only audit; no auth/provider behavior was expanded. Real hook proof uses the actual owning methods and real SDK envelopes, with narrow injected OAuth construction/app-fetch failures; it is Node adapter proof, not a new workerd OAuth acceptance claim.

Costly final-gate question: do all deterministic consumers remain valid for the final server-fidelity change? New evidence: all focused SDK/Telemetry/Auth hook, exact-artifact and affected type/static checks pass. Cheaper tests cannot establish repository-wide acceptance required by444. Target: existing local `corepack pnpm check --force`, normal serial policy, no hosted/customer Project resources. Existing fixture teardown owns test containers/temporary directories; inspect exact worktree/temporary artifacts afterward. No timeout, sampling, coverage, authorization or collection bypass.

First full-gate attempt failed before test lanes: Website `astro build` could not bind `0.0.0.0:9229` (`listen EPERM`) inside the execution sandbox; Wrangler also could not write its ordinary user log. This was an environment permission boundary, not a candidate test failure. The unchanged focused `corepack pnpm --filter vibeeasy-website build` with reviewed local execution permission passed (real server/client/prerender build); no patch, timeout or configuration workaround. That new evidence authorizes a fresh full gate under the same normal local permissions needed for workerd/Docker. Initial gate:2 successful/14 admitted, zero cached,9.66s; no acceptance claim.

## Required case ledger

| Case / acceptance criterion | Owner / test | Actual observed evidence | Status |
| --- | --- | --- | --- |
|444-A; criterion1 | Auth/Platform sentry adapters; `444-A/E retains distinct reasons and repeated-type cause order without occurrence fingerprints`; respective exact focused commands | Each real SDK event has ordered `Archive checksum mismatch` / `Database connection refused` → `Provider request failed` → `Restore failed`, all custom `ProviderConnectionError`, valid cause IDs, stable grouping inputs | Passed locally |
|444-B; criterion1 | Auth/Platform bounded copies and LinkedErrors; `444-B retains all bounded aggregate children and labels omitted evidence with valid parent identities` | `Observation refused`, `Cleanup refused`, `Original native refusal`, `Settlement failed`; errors[0/1] and cause sources all link to group parent0.20-child fixture caps fanout, labels `aggregate_limit` / `diagnostic_graph_incomplete`, retains referenced parent IDs | Passed locally |
|444-C; criterion2 | Both adapter beforeSend policies; root `server-sentry-artifact.test.ts` and `worker-source-maps.test.ts` | Actual esbuild artifacts with injected CLI debug ID: event image matches map ID and artifact basename; positive line/column/function; source map contains real adapter source; no canary.3/3 affected root tests | Passed locally; hosted symbolication448 |
|444-D; criteria3/4 | contracts `operatorReporting`, Telemetry.capture; `444-D exercises operator policy independently of public retry through Telemetry` | Validation/auth denial/not-found/command failure have zero events. Source/recovery blockers retain concrete cause and error severity while public expected/inspect_first stays unchanged. Handled provider failure has warning severity. Four events for four failures; repeated child capture no extra event. Customer syntax startup remains a console WARN, no defect issue. Selected actual provider code/status/request identity survive | Passed locally |
|444-E; criteria4/5 | Telemetry map and isolated request handler; concurrent fixture plus `444-A/E` and existing Telemetry wrapper tests | Independent concurrent operation-first/prj_first vs operation-second/prj_second contexts and occurrence IDs never cross envelopes. Same source/caller occurrence reuses capture ID; separate equal failures have equal exception graph and distinct IDs, no random fingerprint. Existing443 native origin/caller proof is preserved; origin_error_id survives SDK tags | Passed locally |
|444-F; criterion5 | Both native projection/beforeSend policies; `444-F bounds and redacts every node while excluding adjacent request/payload fields` and retained privacy fixtures | Useful `Backup denied`, `Signature expired`, `Connection refused` and Auth `OAuth key lookup failed` survive; password, URI credential, cookie, signed-token and adjacent header/body/source/output/tooling canaries absent from complete serialized envelopes.50 huge Unicode children produce <65,536-byte event list. First-party function retained; customer source frames/context excluded | Passed locally |
|444-G; criterion5 | existing waitUntil/SDK flush, supported fetch/custom transport seam and independent fallback; three parameterized failures + deferred lifetime fixture | Send rejection, flush rejection and SDK construction failure yield exactly one bounded nonrecursive fallback with occurrence identity. Original product error unchanged. Deferred transport is held by lifetime; throwing fallback does not create unhandled rejection or a recursive SDK event. Default transport rejection through real Hono hook preserves500 | Passed locally |
|444-H; criterion3 | Auth index.ts / entrypoint.ts owning hooks; first Hono fixture and `444-H preserves the original RPC and escaping fetch failures through Auth owners` | HTTP500 unchanged with redacted original console message; HTTP400/401 unchanged and quiet. RPC rethrows exact original JWKS error with linked storage TypeError; escaping fetch rethrows exact primitive. SDK events retain both useful reasons, omit RPC/fetch/caller token canaries. Two hook occurrences produce two events | Passed locally |
|444-A–H; criterion6 | Above SDK/artifact/type/static tests + required fresh full gate | Focused40/40 +11/11 +3/3; affected types/architecture/docs pass. Fresh full gate32/32, zero cached; no hosted improvement claimed | Passed locally |

During final proof review, the existing concurrent SDK fixture was strengthened before its full-gate test lane executes: distinct Project and operation context now has positive inclusion and cross-request exclusion assertions, alongside the existing distinct occurrence assertions. Clean focused40/40 passed afterward. No implementation, build or type input changed during that gate.

## Completion report — 2026-10-13

Implemented: meaningful targeted-redacted Auth/Platform Sentry exception graphs and selected operational metadata; canonical operator reporting independent of public retry; original Auth HTTP/RPC failures and bounded console copies; supported lifetime and independent nonrecursive delivery fallback.

Engineering evidence:
- Authoritative path reused: existing Telemetry/Hono/RPC capture owners and SDK adapters. No new service, package, global catch-all, product-request wrapper or customer instrumentation.
- Invariants/concurrency: original thrown errors/product responses untouched; request-local capture map and AsyncLocalStorage retain occurrence ownership and isolation. No business state, provider mutation, retry, source fence or checkpoint semantics changed.
- Config/constant ownership: private serializer safeguards remain code-owned; Platform reuses442's projection and redactor, Auth has an aligned local output boundary.32 nodes/depth8/fanout8/text16KiB/private budget64KiB; Sentry messages512 escaped bytes and at most60 compiled frames across the graph; selected event output bounded. No environment option, SDK upgrade, sampling/timeout increase or coverage reduction. Added the new Auth helper to the existing Biome include list.
- Contract/developer proof: operatorReporting is contracts-owned metadata without a public DTO/schema change. Real SDK transport envelopes, original Auth hooks and exact compiled artifact prove the same server outcome. No UI, provider-wide error framework or handwritten duplicate public contract.

Research: installed @sentry/cloudflare/core11.6.0 LinkedErrors/aggregate-errors, SDK normalization/sendEnvelope and Cloudflare request/transport/flush sources inspected; [official11.6.0 release notes](https://github.com/getsentry/sentry-javascript/releases/tag/11.6.0) and [Cloudflare context/waitUntil](https://developers.cloudflare.com/workers/runtime-apis/context/) checked. SDK child/parent identity is retained, selected fields are flattened before existing normalization, and supported transport interception precedes SDK swallowing. Documentation retrieval for some Sentry/Cloudflare pages was unavailable; pinned source and actual SDK proof establish those mechanisms. No upstream behavior was invented or dependency upgraded.

Tests: exact focused commands40/40 Platform,11/11 Auth; affected root artifacts3/3; both application types, architecture and docs passed. Fresh `corepack pnpm check --force` passed32/32 tasks, zero cached,4m40.46s with normal serial policy and reviewed local execution permission. The added Project/operation isolation assertions executed before the full Platform unit lane (12 Sentry tests in the complete gate). The prior sandbox EPERM failure and unchanged successful focused build are retained above; no failure is recast as a pass.

Failure/recovery evidence:444-A–H ledger maps all six acceptance criteria. Native/RPC original-cause and caller origin semantics from443 are retained, not reimplemented. Send/flush/construction/console fallback failures do not replace the original operation or recursively enter Sentry. Known customer compilation failures remain distinct from infrastructure defects. No ingestion/delivery success is inferred from queued SDK work.

Provider/cloud/AX evidence: deterministic SDK/compiled artifact and full repository runtime/DB/AX gates passed. No new hosted Sentry/Cloudflare rollout, retrieval, live grouping or source symbolication was performed;448 owns that required evidence. No customer Project was touched.

Docs impact: architecture.md, code-architecture.md, configuration.md, testing.md and beta-defect-runbook.md now describe implemented server redaction/reporting and separate local capture from hosted ingestion. Completed111–113/442–443/434 evidence is preserved.

Deviations: selected provider metadata uses flat bounded node fields because actual SDK normalization removes deeper context. No normalization/collection setting increase. Some upstream web retrieval failed; exact installed source and real transport/source-map proof were used.

Follow-ups intentionally not done:445 public actionable tool errors,446 dashboard exceptions,447 background terminal/cleanup causes and448 hosted evidence; no alert campaign, production deployment or source-recovery action. Next executable445.

Debug residues: temporary before/after fixture and compiled artifact directories removed by exact finally cleanup; private gate logs removed after the bounded failure/success evidence was recorded here. No temporary probe, bypass, secret fixture, test selection override or owned hosted resource remains. Standard build/test caches and ordinary Wrangler tool logs remain under their established tooling owners. Final tracked/untracked review contains only this task's intentional implementation, regression tests, Biome entry and docs/queue updates.

Final branch re-read: HEAD advanced to `d8e97c830efa054528727fe92735c2a03e436600` through concurrent documentation-only queue/performance planning commits. No implementation/dependency/runtime input changed. Their simplified queue and updated324–337 →434 →339–345 →418–421 placement are preserved;444's completed active row was removed and the pointer advanced to445 under that new queue format. Final docs check is fresh against those concurrent docs plus this handoff.
