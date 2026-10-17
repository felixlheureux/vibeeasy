# Task 514 — Backend simplification and Project lifecycle removal

**Type:** Parent design and acceptance index — not an executable implementation task.
**Priority:** P0 reliability foundations; P1 shared mechanics.
**Decision:** Human direction, 2026-10-15 UTC: substantially simplify the backend without reducing reliability; completely remove Project archival/reopen; proper deletion will be a separate future feature. No compatibility layer or alternative archival mode.
**Evidence baseline:** `1894084b7afe0d99d11530ac0570595b98bcd238`. At plan authoring, 457–469 were complete locally and 470 was stopped before cloud work. The [470 execution record](470-remaining-error-visibility-acceptance.md) preserves the failed local audit, corrections and subsequent acceptance. [The queue](README.md) owns current admission; this historical review baseline is not a next-task instruction. 513 suspension and 434 host deferral remain independent. Code/provider observations below are not implementation/deployment passes.

## Outcome and execution ownership

Make ordinary development recoverable through the normal API while reducing independent state owners, blocking transitions and duplicate lifecycle mechanics. Preserve authentication, source integrity, exact production effects and independent Live serving. The [queue](README.md) owns execution order; this parent coordinates existing [471](471-background-source-autosave-plan.md)/[493](493-agent-workspace-reliability-plan.md) and the bounded additions below. Do not implement a second redesign alongside them.

Before closure, every owned child and integrated gate must pass with no open questions. Required failure cannot be renamed an optional follow-up. Each executable child uses [TEMPLATE.md](TEMPLATE.md), exact filename commit subject, push and remote verification. Parent/planning changes use a descriptive commit. Keep blocked continuation records and exact remaining evidence; never certify a plan as deployed behavior.

## Target ownership and dependency direction

| Concern | One authoritative owner | Boundary and extension rule |
| --- | --- | --- |
| Identity/session/OAuth | Auth and maintained providers | Keep human identity and delegated resource scopes isolated from customer runtime; no new auth engine |
| Project membership/capabilities/admission | SQL plus ProjectsService | Existing IDs, Workspace membership, quotas and immutable starter selection; no archive or deletion state |
| Runtime admission and scheduling | ProjectSandbox | One physical generation and foreground execution owner; cohesive command/source/observation modules share that record; no second coordinator |
| Command history/output | Platform execution identity plus bounded native evidence | Request wait differs from process lifetime; no argv dedupe or blind replay; untrusted guest files never grant authority |
| Durable source | Immutable R2 manifests/blobs plus SQL revision/attempt/pin publication | SQL owns latest completed and references; no Git/archive/DB-pair authority or mutable R2 latest pointer |
| Releases | Deployment domain and SQL phase ledger, orchestrated by Workflow | Exact immutable revision input, short SQL phases, narrow providers; no generic saga engine |
| Serving | Dispatch and existing strict KV route | Independent of control plane; preserve propagation and unknown-write guarantees |
| Shared mechanics | Narrow diagnostic/stream modules and packages/db connection ownership | Pure reusable mechanisms, explicit adapter policies; no generic common service layer or global clients |

REST/MCP/dashboard/Workflow adapters invoke existing application services. Services own policy and durable transitions; narrow native/provider ports own mechanism. Do not create transport-local business logic, network-hop MCP-to-REST forwarding, repositories for every table, a service locator, a universal provider client or another operation database.

Every retained abstraction must identify at least one real invariant or remove independently maintained behavior. Every new abstraction must eliminate more lifecycle/maintenance obligations than it introduces. File/line counts alone are not success metrics. Keep public DTOs separate from provider/SQL records; use small plain immutable values when crossing asynchronous ownership boundaries.

## Project lifecycle after archival removal

515 removes public contracts and presentation; 516 removes private state and guards. They form one undeployed transition inside the coherent 489 candidate. Do not deploy the intermediate contract-only commit.

