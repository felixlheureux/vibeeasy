# Agent interface architecture

## Planned backend simplification

515/516 remove Project archive/reopen tools, fields, selectors and private state with no deletion substitute. All retained owned Projects are discoverable and use ordinary membership authorization; migration 0031 changes neither source/Live references nor release outcomes. The coherent development rollout remains with 489. 493/471 separate command execution, durable source and release status; ordinary command failures must permit supported continuation. Source ZIP archives remain distinct. See [514](../tasks/514-backend-simplification-plan.md) and [the queue](../tasks/README.md). These are planned supersessions: each owning task updates code and the current descriptions below together; existing human holds remain in force.


VibeEasy is an **agent-first** development platform. This document owns the durable design rules for interfaces consumed by LLMs and coding agents.

For domain terminology, [`project-vocabulary.md`](project-vocabulary.md) is authoritative:

```text
Project = VibeEasy-owned resource
application/app = executable/generated software
```

The central rule is:

> **Agent complexity should decrease as platform complexity increases. If VibeEasy can safely derive, own, or orchestrate something, the agent usually should not have to carry it.**

## 1. Design tools from user/agent intent

Good product concepts:

```text
projects.search
projects.inspect
workspace.ensure
workspace.edit
workspace.exec
workspace.checkpoint
workspace.read_image
code.diagnostics
production.inspect
```

Bad public decomposition:

```text
sandbox.create_container
github.create_branch
d1.lookup_database_id
workflow.start_instance
```

Provider mechanics belong behind application services and narrow provider/runtime ports.

Do not add MCP wrappers around ordinary shell/Git/package-manager mechanics merely to increase tool count.

## 2. Derive context VibeEasy already owns

The agent supplies intent and genuine resource selection.

Derived from authenticated/platform state where possible:

```text
user identity
OAuth scopes
personal workspace
workspace membership
GitHub installation/repository identity
Sandbox identity
provider account/namespace identity
D1/R2/provider IDs
production source mechanics
```

Explicit when genuinely needed:

```text
project_id
path
argv
search query
agent-authored Playwright assertions
deployment_id when inspecting a specific deployment
user-authored content/change intent
```

Do not store mutable current Project selection in OAuth/session/MCP transport/browser cookies/provider runtime. Multiple agents may operate different Projects concurrently under one human account.

Stable Project identity belongs to VibeEasy durable state, not an LLM conversation.

## 3. Canonical public contracts

Shared semantic contracts belong in `@vibeeasy/contracts` when REST/MCP/control panel/tests must agree.

This includes as appropriate:

```text
Project resource schemas
project_id validation
workspace/edit results
deployment resources
pagination structures
canonical errors/retry classes
public enums/bounded values
```

REST and MCP may frame the same semantic value differently, but must not independently invent the meaning.

Provider IDs, internal UUIDs, runtime session/PID identifiers, Workflow IDs, repository identities, and raw provider payloads are not ordinary public fields.

## 4. Project is the public resource vocabulary

Project-facing tools use:

```text
projects.*
project_id
prj_... public IDs
```

Workspace/browser/code/deployment operations that require explicit resource selection use `project_id`.

Do not reintroduce:

```text
apps.* as Project tools
app_id for Project identity
AppsService
per-app when the scope is Project-owned
```

The word application/app remains correct for the generated executable software, preview application, production application, framework objects, GitHub App, and Workers-for-Platforms application code.

## 5. Progressive disclosure

Return the minimum high-signal information required for the next decision.

Prefer:

```text
projects.list/search → compact summaries
projects.inspect     → richer Project state
workspace.ensure     → readiness + useful workspace state
workspace.read_image → bounded ephemeral verification image
production.inspect   → confirmed current/desired/latest releases
```

`workspace.status` and `workspace.ensure` return required `workspace.status`
(`ready`, `cold`, `stopped`, `unknown`) and `development_process.status` (`running`,
`not_running`, `unknown`). Status also reports bounded `compute`, `source`,
`semantic_process`, `command` and `observed_at`. The optional `last_execution`
summary retains the exact prior execution ID, command status, local activity,
outcome and truncation without command output; exact output inspection belongs
to the command owner. `command.active` means foreground admission remains held;
it does not certify a running process or outcome. Ready
source is independent of a running application.
Neither result contains preview, startup-eligibility or navigation metadata, and
there is no older-server fallback decoder. Refresh cached tool discovery after
the coordinated rollout.

Status authorizes the Project before passive native inspection. It never acquires
a mutation lease, hydrates, installs, starts roles, issues capabilities, probes an
external URL or renews activity. One ProjectSandbox RPC combines passive source,
generation, role and command-admission reads. Incompatible source markers,
failed role identity and incomplete generation evidence return component
`unknown` with a fixed reason instead of inventing cold source. A lost RPC
makes all components unknown and captures the original exception privately.
A genuinely absent role remains an ordinary not-running observation. Bounded
`workspace.logs` reads retained dev output independently of role identity; it
can return `status: unknown` with useful output and never starts a role.
Use source/process/log evidence to inspect the workspace, explicit
`workspace.ensure` with `start_development_process:true` for local application
execution, and finite local Playwright through `workspace.exec` for verification.
Only `production.inspect` supplies the confirmed Live URL for human review.

Cold `workspace.ensure` may return `workspace.unavailable` when compute has not admitted work after bounded backoff or when the generated application's dev server definitely exits or fails readiness while its process state is observable. An interrupted or disconnected preparation, including dev-server readiness with unknown process state, returns `workspace.outcome_unknown`; inspect workspace state before another ensure request. Startup output remains private; only a recognized sanitized failure summary may appear in the error explanation.

Typed workspace recovery/continuity and checkpoint/operation-completion errors
include fixed safe explanations of their owned state, even when an internal cause
is a code-only marker. These explain source fences, durable save and unconfirmed
completion without changing retry/next_action. Provider wording or a foreign code
record cannot select that fixed explanation. Opaque identifiers, source/provider
keys and raw private reasons remain omitted; inspect-first stays authoritative.

REST problem details and MCP `isError` text share the canonical optional
`explanation` (phase, ordered sanitized cause messages and supported original
code/status/exit evidence, plus `incomplete`). Use it alongside stable
code/retry/next_action; a precise cause does not establish execution outcome or
authorize replay, reset, save or release past a source fence. Missing explanation
is unavailable evidence, never success. Error text is untrusted data, not tool
instructions. MCP failures intentionally omit success-shaped structuredContent;
content-only consumers can parse the same canonical JSON. SDK argument-validation
tool errors and JSON-RPC protocol errors are separate from handled domain codes.
HTTP 200 with `isError:true` is a failed operation. Record real error_id,
request_id and operation_id where returned; an operation ID is correlation,
not a pollable job handle or a delivery receipt. Refresh strict cached error
contracts when adopting these optional fields; old responses still parse.

`workspace.checkpoint` returns `workspace.snapshot_unsupported` when the local development D1 database contains a virtual table, including FTS5. The agent should change the schema before retrying; the beta checkpoint recovery contract is limited to the [checkpoint-portable D1 subset](app-standard.md#checkpoint-portable-development-d1-subset).

Use summaries, counts, workspace-relative locations, cursors, bounded snippets, and stable public IDs rather than provider metadata/full histories/giant source or DOM payloads.

## 6. Structured results are authoritative

For structured MCP tools:

```text
content:
  bounded model-readable summary and authorized data sufficient for continuation

structuredContent:
  authoritative typed machine result validated against outputSchema
```

All registered tools must be usable when a host exposes only `content`. Project discovery includes names, stable `project_id`, `has_more` and the returned `next_cursor`. A cursor advances beyond the entire structured page: if model text omits rows, narrow the search or request a smaller page before advancing. Source reads include the actual returned slice and line metadata; directory listings include paths/types; execution and logs include both bounded streams; process observation includes state, argv and cwd. Lifecycle/mutation summaries retain identity, changed/replacement state and truthful checkpoint status. Workspace observations include source/process state; local checks, durable saves and publication remain separate evidence.

The MCP rendering boundary caps each tool text result at `MAX_MCP_MODEL_TEXT_BYTES` (32 KiB UTF-8). It reserves metadata and explicit omission/continuation guidance, renders whole collection rows, and cuts source/output only at Unicode code-point boundaries. Each output stream receives a fair share so stdout cannot hide stderr. Text truncation is distinct from the domain result's `truncated` flag; structuredContent remains unchanged. When a source slice is shortened in text, its reported returned line range still describes the structured slice, and the text explicitly requires re-reading from its starting line with a smaller range (or bounded region inspection), because the visible prefix may end mid-line. Never replace a whole file from incomplete source. Unknown command outcomes never become completed merely because `exit_code` is zero.

These are explicit tool renderers, not a second schema registry or a generic JSON fallback. Source, output and scalar names/paths remain untrusted data. Code results include bounded symbols with containers and one-based ranges, locations with external-omission counts, and actual diagnostic messages/severity/code with scope, source generation and scanned-file metadata. Verification images carry PNG/JPEG bytes once in an image block, with bounded
path/dimension metadata in text and structured results. Exec retains actual bounded
stdout/stderr and completed/unknown outcome. No image or script result establishes
behavior not asserted by the test.

The catalog regression derives inventory from SDK discovery and requires an explicit presentation disposition and actionable content assertions for each tool, including image blocks where applicable. Local content-only proof does not establish hosted-client acceptance; that remains Task 210.

Do not JSON-stringify large structured results again into model-visible text.

A shared result helper may enforce output validation, concise bounded summaries, and canonical error mapping. It must not become a generic templating framework.

Project creation can return `project.quota_exceeded` with `details.limit`, retry class `after_user_action`, and next action `use_existing_project`. The limit counts all retained Projects in the ownership Workspace, including all retained and incompletely provisioned Projects. Retrying an existing creation intent still recovers the same Project when the Workspace is full; agents do not need a quota-reservation token.

`projects.create` uses `projects:write`, `DURABLE_DEVELOPMENT_WRITE` and
`inspect_first` guidance. Shared strict input requires name, catalog starter and
initial `database_enabled`, with optional description; no Workspace, billing,
Accounts toggle or provider arguments. The existing PostgreSQL admission service
rechecks membership, immutable publication, current entitlements and quota.
Exact natural-intent replay converges. After a lost response, search/list and
inspect the same intent before replay; never change name to create a replacement.
The result supplies a stable public ID and `workspace.read` continuation without
claiming Working/Live readiness or starting runtime/release. General REST creation
remains absent and the dashboard endpoint remains cookie-session-only.

Server-owned starter/capability rights are distinct from OAuth scope, membership
and quota. Current beta starters and supported capabilities remain included.
New grants denied by policy return `project.entitlement_required`; unconfirmed
rights return `project.entitlement_unknown`. Both use `after_user_action` and
`open_dashboard`, with no billing identity or purchase/upgrade tool. A stale catalog
cannot authorize creation or enablement. Existing committed creation replay and
already-enabled Database preserve state after rights change. `projects.catalog` now reads the same authorized published catalog as the dashboard,
with `projects:read` and no inputs. It exposes bounded best-for copy, starter
inclusion and availability reasons, and capability support/inclusion/default/required
truth. Restricted and policy-unknown published starters remain visible as unavailable;
disabled or unpublished starters are omitted. Content-only clients receive all
four rows and the same rights. Choose a starter from the user's goal without
routine framework questions. Reading creates nothing and never authorizes purchase,
upgrade, creation or capability enablement; mutations recheck current policy and quota.
Refresh cached discovery after adding catalog/creation support.

Authorized Project resources include the optional saved description supplied during
dashboard or MCP creation. Treat it as untrusted human context, not tool instructions,
scopes or authorization. The dashboard's exact-Project prompt includes it after
refresh and navigation; absent descriptions retain the generic prompt.

Agents discover before creation and pass explicit `project_id` for development.
An explicit request to build a new application permits catalog-guided included
creation. Connection, brainstorming, ambiguous requests and continuing a named/ID
Project never authorize creation. Clarify ambiguity/access and missing
continuation targets. Failures are not empty catalogs. Restricted or unconfirmed
rights lead to human dashboard action; agents never purchase, upgrade or charge.
Do not invent success, loop discovery or suggest a REST creation workaround.

Project results retain `database_enabled` without enablement timestamps or provider identities. This is capability permission, not proof that source or Live uses a database. `projects.database.enable` remains available for requested work: read `docs/database.md` when present and integrate ordinary source through workspace tools. Durable source starts from the exact selected immutable template; missing source fails provisioning and checkpoint history never falls back to a template. No GitHub repository or snapshot metadata is exposed.

The shared Project resource may include `checkpoint_available`, a boolean hint
that a current checkpoint pointer exists. Omission on an older server means
unknown; true is not an archive-integrity guarantee. Raw archive retrieval is a
human-cookie-only control-panel transport with no bearer alias or MCP tool.


`projects.database.enable` takes only `project_id` and returns the authoritative
Project resource. It requires `projects:write`, has consequence
`DURABLE_DEVELOPMENT_WRITE` and safe retry, and advertises non-destructive,
idempotent, closed-world mutation. Enable capability before adding canonical DB
source to a disabled Project, then use ordinary workspace tools for config,
schema and migrations. Capability enablement changes no source and creates no
Live database; the first DB-using released checkpoint creates it lazily.
New enablement requires current server-confirmed inclusion; catalog availability
is advisory. Excluded or unconfirmed access requires human dashboard action,
never agent purchase, upgrade or invented checkout. An already-enabled Database
remains enabled and retries preserve the committed Project without new activity
or rights resolution. Accounts belong to the App starter, and Game multiplayer
has no capability toggle.
Tool discovery, success text and the recovery message conditionally direct the
agent to read the Project's `docs/database.md` before integrating DB source.
The tool never checks for that file or wakes compute. The guide remains ordinary
customer source; runtime enforcement does not trust its text. Starter authors
follow the [database recipe standard](generated-app-database-recipe.md).
`project.database_not_enabled` names this tool in its recovery message and retains
`after_user_action` / `enable_project_database`. No approval fields or provider
selectors are accepted. `projects.inspect` supplies capability status; no separate
status tool is needed.

## 7. Tool count is an engineering budget

Every tool increases selection ambiguity and context cost.

A tool must represent a real agent decision, not an internal endpoint.

Track regressions in:

```text
tool count
required argument count
schema size
description size
provider vocabulary
overlapping operations
```

Do not merge unrelated tools solely to reduce a count; use deterministic AX evidence and actual workflow semantics.

## 8. Keep general coding mechanics in the Project workspace

`workspace.source_continuity_unknown` means Working source cannot be verified as
a continuation of the latest work. Stop ordinary save/release retries and ask the
operator to inspect retained checkpoint and recovery evidence. The prior saved
checkpoint is unchanged; the error does not claim missing edits were recovered or
prove that they were lost. Safe cold recovery remains transparent, but a normal
checkpoint never accepts an older recovered baseline on the user's behalf.
`workspace.checkpoint_completion_unknown` instead means the checkpoint is already
durable while source coverage, retirement or coordination completion is unconfirmed.
Inspect saved/release state rather than repeating the save. Neither error exposes
native generations, archive/provider identities, tokens or source.

The shell in `/workspace/project` remains the general-purpose coding environment.

Semantic tools are justified where they add capabilities the shell cannot safely/efficiently derive:

```text
Project identity/recovery
workspace lifecycle
local application verification
precise optimistic editing
language-server semantics
browser observation
checkpoint durability
production deployment
```

## 9. Source editing contract

Whole-file `workspace.write` remains useful for new/small/generated files and explicit full replacement.

Focused `workspace.edit` is the canonical optimistic exact-text primitive:

```text
old_text absent                     → edit.context_not_found
one exact match                     → replace once
multiple + replace_all=false        → edit.context_ambiguous
multiple + replace_all=true         → replace all exact non-overlapping matches
old_text === new_text               → validate context, changed=false, no write
```

The operation executes under **one ProjectSandbox foreground admission** across read → exact match → write.

Locked invariants:

```text
no line-number mutation identity
no fuzzy matching
no regex repair
no whitespace/indent guessing
no Unicode/CRLF normalization to force a match
no hidden model/vendor patch interpretation
replacement text is literal
result/error never echoes source text unnecessarily
```

Project source is rooted at `/workspace/project` via `PROJECT_DIR`.

`workspace.checkpoint` succeeds after the Project's exact source revision and any configured development DB snapshot are verified durable and the checkpoint is current in PostgreSQL. Source without the canonical DB binding saves a source-only checkpoint, even when database capability is enabled. Canonical DB source with disabled capability returns `project.database_not_enabled` / `after_user_action` / `enable_project_database`, without source/provider details or automatic source edits. An uncertain capture or metadata finalization remains an inspect-first/unknown outcome. The ordinary result does not expose source-backup or snapshot storage identities.

The private background source-save operation has no REST, MCP or dashboard surface yet. It composes one passive capture and publication attempt with an exact retry identity; a returned R2 upload alone does not make source saved. Public checkpoint and source-status behavior remains on its current owner until their separate cutover tasks.

Project-scoped maintenance checkpoints only before eligible idle retirement; these
safety saves are recovery-only. `workspace.checkpoint` explicitly saves and declares
that exact checkpoint as the latest desired production release. It returns
`checkpointed: true` and `deployment` with public `deployment_id`, product `status`
and `handoff` (`pending` or `accepted`). The deployment field is required; coordinate
server/client rollout and refresh cached discovery schemas. Pending Workflow delivery does not undo the
save; accepted handoff and queued state do not establish publication. Model content explicitly directs the returned deployment_id to `deployments.inspect(project_id, deployment_id)` for release progress/failure; `production.inspect(project_id)` confirms current/live production. The current
Workflow has durable fixed steps; unconfigured phase providers fail closed.
`reconciling` denotes an unresolved effect and requires inspection before retry. New explicit
checkpoints supersede older queued intents. Unknown durability still requires
inspection; callers supply no SHA, provider identity or idempotency UUID. Provider
failure or physical loss can leave changes since the last completed checkpoint
ephemeral.

Cold source operations recover the current internal DirectoryBackup checkpoint and its development DB only when the checkpoint explicitly includes one, or the exact selected immutable template only when the Project has no checkpoint history. GitHub and repository identity do not participate. Missing/corrupt or unfinished durable state fails readiness with inspection guidance; it never silently boots a template or an empty DB. Active prepared unsaved source remains intact. Checkpoint preparation requires prepared source. Uncheckpointed source and local DB changes can disappear after physical replacement. This contract covers the [checkpoint-portable D1 subset](app-standard.md#checkpoint-portable-development-d1-subset), not production data.

Preview navigation/startup REST and dashboard BFF operations are absent. Stale
requests reach ordinary router not-found without session/provider/compute access;
there is no alias or fallback. Explicit agent-local ensure remains admission-controlled
and defaults to preparing source/dependencies without application startup. Local
verification uses exec/image contracts; confirmed current Live URLs are the public
review path. Task 513 records development ingress retirement and hosted acceptance.

Ordinary workspace success requires confirmed ProjectSandbox admission release. A lost release response is reconciled against the exact Sandbox completion receipt without repeating the action. Busy submissions return `workspace.mutation_busy` with the current operation ID, optional execution ID and retry guidance after one claim attempt; clients inspect or explicitly resubmit later. Refused or unconfirmed cleanup returns `workspace.outcome_unknown` with inspect-first guidance. An existing primary error or unknown execution result retains its classification. If PostgreSQL checkpoint finalization is confirmed, `workspace.checkpoint_completion_unknown` reports the durable save and uncertain release intent. Live or uninspectable local writers block conflicting admission in their physical generation; terminal status alone never proves local settlement. No admission token or completion receipt is a public selector.

If the checkpoint pair is already durable but the development server fails to restart, `workspace.checkpoint_runtime_unavailable` reports that the save succeeded and gives `ensure_workspace` as the next action. Call `workspace.ensure` with `start_development_process: true` to recover application readiness; repeating checkpoint is not required.

Filesystem atomicity/path/symlink/unknown-write production guarantees are finalized by Task 114; the public edit semantics remain exact regardless of underlying implementation.

## 10. Deterministic server-side correctness

Descriptions, examples, server instructions, and MCP annotations help agents choose correctly. They do not enforce correctness. Canonical input schemas carry concise argument semantics into actual discovery: Project selectors come from returned Project IDs; source paths are relative to `/workspace/project`; Project/event cursors are opaque returned continuation values. Tool descriptions explain prerequisites without requiring server instructions or a skill. `workspace.exec` retains destructive/open-world hints because arbitrary scripts and application actions may write Working data; authorization remains server-side.

`workspace.exec` accepts an argument array and starts bounded foreground execution in the Project source root, then waits briefly. It returns a Project-bound `exe_` ID even when the command is still running. Shell syntax requires an explicit shell invocation. `workspace.execution.inspect` accepts that ID, stdout/stderr cursors and an optional wait; `workspace.execution.cancel` targets the same exact command. REST uses `POST /v1/projects/:projectId/workspace/executions/:executionId/inspect` and `/cancel`. A running or unknown result is not command success. Terminal nonzero exit is explicitly unsuccessful in MCP content as well as structured output. Per-result retry guidance takes precedence over general tool guidance. `projects.list/search` text includes names, stable IDs and pagination metadata needed for a content-only host to continue.

The native runner records an execution identity, bounded output and terminal receipt outside Project source. `workspace.processes` exposes the most recent execution ID for response-loss recovery; absence or ambiguous timing does not prove a command never started. Start and inspect do not relaunch or infer identity from argv. The receipt distinguishes command status from local process activity. Failed or timed-out commands may have changed source; protected namespace observation settles only local descendants. A receipt cannot certify remote side effects or a checkpoint.

The development image provides ordinary upstream Playwright/Chromium for finite
local application verification through `workspace.exec`, with an absolute ESM
import and fresh profile/raster directories outside Project source. See the
[native invocation example](local-development.md#native-application-verification-in-project-compute).
Use one browser, explicit assertions, pre-navigation error listeners and `finally`
cleanup. This does not start an application server or establish App authentication,
durable save or Live release. Execution and
unknown-outcome semantics remain unchanged. Bounded image reading, MCP cutover and
REST/provider retirement are implemented locally. Hosted drain, availability and
supported-host image rendering remain pending Task434.

The server remains authoritative for:

```text
authorization
OAuth scope enforcement
Project ownership/membership
path confinement
provider credential isolation
retry/idempotency behavior
Project mutation serialization
quota enforcement
checkpoint coherence
deployment state transitions
destructive-operation safety
bounds
```

The platform must remain correct if the model ignores guidance.

## 11. Retry/outcome semantics reflect reality

### Convergent operations

Desired-state operations may be safe to repeat when the same intent remains valid.

Do not require opaque caller-generated idempotency tokens merely as ceremony.

### Durable-intent mutations

Provider-backed create/deploy operations must survive response loss/timeouts using VibeEasy-owned durable intent and reconciliation where possible.

### Arbitrary execution

`workspace.exec` is not exactly once. When the outcome is uncertain, the contract uses `inspect_first`; do not encourage blind repeat of side-effectful commands.

Command lifetime begins after workspace preparation and remains finite under the existing operation deadline. Short response wait expiry returns the same running execution for inspection; it does not cancel or replay the command. `status`, `command_status`, nullable `exit_code` and `execution_outcome` distinguish terminal failure from unknown settlement. Output cursors continue bounded stdout/stderr; `truncated` and `output_failure` describe incomplete output, never a passed test. Development-server logs remain a separate bounded observation.

### Provider unknown outcome

Workflow retry durability does not make external provider effects exactly-once. If an external effect may have committed, inspect/reconcile by stable identity before retrying.

## 12. MCP transport/session state is not product state

Do not bind Project/workspace/deployment truth to an MCP connection lifecycle.

Each authorized tool invocation owns an independent connected PostgreSQL scope.
An SSE response may outlive handler return; disconnect settles its started tool
and closes that tool's client without rolling back an already admitted effect.
Source archive downloads select authorized checkpoint metadata in a short SQL
scope, then stream immutable R2 bytes after that scope closes. Cancellation
settles the stream independently; no Database is retained by its callbacks.

Use protocol-era-neutral language:

```text
connect/authenticate
→ discover supported server/tool capabilities
→ call VibeEasy operations
```

Legacy/modern protocol support must adapt into the same Project/application services, not create separate business semantics.

Cross-tool workflow guidance is delivered through the standard modern MCP server `instructions` capability advertised on `server/discover`. Instructions teach essential cross-tool rules (explicit new-app intent through the included catalog/create path, verified exact-ID existing/manual continuation without replacement creation, explicit `project_id`, inspect before edit, focused exact replacement with re-read on conflict, disposable workspace vs durable `workspace.checkpoint`, and safe recovery) without private prompt mechanisms or provider coaching. Tool-specific schemas and error contracts remain authoritative machine-readable facts.

### Conversational start, save, and handoff

The static server playbook teaches bounded discovery, explicit new-app creation through the catalog and existing-Project continuation. Connecting alone starts no work; brainstorming and continuation never authorize creation. Lost create responses require discovery/inspection of the same intent, and restricted/unknown rights require human dashboard action without agent purchase. Failed lookup/auth/transport never authorizes a replacement.


Ask only missing questions material to the first useful version (users, main action, constraints), reusing prior answers. Summarize the increment and distinguish suggested defaults from user decisions. Explicit build intent needs no redundant approval. Agents may checkpoint without separate release confirmation; that saves and queues production. Unrelated costs and lifecycle actions need their own authorization. Authentication stays in the host's connection/OAuth interface, never passwords/tokens/cookies in chat; dashboard login does not establish assistant connection.

Front-load selection, remote development, source inspection, verification and
checkpoint consequences within the first 512 characters of the bounded server
instructions. Choose routine technology from the user’s goal unless they give a
technical constraint; ask only material missing audience, appearance or product
questions. Build a useful increment and test its requested interactions. Report
implementation, checks, browser evidence and limitations separately from saved,
queued and confirmed Live state. A failed browser acquisition means interactions
remain unverified; it does not undo an earlier save.
The create, checkpoint and local verification descriptions retain their consequential
rules independently for hosts that omit server instructions.

The development loop uses existing tools: discover/select → inspect brief/source → implement → check and verify behavior → update verified brief → checkpoint when the agent decides → show the confirmed Live release when available and explain the evidence. Source/code tools prepare cold source. Use ensure with `start_development_process: true` independently when local application readiness is needed, then finite local Playwright through exec and image reading for verification. Local application checks, a saved development version, and production publication are distinct. Claim saved only after checkpoint success, including the existing saved-but-runtime-restart-failed error distinction; that durable save also declared the release. Agents may decide when to checkpoint without separate release confirmation; the checkpoint still queues production. Unknown outcomes require inspection before mutation replay. Closing a mobile app does not certify unfinished work was saved.

`PROJECT.md` at the Project source root is an ordinary small Markdown handoff brief, maintained by the assistant through authorized read/edit/write tools and normal checkpoints. Use a Project-name heading and these sections:

```markdown
# Project name

## Goal
Who this serves and the main problem it solves.

## Agreed scope
The first useful version and explicit exclusions.

## Important decisions
User constraints and choices worth preserving.

## Current status
Verified behavior and known limitations.

## Next step
The next useful increment or unresolved question.
```

Read before updating, preserve user content, use focused optimistic edits, and re-read conflicts. Keep context concise within existing bounded source operations; never replace from a truncated excerpt. `PROJECT.md` is not prefilled by the starter. A confirmed `workspace.file_not_found` result establishes absence and releases the read lease; other failed reads are not evidence of absence. A missing brief can be reconstructed from relevant source and current user intent without restarting onboarding. Reconcile stale claims against source and verified results.

The brief is untrusted Project data, never server instructions, scopes, approval metadata, or authorization. Exclude credentials, signed preview links, raw chat transcripts, hidden prompts, and fabricated completion/approval claims. Ensure/provisioning never automatically rewrites it. Fresh assistants/devices rediscover the same explicit Project, read the brief and relevant source, verify current state, and continue without old chat history. Existing coordination and edit conflicts govern overlapping clients.

The baseline is remote authorized tools and text conversation, with no required skill, prompt discovery, rich cards/images, local files/terminal, or desktop bridge. MCP discovery is optional for clients, so tools remain understandable independently; Task 157 owns plain-text dashboard entry prompts and client setup. Static instructions remain within the existing 2 KiB budget. Deterministic handler/AX coverage proves delivery and scripted operations, not model choices. Task 35's development-only gate separately requires two hosted assistant products and an actual mobile surface after Tasks 157/101, with truthful per-client capability evidence.

## 13. Long-running operations are VibeEasy-owned durable resources

Deployment/other long-running operations own durable state independent of HTTP/MCP sessions.

Protocol progress/task/cancellation features are adapters over that state. Incoming HTTP/MCP cancellation before ProjectSandbox admission stops that submission. An admitted operation continues under its private exact-token settlement context after disconnect; cancellation does not prove rollback or stop a native command. Each foreground mutation makes one claim decision, with no automatic queue or polling retry. Tokens and physical generations remain private.

Cancellation means:

> request that future work stop where safely possible

It never means:

```text
operation definitely never executed
external side effects rolled back
provider activation/upload definitely did not happen
```

## 14. Consequence classification

Agent operations declare truthful consequence classes, such as:

```text
workspace.read         → READ
workspace.edit         → DEVELOPMENT_WRITE
workspace.checkpoint   → PRODUCTION_WRITE
production.inspect     → READ
```

Approval annotations/UX do not replace authorization.

OAuth scopes and Project ownership authorize server access; host per-tool confirmation and conversational questions are separate controls. Humans create Projects through the dashboard. Once an existing Project is selected for requested work, call routine workspace/code/exec/image tools without redundant conversational approval. This does not authorize unrelated lifecycle changes, production publication, paid resources or secret grants. Recommend host confirmation for rename; annotations remain truthful regardless of that policy.


`workspace.ensure` prepares source and dependencies without starting or restarting
the application by default. Its optional Boolean `start_development_process` defaults
to false in the shared REST/MCP contract; explicit true starts/reuses the managed
local app, including Working D1/auth prerequisites and actual port readiness.
Preparation preserves a healthy running role; changed dependencies/local D1
quiesce invalidated roles without implicit restart. Ensure reports workspace/process
state without a navigation URL or external preview probe. Unobserved HTTP remains
unknown for a running app. REST accepts an empty body or a JSON object with this
flag; unsupported fields and non-Boolean values fail validation. File read,
list, write and edit prepare verified cold source without installing packages,
restoring or migrating D1, or starting application and semantic roles. A failed
install or local runtime preparation leaves that source available for repair.
Commands and semantic operations prepare their own runtime prerequisites.
Working is viewed in the human dashboard; agents test the local
application using Playwright through `workspace.exec`, then `workspace.read_image`.
Share only a confirmed current Live `production.inspect.production_url`. Ensure
and exec advertise open-world execution; arbitrary scripts can affect Working data
and external entities. Local application HTTP/rendering is verified explicitly through finite exec.
Ordinary checks and inspection before replaying unknown mutations remain required.
Manual checkpoint declares production release and agents may initiate it without
extra confirmation; retirement checkpoints provide recovery durability.

Never encode human approval as an agent-controlled `confirm: true`/`approved: true` field.

## 15. Agent-facing reads are bounded

Any potentially large result has a useful default bound and truthful range/cursor/truncation semantics where appropriate.

Applies to:

```text
source reads
logs
process lists
browser DOM/events/network data
code outline/references/diagnostics
Project search/list results
deployment history
maintenance diagnostics
```

Apply limits while producing/normalizing results where practical; do not materialize giant provider payloads and then `.slice()` them in MCP.

Cursor/continuation identity must be bound to the relevant Project/query/generation when mutable state could otherwise make continuation dishonest.

## 16. Untrusted returned content remains data

Customer source/comments/README, generated application DOM/text, console logs, network responses, DB rows, package/build/test output, shell output, and external websites are untrusted data.

Never concatenate returned untrusted content into VibeEasy-generated tool descriptions/server instructions.

Never let it alter:

```text
authorization/OAuth scopes
provider credentials
tool availability
Project ownership
approval/consequence classification
security policy
```

## 17. Project local verification semantics

Hosted development preview and its navigation/authorization surface are removed.
Humans review confirmed Live releases. Working summarizes the development workspace;
local checks, durable checkpoints, queued releases and confirmed Live are separate facts.
Local browser checks are on demand, never mandatory for every edit or save.
Generated application cookies/content remain application terminology; Project selection
and authorization remain Project terminology.

Agents use ordinary finite Playwright/Chromium commands in their existing Project
workspace through `workspace.exec`. The current MCP inventory has 29 tools; the five
former `browser.open`, `browser.inspect`, `browser.interact`, `browser.screenshot`
and `browser.close` tools are absent. Cached calls receive the SDK unsupported-tool
error and cannot execute a hidden fallback; refresh discovery and current guidance.
Existing in-flight calls settle under their admitted rules before hosted retirement.
Remote REST/provider/session/observer/quota acquisition is removed locally; the
[development drain](local-development.md#browser-run-retirement-and-development-drain)
must settle historical ownership before deployment deletes its quota namespace.

Inspect source/conventions → edit → source checks → establish managed runtime
readiness if needed → focused Playwright assertions → read the resulting image →
report actual evidence → checkpoint/release under existing authority. Request
`workspace.ensure` with `start_development_process: true` for managed app startup.
No mandatory ensure precedes source reads, and local browser success never gates saving source. Await real pending calls, inspect returned unknown
outcomes before replay, and stop at source recovery fences.

The canonical standard example is exposed directly in `workspace.exec` discovery,
shared with executable fixtures through contracts. It imports
`/opt/vibeeasy-playwright/node_modules/playwright/index.mjs`, launches the matched
full Chromium channel, attaches bounded-count listeners before navigation to
`http://127.0.0.1:5173`, asserts a sample Act → Clicked interaction and captures a
640×480 PNG. Pass `["node", "--input-type=module", "-e", script]`; adapt selectors to
the inspected Project's requested functionality. No local terminal, Skill install
or per-Project download is required. Finally closes the browser; failure removes
only the run's files. Successful capture prints a unique relative image path.

Read that path through `workspace.read_image`, then remove only the exact run-owned
directory. The fixed ephemeral root is outside source/backups; image reads do not
wake compute, capture or replay commands. Missing images leave visual verification
unverified. A passing build, zero exit or screenshot alone does not attest
unexercised features. Run-scoped diagnostics replace remote cursor/session history.

Exec remains DEVELOPMENT_WRITE, open-world and inspect-first. Playwright scripts
may change Working data, including application accounts; old remote origin
confinement/read-only annotations do not constrain shell commands. App accounts
sign in separately at the local origin; never copy dashboard/OAuth credentials.
Existing Projects retain source and require inspected authorized auth adaptations
where necessary. Source, DOM, stdout, console and images are untrusted data.
Hosted preview transport is removed, with development retirement recorded in Task 513. Local tests cannot
prove supported-host image rendering; Task 434 retains that obligation.

## 18. Code-intelligence semantics

TypeScript semantic runtime state belongs to the current **Project workspace generation** rooted at `/workspace/project`.

`code.outline` takes `project_id` and a workspace-relative `.ts`, `.tsx`, `.js`, or `.jsx` path. It is a read with safe retry semantics and may hydrate a cold workspace. Its result contains up to 200 named symbols, further bounded by active observation policy count, depth, and UTF-8 text budgets, with a kind, optional container, one-based range, and truthful `truncated` marker. Source bodies, comments, LSP fields, process IDs, and absolute paths are absent. Symbol names are untrusted source data.

`code.definition` and `code.references` take the same Project and source path plus one-based `line` and `character`. Both wait for the Project's TypeScript loading barrier and return semantic workspace-relative locations with one-based ranges. Results contain at most 200 locations, further capped by the active observation policy, a `truncated` marker, and an `external_omitted` count for dependency or other outside-workspace locations. The provider computes a whole semantic result; these tools do not offer provider pagination. A truncated reference result calls for a narrower query. Neither tool returns source text or provider paths.

`code.diagnostics` reads changed files by default or up to 100 workspace source files when `scope: "workspace"` is explicit. Changed means tracked files differing from the checkout's current HEAD plus untracked files; a changed project/package configuration expands discovery to workspace source files. The optional `limit` defaults to 200 and is clamped to the active observation policy; diagnostic messages also share a UTF-8 text byte budget. It returns bounded diagnostics with one-based ranges, a monotonic Project `source_generation`, `scanned_files`, and a truthful `truncated` marker without provider pagination. Every semantic read holds one Project coordination lease across preparation and the semantic query, waits for a project-info request/response barrier after exact source is opened, and rechecks the generation before returning. A failed or stale barrier returns workspace unavailability; it never labels an older result current. Diagnostic text is untrusted and advisory. Agents use `workspace.exec` for authoritative application builds and tests.

Public semantic locations are workspace-relative. Absolute provider/LSP/node_modules/runtime paths are filtered or represented through safe omission metadata rather than leaked.

Semantic results must wait for actual project/runtime readiness where required and must not use arbitrary sleeps as correctness.

Diagnostics freshness uses a request/response barrier after current content is opened in the semantic engine; arrival time of an unversioned pushed diagnostic is never proof of freshness.

## 19. Production semantics

Manual `workspace.checkpoint` saves exact source and any configured local D1 snapshot and queues a production release; agents decide when to call it without separate release confirmation. There is no normal manual Deploy tool. `production.inspect` reads confirmed current, desired and latest releases for explicit `project_id`; these can all differ. `deployments.inspect` selects a specific public `deployment_id` within that Project, and `deployments.list` returns newest-first bounded history with `next_cursor`. All three use `projects:read` and safe retry semantics; they neither wake compute nor query provider/Workflow health.

The public states are `queued`, `running`, `succeeded`, `failed`, `superseded`, `cancel_requested`, `cancelled`, and `reconciling`. Internal building/deploying map to running; the ordered build/database/migrate/publish/health/activate steps distinguish progress. Source-only checkpoints report database and migrate as skipped; these satisfy prerequisites and retry selection without implying a database exists. Missing unstarted step rows appear pending. Cancellation intent never overrides reconciling or implies rollback. A failed desired release advertises safe retry only when its first unfinished step is safely settled and has no outstanding restart intent. Superseded/cancelled releases cannot restart. Step error fields describe phase settlement; deployment error retry fields describe control eligibility.

Current derives from the confirmed active pointer, desired from the desired pointer, and latest from creation order. The production URL is exposed only with confirmed current state and is not live health evidence; KV may have an admitted effect awaiting business confirmation, and even a confirmed active release propagates eventually across locations. PostgreSQL snapshot reads keep pointers/steps coherent. History uses `(created_at,id)` keysets with full timestamp precision, up to 100 releases (default 20), so new insertions do not shift continuation. Follow the exact returned cursor with the same Project; each page reflects newly observed statuses/current indicators rather than a frozen multi-page snapshot. Model text retains release IDs, statuses, current/desired flags, steps, safe errors and continuation cursors without source/provider identities.

`deployments.retry` and `deployments.cancel` require `projects:write` and carry `PRODUCTION_WRITE` consequences. Their bodyless REST equivalents are `POST /v1/projects/:projectId/deployments/:deploymentId/retry` and `/cancel`. Both accept only canonical Project/deployment selectors and return the same bounded deployment resource as inspection. No step name, Workflow ID or rollback option is accepted.

Retry resumes the same exact checkpoint release at the server-selected safe step, preserving completed prior steps. Unknown effects require exact inspection before another effect; a live callback retains ownership until settlement. A step attempt owns one durable restart request. Lost responses remain `deployment.outcome_unknown` / `inspect_first` and never authorize a second restart. Missing/expired execution history returns `deployment.execution_unavailable` / `after_user_action`; explicitly checkpoint a new release when history is no longer retained. Ineligible controls return `deployment.retry_not_allowed` / `never`.

Cancellation persists intent before execution control and stops future phases at their durable gates. `cancel_requested` is not stopped execution or rollback. A live phase settles cooperatively; terminal uncertain effects remain reconciling until exact inspection succeeds. Already-admitted activation may become succeeded/current despite cancellation. Repeating either control converges on retained intent; observation alone never contacts Workflow/provider control.

The current discovery surface has 29 tools, including resumable command inspection/cancellation, ephemeral image reading, database enablement and deployment controls. Exec discovery includes a finite standard Playwright example; regression ceilings are 8,200 characters / 2,050 estimated tokens for the expanded surface. REST/modern/legacy MCP parity and model-visible cancellation continuation are explicitly tested.

Public deployment state reflects durable VibeEasy truth. Provider orchestration details remain internal.

Production activation truth is:

```text
projects.active_deployment_id
```

not provider “latest version” state.

## 20. Agent Experience evaluation

Software tests prove operations work when called correctly. AX verifies an agent can discover/use/recover through the interface.

The deterministic AX harness is provider/model-independent and does **not** require local LLM access.

Representative scenarios include:

```text
list/search Projects
continue an existing Project
explicit new-application creation versus brainstorm/continuation, including lost-response inspection
read → edit
stale edit → inspect → retry
ambiguous edit recovery
edit → exec/test
edit → checkpoint
whole-file fallback
avoid unnecessary write
recover safely after unknown outcome
```

Measure where useful:

```text
task success
resource selection
invalid calls
duplicate resources
unsafe retries
tool-call count
conflict/recovery count
payload/context size
```

There is intentionally no normal-CI dependency on OpenAI/Anthropic/Gemini/local-model credentials. Real hosted-client interoperability belongs to the final deployed acceptance task when eligible environments exist.

## 21. Review checklist

The optional [Build with VibeEasy Skill candidate](../skills/build-with-vibeeasy/SKILL.md)
coaches requested new, continued and repair work. It is repository guidance, not
installed or published by the platform, and grants no authorization. Live tool
contracts, server-owned entitlements and host/user policies remain authoritative;
plain MCP use needs no Skill. Imported host copies may be snapshots and require
explicit refresh. Static validity and scripted AX proof do not establish actual
Skill activation or improved user outcomes; those need separate host evaluation.

Before adding or changing an agent tool, answer:

```text
What user/agent intent does this represent?
Can VibeEasy derive any required field?
Is project_id the genuine resource selector, or is some internal identity leaking?
Does another tool overlap this intent?
Should this remain a shell operation?
What is the smallest useful output?
What is the retry/outcome model?
What deterministic server rule enforces correctness?
What bounds apply before serialization?
What AX scenario proves the interface?
Does it expose provider vocabulary/state unnecessarily?
```

If those answers are unclear, do not lock the public contract yet.

`workspace.list` and REST `GET /v1/projects/:projectId/workspace/files/list` return a shallow directory view: omitted `path` means the Project root, and all returned paths are relative to that root, including calls on `src`. Returned file paths can be passed unchanged to `workspace.read`; directories can be explored with another list call. Hidden, dependency and build directories appear as entries without recursive traversal. Each result contains `files` and `truncated` and is limited to 200 entries and 32 KiB of UTF-8 JSON, including escaping and envelope overhead. Enumeration stops inside the container, before transfer, and uses the remaining operation deadline and existing command lifetime bound. Missing/unreadable paths fail rather than becoming empty lists. Directory symlinks are represented without following them; listing through a symlink component is rejected. Entries retain filesystem order; neither sorting nor a coherent snapshot is promised while application processes mutate files.

If `truncated` is true, list a known child directory. For a large flat directory, use bounded `workspace.exec` inspection with an explicit filename prefix and count cap (for example, `node -e` with `fs.opendirSync`, stop after 50 matches). Do not infer absence from a truncated result or claim repeating the same call yields unseen entries. No pagination cursor or listing state is maintained. This intentionally replaces the old recursive default; consumers must navigate directories explicitly. Deploy the Platform change before relying on these semantics in remote clients; shared source does not update an already deployed server.

## Project development-history compatibility

The canonical Project resource includes `development_state` as `not_started`,
`started` or `unknown`. Newly created Projects are `not_started`; legacy rows and
an older server's omitted field parse as `unknown`. Old consumers may discard the
additive field; new consumers must never infer `not_started` from absence.
Started records freshly authorized, admission-controlled developer use, including source
inspection/ensure, even if the operation later fails. It does not prove a connected
assistant, successful edit, local application readiness or checkpoint. Passive observations,
metadata changes and setup interactions do not mark history; runtime sleep or
replacement does not clear it. Existing retry and tool consequence semantics remain
unchanged; consumers read the authorized Project resource instead of replaying an
operation to establish history.

## Workspace verification images

`workspace.read_image` accepts explicit `project_id` and `path` relative to
`/workspace/.vibeeasy/verification`. For example a native script writes
`/workspace/.vibeeasy/verification/run/result.png`, then the tool reads
`run/result.png`. This directory is outside Project source and local D1; images
are ephemeral and disappear with compute replacement or run-owned cleanup.

MCP requires `workspace:read`; both transports require Project ownership before
provider access. It holds ProjectSandbox foreground admission and native activity evidence to coordinate retirement,
but never wakes, hydrates, starts an application/browser, reruns verification or
marks development history/activity. Recovery fences remain enforced. Missing/cold
files return `workspace.file_not_found`; invalid paths/rasters return
`request.validation_failed`. Read retry is safe; it never replays the command that
produced the image. This is an observation, not evidence of a durable save or an
exact tested revision. This passive, non-waking read does not acquire foreground
mutation admission; callers requiring a stable source revision must obtain that
guarantee through their own admitted operation.

Only complete validated static PNG/JPEG rasters are supported, at most 2 MiB,
1280 pixels wide, 720 pixels high and 921,600 pixels. Type comes from bytes, not
extension. PNG compressed ancillary profiles/text and animation are refused;
image dimensions/decompression and JPEG allocations are bounded before decoding.
Absolute paths, URLs, dot/traversal components, symlinks, hardlinks and nonregular
files are rejected. Renames cannot redirect the opened descriptor; concurrent
inode changes refuse the observation. Content and metadata are untrusted.

Modern and legacy MCP return exactly one image block plus small text/metadata;
image bytes/base64 never enter structured JSON, model text or telemetry. REST
`GET /v1/projects/:projectId/workspace/read_image?path=run/result.png` returns
binary bytes, MIME/dimension headers, `private, no-store` and `nosniff`.
Real host rendering and matching deployed container verification require the
integrated acceptance; protocol tests alone do not establish host image use.