Existing formerly archived rows remain the same Projects and become ordinary discoverable Projects for their existing members. Preserve source, production D1, Live pointers/routes, quotas and names. Removing the flag does not automatically wake, retry, publish or delete anything. Creation/rename/membership/capability rules still apply. A deliberate existing development reset under 492/489 retains its separate prior authority; archival removal itself grants no reset authority.

Drop archived_at with an additive migration and replace its partial activity index. Preserve applied migration history and completed evidence, which are not runtime fallback code. Delete active archive/reopen routes/tools/schema fields, UI actions/filters, private methods, errors and checks. Source ZIP archives and immutable source exports are unrelated and must remain. No hidden archive, soft deletion, tombstone, purge endpoint or Delete placeholder is added.

Future proper deletion must use the resource/reference inventory from 524 and be separately specified. Do not prebuild a generic cleanup platform. In particular, removing archival does not authorize deletion of production data or resources.

## Runtime and source design requirements

526 resolves the native ownership mechanism before 494 implementation. Official process-group termination cannot establish that setsid descendants stopped. Record the exact observed process scope, trusted control identity, generation and supported recovery route; no permanent manual DO-storage repair as normal recovery. Preserve useful read/inspection while conflicting live writers remain unresolved.

494–500 implement bounded command receipts, inspect/cancel, one admission owner, source-only preparation and ordinary Website validation. A failed command ends with an explicit next useful action. 501/504 must demonstrate failure → inspect → read → repair → exec → save; no replacement Project or operator storage edit.

473/476/477 preserve source under realistic resource pressure: bound native logs and staging, serialize capture work, keep pending save evidence, and report the last verified revision/age when memory/disk/provider failure prevents saving. Do not advertise a guaranteed recovery window during outages. Heavy application work cannot be assumed harmless merely because control state is separated. 504 proves CPU/output/disk-pressure journeys; 490 proves saved bytes and costs.

Saved means captured bytes are durable, not that they compile or form a transactional multi-file application change. 473 tests package.json/lockfile races and stable inclusion/byte identity; 483 pins exactly the selected capture. Verified, release-queued and Live remain separate facts. R2 consistency does not make multi-object upload plus SQL publication atomic.

488 retains bounded useful history: latest is unconditional; additional unpinned revisions are sampled across time rather than exhausted by rapid consecutive saves. It remains a GC policy, not a new history UI/restore feature. No raw source export is conditioned on healthy compute. 487 now owns idle retirement and explicit compute replacement only; archive orchestration is deleted from the plan.

## Durable Object request reduction

Implement through existing owners 495/496/498/499, 477/486/487 and 502 using the [typed request-budget policy](../docs/configuration.md#planned-workspace-request-budgets). [529](529-workspace-request-budget-acceptance.md) is one local acceptance gate after 503 and before 492/489; 504-Q observes the real deployed request and duration behavior, and 525 retains that evidence after shared-mechanics integration. Reduce redundant calls and recurring no-op work while preserving exact ownership, source durability and original failure causes. There is no measured billing attribution yet; code-derived opportunities are not claimed savings.

## Diagnostic correction handoff

[449](449-remaining-error-visibility-plan.md) and 470 own the diagnostic corrections and initial acceptance. The redesign consumes their implemented behavior; it does not repair the same gaps a second time or preserve obsolete code for compatibility.

| Existing correction | Later implementation owner | Required retained proof |
| --- | --- | --- |
| [527](527-retirement-reconciliation-cause-preservation.md), caller-side retirement reconciliation | [487](487-source-flush-before-idle-retirement.md); any earlier 496/501 change touching this seam follows the same rule | Primary retirement plus failed inspection survive together; exact receipt may settle the outcome; unavailable evidence never authorizes replay/destruction |
| [528](528-auth-session-origin-diagnostics.md), session origin before library reduction | [520](520-auth-owned-database-lifetimes.md) during 519–522 connection migration | Direct, HTTP and page session infrastructure failures retain their real cause with request-owned capture, quiet expected denials and safe cleanup |
| Both corrected diagnostic graphs | [517](517-shared-backend-diagnostic-primitives.md), then [525](525-backend-simplification-acceptance.md) | Equivalent bounded/redacted evidence and capture ownership on the final candidate, with explicit mapping to replacement test owners |

## Database and deployment design

519 defines an explicit connected pg.Client/Drizzle owner; 520 adopted it in Auth, 521 in Platform, and 522 removed the subclass and remaining tooling/fixture callers locally. Use one connected-handle factory and one scope built on it, no overriding query/connect/end or private driver field. Preserve completed business results and causal cleanup evidence with small domain adapters. Intermediate migration commits are not separately deployed.

| Old owner | Replacement or deletion owner | Retained assertion and proof |
| --- | --- | --- |
| `RequestScopedClient` lazy connect, query chain, callback overrides and private `_connected` read | 519 connected handle/scope; 522 deletes the old subclass after 520/521 move callers | Ordinary pg query/callback/Drizzle transaction, failed connect, independent later scope and exact close: 519 package unit and real PostgreSQL integration |
| Auth `withAuthDatabase` connection/close mechanics and lazy `createDb` fixtures | 520 moves production actions to `withConnectedDatabase`; Auth keeps framework-consumed evidence and capture, while integration fixtures own connected handles | 520 real Auth PostgreSQL, Worker and browser proof; 525 final hosted Auth proof |
| Platform `createDatabaseScope` connection/close mechanics | 521 delegates to 519; HTTP, MCP and Workflow retain their correlated completed-close sinks, while domain services keep policy and stream callbacks keep plain metadata | 521 real PostgreSQL HTTP/MCP/Workflow and instrumented connected scope/stream/cancel proof; 525 final hosted Platform proof |
| CLI, Workflow, local/cloud fixture and launcher `createDb` / `createDatabaseClient` callers | 522 migrates or removes each after the service consumers move | 522 focused fixture/CLI/Workflow proof and full deterministic gate; no duplicate legacy factory remains |

[530](530-short-workspace-database-phases.md) closes existing workspace SQL scopes around native/provider work before 496, passing server-constructed plain values between short authorization/intent and fresh guarded settlement phases. 496 consumes those boundaries while replacing all coordinator admission consumers; 497 preserves them when separating source from runtime preparation. 476 applies the same rule to its new background source save path. 523 applies admission → provider → settlement separation to deployment phases. Neither an open client nor a Workflow automatically defines a transaction. Retain domain receipts and fresh guards; do not cache membership or authorize a stale callback by carrying a Database object.

Keep the release input established by 479/482/483: Project/deployment/revision/manifest identity, pinned database applicability and existing build provenance. Customer build and credentialed production SQL remain separate execution contexts. Domain eligibility may be pure functions; external-effect admission and reconciliation remain explicit SQL/provider operations.

## Source review and research ledger

Reviewed 2026-10-15; revalidate pins/current official mechanisms in each owning implementation. No runtime benchmark or hosted proof was performed while authoring this plan.

| Evidence | Established fact / implementation consequence |
| --- | --- |
| Current ProjectsService, schema, contracts, MCP/REST, dashboard and deployment consumers | Archival spans discovery, authorization, a partial SQL index and phase guards; 515/516 remove these coherently and preserve data |
| Current HeadlessIdeService and DeploymentWorkflow | DB scopes can include native/provider waits; 530 owns existing workspace extraction, 496/497 preserve it, 476 owns new background saves, and 523 owns deployment phases |
| Baseline RequestScopedClient | The custom lazy connection/query chain/callback overrides and private _connected access were removed locally by 522 after 519–521 established supported connected clients and adapter proof |
| Current Auth diagnostics / Platform errors | Equivalent redaction mechanics are duplicated; 517 centralizes mechanics without merging sink/privacy policy |
| Current BFF and provider readers after 457–469 | Diagnostic fixes already exist; 518 consolidates equivalent byte mechanics while preserving new canonical error/correlation behavior |
| [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) and [command descendants](https://developers.cloudflare.com/containers/guides/execute-commands/#stop-the-processes-a-command-starts) | Disconnect does not stop a command; group termination excludes escaped processes. 526 must prove the actual selected ownership/recovery mechanism |
| [DO alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) | One scheduled alarm and at-least-once execution; 477 uses an idempotent earliest-due dispatcher and bounded retry classification |
| [Hyperdrive lifecycle](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/) and [pg Client API](https://node-postgres.com/apis/client) | Provider owns origin pooling; clients belong to invocation/shorter owned scopes. VibeEasy explicitly closes local/short scopes and preserves cleanup outcomes |
| [Drizzle PostgreSQL](https://orm.drizzle.team/docs/get-started-postgresql) | Driver integration is supported; current web examples can target newer releases. Verify installed adapter behavior, no incidental upgrade |
| [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/) | Object operations are strongly consistent; cross-object/SQL publication and deletion races still need VibeEasy ownership/pins |
| [KV consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/) | Serving reads may lag writes; retained activation receipts and candidate references remain necessary |
| [Streams standard](https://streams.spec.whatwg.org/) | Reader/cancellation ownership must be explicit; bounds, schema/privacy and retry policy remain application choices |
| [PostgreSQL table changes](https://www.postgresql.org/docs/current/ddl-alter.html) | Remove known column/index dependencies with deliberate migration; preserve unrelated constraints and records |

Lockfile/source baseline: pg 8.23.0, @types/pg 8.23.1, Drizzle 0.45.3, Better Auth 1.7.7, @cloudflare/workers-oauth-provider 1.2.1, @cloudflare/sandbox 1.0.0, Wrangler 4.147.0; pnpm 12.5.1. Record actual image digest/runtime compatibility flags for native proof. Official docs are not evidence of deployed bytes or an available privileged kernel mechanism. Failed exact-tag source retrieval during planning is not source verification; implementation must inspect installed source/types for material adapter decisions.

## Executable additions and placement

| Task | Outcome | Placement / proof owner |
| --- | --- | --- |
| [515](515-remove-project-archival-interfaces.md) | Remove archive/reopen public surfaces | After 470; 516 closes the same lifecycle removal |
| [516](516-remove-project-archival-state.md) | Remove archive state/guards without deleting Projects | Before new runtime/source consumers |
| [526](526-native-command-ownership-proof.md) | Prove native command ownership/settlement | Before 494; required mechanism evidence cannot be deferred to late acceptance |
| [519](519-owned-postgres-connection-primitive.md) | Supported explicit connection primitive | Before runtime refactor uses it |
| [520](520-auth-owned-database-lifetimes.md) | Auth scope adoption | After 519 |
| [521](521-platform-owned-database-lifetimes.md) | Platform scope adoption | After 520 |
| [522](522-retire-custom-postgres-client.md) | Delete custom client and remaining callers | Before 494; 489 deploys the coherent candidate |
| [530](530-short-workspace-database-phases.md) | Short workspace SQL phases around current runtime/provider calls | After 495/522; before 496's coordinated admission replacement |
| [517](517-shared-backend-diagnostic-primitives.md) | Shared diagnostic mechanics | After 490/504; preserve accepted capture semantics |
| [518](518-bounded-backend-response-reading.md) | Shared bounded response reading | After 517; preserve adapter trust/retry policies |
| [523](523-deployment-phase-state-ownership.md) | Explicit deployment policy/short SQL phases | After 518, consuming 522 and accepted revision inputs |
| [524](524-project-resource-ownership-inventory.md) | Resource/reference inventory for later deletion | Read-only, after current architecture settles |
| [525](525-backend-simplification-acceptance.md) | Integrated final backend acceptance | Later integrated backend proof; not a prerequisite for local test performance |

[The queue](README.md) alone owns the combined execution sequence. The maps here identify scope, dependency and acceptance owners; they do not reopen completed work, advance past a gate or override a human hold.

## Checked tooling and design-drift correction

The 2026-10-17 source review found a concrete enforcement gap: the common architecture source filter recognizes only `.ts`/`.js`, and substantial image-owned `.mjs` implementations are outside the current compiler programs. Several expose handwritten `.d.mts` interfaces that do not check their implementation. This demonstrates unchecked-source and extension-discovery debt; it does not establish that every recent backend change is defective.

| Owner | Bounded outcome / retained boundary |
| --- | --- |
| [531](531-enforce-checked-runtime-tooling.md) | Enforce source classification/import rules and real compiler membership; exact temporary migration exceptions |
| [532](532-typed-native-process-tooling.md) | One checked native process tree; preserve root/guest isolation, command receipts, settlement and current ProjectSandbox ownership |
| [541](541-schema-validated-build-migration-inputs.md) | Image-owned private build/migration input schemas with retained provenance and SQL policy |
| [533](533-typed-migration-tooling.md) | One checked migration runner; preserve real authorizer, official CLI, immutable inputs and diagnostics |
| [534](534-typed-build-and-prefetch-tooling.md) | Checked build/preparation helpers; preserve exact inputs, artifacts and one migration bundle reader |
| [535](535-typed-semantic-runtime-tooling.md) | Checked retained semantic bridge; preserve bounded protocol, synchronization/generation and compiler selection; close temporary tooling debt |

Each migration includes the [design review](../docs/task-authoring.md#design-review-evidence) of actual callers, state/policy owners, unknown-input validation, failure/cleanup and dead paths. Fix required coupled defects, not just extensions; do not invent a universal process/build/LSP/error framework. These tasks reuse the existing test fixtures and final gate. 517/518 retain later cross-domain mechanics, 482 retains saved-source build input, and current rollout/cloud owners and holds remain unchanged. The [queue manifest](queue.json) alone owns order.

## Dependency reuse and manual-pattern drift

The [2026-10-17 Cloudflare SDK compatibility review](../discussions/cloudflare-sdk-compatibility-2026-10-17.md) inspected the current adapters against official SDK 7.3.0 source/types. It retains bounded no-replay REST: successful raw responses do not bypass pre-return unbounded error reads, and generated multipart serialization is not equivalent to the current exact module upload. No Cloudflare SDK dependency/migration or second transport is added. Existing 518 remains shared byte-mechanics owner. This is source review, not hosted compatibility or a new deployment authorization.

| Owner | Bounded outcome and removal |
| --- | --- |
| [539](539-standard-semantic-jsonrpc-transport.md) | Image-locked vscode-jsonrpc/node owns stdio framing/request identity/dispatch; semantic policy and a bounded pre-reader byte admission remain |
| [540](540-schema-validated-native-runtime-inputs.md) | Image-owned Zod schemas/inferred mode inputs replace repeated native structural validation and fabricated intersection fields |
| [541](541-schema-validated-build-migration-inputs.md) | Image-owned build/migration input schemas remove structural parser/type mirrors; real SQL/source/credential policy stays intact |
| [542](542-maintained-uuidv7-generation.md) | Maintained v7 generation replaces handwritten bit packing; canonical VibeEasy ID encoding/validation is unchanged |

These tasks follow the currently admitted 473 in [the queue](README.md); do not edit, interrupt or retrospectively enlarge 473. Preserve 532–535's completed checked-source and native evidence, with new proof for each changed boundary. Each task names required runner/native proof and retains 489/490/504/525 rollout/acceptance ownership. No new framework, global client, schema registry or compatibility mode is authorized.

[Dependency research](../docs/external-dependency-research.md#dependency-and-reuse-decision) owns built-in/existing-dependency-first selection and concrete custom-code exceptions. Task authoring, template and final design review now require that evidence for newly authored/assigned work, without a new approval gate or bulk rewriting completed/in-flight tasks.

## Removal and assessment coverage

| Assessment concern | Decision / owning tasks |
| --- | --- |
| W01–W06, command/resource failure continuation | 526 plus 494–499/501/504; one runtime owner, retained strong filesystem boundary |
| W07, starter validation | 500/502; retain one opinionated runtime and optional native browser tooling |
| S01–S05, durability/Git/dev DB/export/retention | 472–492/490; delete old authority and snapshot paths at owning cutover |
| A01, transport parity | Preserve direct shared application-service path; 499/521/525 verify it |
| A06, optional code intelligence | The [maintenance assessment](../discussions/code-intelligence-maintenance-assessment-2026-10-15.md) recommends retaining the four current tools during this redesign, with no new language/provider framework or feature removal. 497/498 already own independent source/observation behavior; assessment is not usage or performance proof. |
| A02, metadata duplication | Keep canonical schemas and intentionally independent reviewed manifest; no metaprogramming rewrite without a demonstrated maintenance defect |
| A03/A04, Auth/BFF | Preserve trust topology; 520/517/518 simplify actual mechanics and 525 verifies boundaries |
| A05/D03, Project/data ownership | 515/516 remove archival; keep transaction/quota/creation invariants and separate runtime/source/release state |
| D01/D02, DB lifetimes/custom client | 519–522 and 523; existing workspace short phases owned by 530, preserved by 496/497, with 476 owning new background saves |
| R01/R02, release policy/provenance | 479/482/483 plus 523; no second immutable revision envelope |
| R03–R05, migrations/activation/Dispatch | Preserve isolated runner, effect receipts and independent router; 525 verifies retained behavior |
| O01/O02, diagnostics/I/O | 517/518; delete duplicated mechanics, keep distinct domain policy |
| O03, config/resources | 491/503/492/489; 516 removes archive state, no new compatibility flags |
| O04, release resource lifecycle | 524 inventory; future proper deletion remains separately authorized |
| O05, performance | Local 324–337 uses the current baseline independently of later hosted acceptance; cloud 339–345 retains its queue slot and scope. No weaker assertions or arbitrary target |
| O06, maintainability/docs | 531–535 own checked-tooling enforcement, direct-Node migrations and boundary review; 535 closes the remaining substantial runtime JavaScript exceptions; every child reconciles its owning docs; this parent links common decisions once |

Closure evidence must map removed coordinator/maintenance, generic effect fencing, dev DB snapshots, archive/Git durability, Project archival and custom DB client to the retained behavior/proof owner. Record any justified independent mechanism that remains. Small pure policy modules are acceptable; relocated duplication and a large mode-driven manager are not completion.

## Acceptance and rollout discipline

### 526 native ownership removal map

| Old owner / assumption | Replacement owner | Retained assertion / proof |
| --- | --- | --- |
| Foreground process-group exit as possible successor evidence | Same native runner, with an execution-scoped PID namespace and protected kernel barrier (494/495); sole ProjectSandbox admission (496) | Existing ordinary group/held-pipe/cancellation bounds plus 526's closed-pipe escaped writer and namespace lifecycle fixtures |
| Customer code and helper/control files sharing root authority | Unprivileged Project UID for all generated-code paths; privileged image helpers and root-only execution evidence (494) | Guest denial for intent, decision, record, terminal and cancellation files; source remains writable; no guest JSON grants authority |
| Request-local process handle or numeric PID as later cancellation identity | Root-protected execution/generation + still-pinned namespace; immutable native admission decision (494/495) | Lost launch/finish response, cancellation before delayed launch, DO eviction with surviving compute, reused namespace PID 1 and old-cancel/new-owner protection |
| Permanent no-native-only fence after ordinary failure | Non-destructive exact-namespace settlement (496/501), with partial source retained | Nonzero/timeout/cancel → inspect/read/edit/exec, separate real DirectoryBackup/R2 physical-loss hydration proof; external effect uncertainty remains on the old execution |

These are implementation obligations consumed from [493's 526 decision](493-agent-workspace-reliability-plan.md#native-ownership-decision-from-526), not code removal or rollout claims in 526. No root/group fallback or shipping compatibility mode is admitted. 494 must migrate every customer-code path together before trusting the protected native evidence; 489 remains the sole coherent deployment.

No partial development deployment of 515–522 or the runtime/source replacement before the coherent 489 candidate. 490 accepts source/exact release; 504 accepts continued development; 525 later accepts the complete shared-backend refactor. 525 uses actual existing deploy procedures with explicit environment authority and fresh evidence after 517/518/523. Planning grants no cloud execution or new reset permission.

Record comparable preparation/command start/save age/capture bytes/R2 calls/recovery and validation measurements. Also record owner count, blocking transitions, duplicate mechanics removed and direct next-action journeys. No promised speedup or claim that future change will never require redesign: stable contracts and narrow owners make modifications local and verifiable.

### Task 515 removal map

| Old owner | Disposition / retained owner | Retained proof |
| --- | --- | --- |
| Archive/Reopen schemas, exports and manifest entries; HTTP/MCP registrations and scoped callbacks | Deleted; existing list/search/inspect/rename/create/database owners remain | Contracts, REST/PostgreSQL and official modern/legacy MCP regression; absent routes/names, rejected selectors, unchanged rows |
| Public archived_at projection and model text | Deleted; deliberate ProjectsService mapper and ProjectResource decoder retain public identity | Schema strips obsolete server field before caching; real inspect omits it; content-only MCP retains IDs/pagination |
| Dashboard archived URL/filter, cache dimension, badges and capability disabling | Deleted; existing Query/Router/table/selection/Database/source-download owners remain | Dashboard behavior and compiled responsive/keyboard/loading/error review |
| Archival-only UI/cloud fixture assertions | Retired; search-empty, cursor reset, quota, download/integrity and identity isolation remain with existing runners | Dashboard/AX/compiled review and migrated future cloud fixtures; no hosted pass claimed |
| Private archive/reopen, archivedAt/index, mutation guards and default discovery exclusion | Precisely deferred to 516, unchanged here | Existing private PostgreSQL behavior tests remain until 516; no intermediate deployment |

No migration, provider effect, Project/source/production deletion, or Live route change is introduced by 515. 489/490/504/525 retain their rollout/integrated acceptance ownership.

### Task 516 removal map

| Old owner | Disposition / retained owner | Retained proof |
| --- | --- | --- |
| `projects.archivedAt`, partial activity index | Deleted by additive 0031; unconditional Workspace/activity/id index | Fresh catalog and seeded prior-schema migration compare rows and foreign keys |
| `ProjectsService.archive/reopen`, `getAuthorizedActiveProject`, inclusion switch | Deleted; one `getAuthorizedProject`, existing list/search/create/rename/Database owners | Real PostgreSQL ordinary discovery, identity/recovery/quota/slug preservation and membership denial |
| `project.archived`, maintenance archive decisions | Deleted; existence checks and source-intent fences remain | Missing-Project pre-effect tests and retained pending-intent diagnostics in Worker runtime |
| Release archive predicates | Deleted; desired-generation/cancel/terminal/unknown-effect ownership remains | Activation/controls/service/publisher/observation PostgreSQL tests with recording provider ports |
| Archive-only lifecycle/race fixtures and active instructions | Retired; independent membership races, development history, quota and restrictive provider ownership remain | Existing integration runners; historical applied SQL/seeded migration evidence stays explicit |

516 introduces no provider deletion, runtime wake, release scheduler/replay or route write. Source ZIP archives remain independent. 489/490/504/525 retain coherent rollout and hosted acceptance.

