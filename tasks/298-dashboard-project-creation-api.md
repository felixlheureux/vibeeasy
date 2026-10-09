# Task 298 — Dashboard-Session-Only Atomic Project Creation API

**Status:** Complete — 2026-10-09.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** Task 297 creation catalog/policy.
**Successor:** [299 — Dashboard New Project Flow](299-dashboard-new-project-flow.md)

## Goal
Move Project creation onto one control-panel session-only server path while reusing `ProjectsService.create` and making initial capability selection atomic with Project admission.

## Authoritative path
```text
dashboard browser session
→ control-panel BFF
→ control-panel-only Platform endpoint
→ ProjectsService.create
→ PostgreSQL Project/template/capability transaction
```

The general `/v1/projects` machine API must no longer be the creation authority after Task 301, but this task establishes the new human-session path first so there is no broken intermediate dashboard state.

## Input contract
Create a dedicated control-panel creation schema containing only:
```text
name
template
database_enabled
```

`template` is required in this dashboard flow because the human explicitly selected it.
`database_enabled` is the initial capability selection. It is validated against Task 297 server-owned policy in the same ProjectsService transaction.
Do not include the optional idea/handoff text. That remains browser-local and is never sent to Platform.
Do not expose user-supplied idempotency controls in UI.

## Session-only boundary
Add a control-panel Platform endpoint under the existing `/v1/control-panel` family, not the general machine API.

Requirements:
```text
session cookie required
Authorization/Bearer must not be accepted as creation authority
same existing account/session verification path
no browser-supplied caller-type header/flag
no OAuth scope as substitute for dashboard session
```

If both cookie and Authorization are present, creation authority must come from the intended dashboard session contract only.

## BFF boundary
Add an explicit same-origin dashboard creation mutation using existing BFF conventions.

BFF must:
```text
require dashboard origin / same-origin fetch metadata
parse canonical shared input
forward only host cookie + bounded JSON
never forward Authorization
never expose Platform/provider headers
```

## Atomic service semantics
`ProjectsService.create` owns one transaction for:
```text
workspace ownership resolution
template create-enabled validation
active immutable version selection
database required/default validation
Project insert/natural intent recovery
copied database_enabled state
quota check
```

Do NOT implement create Project then database.enable as a second mutation.
App + database=false must fail before Project creation.
Basic/Website/Game may be created with database=false or true according to Task 297.

## No runtime/provider effects
Creation must not wake Sandbox, hydrate source, install packages, create D1, checkpoint, deploy or publish.

## Retry / lost response
Preserve current creation convergence semantics. A lost dashboard response after commit must be recoverable by Project list/search/name identity rather than creating a second Project.

## Testing
Prove cookie session creates Project; bearer-only control-panel creation is rejected; cross-origin POST rejected; invalid combinations rejected before insert; App DB-off rejected; Basic DB-off/on accepted; response loss does not duplicate; no runtime/provider calls.

## Acceptance criteria
- [x] dedicated control-panel session-only creation endpoint exists;
- [x] BFF exposes one same-origin creation mutation;
- [x] ProjectsService remains sole business owner;
- [x] starter + initial DB capability are atomic;
- [x] bearer/OAuth cannot use creation endpoint;
- [x] no compute/provider side effect occurs;
- [x] lost-response behavior remains convergent;
- [x] full deterministic gate passes.

## Stop condition
Stop when the dashboard has a secure backend creation path. Do not build the UI or remove old MCP/general REST creation yet.

## Non-goals
```text
No wizard UI
No MCP removal
No Guide changes
No source hydration
No post-create capability mutation
```

## Completion report
```text
Control-panel endpoint:
BFF endpoint:
Session-only enforcement:
Atomic capability selection:
Lost-response behavior:
No-runtime/provider proof:
Tests:
Full gate:
Deviations:
```
## Execution notes (2026-10-09)

Authoritative path: exact BFF POST /api/projects → session-only Platform POST
/v1/control-panel/projects → ProjectsService → PostgreSQL. Reuses existing Auth
session verification, catalog policy and natural intent admission. Membership is
locked inside the transaction; no provider work participates. Inputs are untrusted,
strict and byte-bounded; response loss remains inspect_first and name-convergent.
Docs impact: architecture.md + control-panel-frontend.md + configuration.md.

Research: pinned Better Auth 1.7.7 and Hono 4.13.8; inspected current verifier,
BFF, session facade and pinned Hono body-limit implementation. Current Better Auth
[getSession header contract](https://better-auth.com/docs/concepts/api),
[Fetch Metadata](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site)
and [Workers guidance](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
confirm the existing mechanisms. No dependency/config upgrade. Both byte readers
bound actual streamed bytes rather than trusting Content-Length.

First focused results: 38/39 BFF tests passed; the existing assertion that all
creation was unmapped returned 401 instead of historical 404. Changed only that
obsolete assertion to require unauthorized creation rejection; retained unrelated
mutation rejection proof and added dedicated authorized/negative creation coverage.
PostgreSQL preflight failed before tests because sandbox denied Docker socket
access, confirmed by docker info. Next experiment: same exact focused integration
command with local Docker access, owned Testcontainers teardown. No product timeout
or test prerequisite changed; no provider/cloud resources created.

Second focused evidence: existing catalog/admission PostgreSQL proofs passed
14/14; new HTTP matrix failed when the sixth Project hit the real default quota
of five, then lost-response setup inherited that capacity failure. Fixture now
explicitly selects the supported test quota of 100 (matching the catalog matrix);
production quotas unchanged. BFF rerun 39/39 passed. Typecheck found test-only
Headers iteration/unknown JSON typing; corrected tests to use forEach and safe
object assertions. Next proof reruns the affected fixtures and typechecks only.

Additional race proof first failed in fixture cleanup: pg Client has no pool
release(). Inspection of packages/db/src/client.ts showed request-scoped Client,
not Pool. The initial gate/contender also shared that Client, so the poll did not
observe the intended independent blocking boundary. Corrected fixture to own three
independent real PostgreSQL connections; rollback/end in finally. No product change,
clock increase, sleep or retry added. Streamed byte-bound proof passed.

Final-candidate checkpoint: focused creation 7/7; catalog/admission 14/14;
BFF 39/39; session facade 11/11; Platform and dashboard typechecks,
architecture, convention, docs and changed-file Biome checks passed. Race fixture
now observes a real blocked admission and rejects membership revoked before the
lock is acquired; cleanup rolls back and ends its independent Clients.

Full-gate question: does the clean final implementation preserve every deterministic
owner, including unrelated machine/session/starter/runtime behavior? New evidence:
all affected boundaries passed after fixture corrections, with no temporary probes.
Run exact corepack pnpm check --summarize, fresh/uncached repository default graph,
local Docker/Testcontainers only. A cheaper focused run cannot prove the task's
required complete gate. No cloud/provider deploy/reset scope. Cost: full local test,
TypeScript and build graph. Cleanup: test-owned container/database/runtime teardown;
ignored Turbo summary retained as standard validation evidence. No debug residue.

## Completion evidence

- Control-panel endpoint: POST /v1/control-panel/projects; cookie-only session,
  Authorization (including mixed credentials) rejected, independent origin checks.
- BFF endpoint: POST /api/projects; exact same-origin mapping, strict canonical
  name/template/database_enabled schema, shared 2 KiB streamed-byte framing ceiling,
  cookie-only forwarding, safe response headers, no caller/provider header forwarding.
- Atomic capability selection: sole ProjectsService transaction owns workspace
  resolution, membership lock/recheck, immutable starter/default/required policy,
  natural intent recovery, quota and Project insert. No follow-up database mutation.
- Lost response: simulated BFF response loss after real commit; name search found
  exactly one Project and concurrent replay returned that same identity. inspect_first
  remains explicit, with no automatic retry or user idempotency control.
- No-runtime/provider proof: real PostgreSQL HTTP/BFF creation matrix with fail-on-call
  Project Sandbox/coordinator/source-backup/Workflow bindings; zero calls. App DB-off
  and invalid/extra inputs reject before insert; Basic/Website/Game DB-off/on pass.
- Authorization race: independent PostgreSQL connections hold admission, revoke
  membership after workspace resolution, then release the lock; admission rejects
  before insertion. Fixture Clients roll back/end in finally.
- Tests: creation integration 7/7, catalog/admission regression 14/14,
  BFF 39/39, session-facade regression 11/11; affected typechecks passed.
- Full gate: corepack pnpm check --summarize passed 32/32 tasks, zero cached,
  1,825 reported tests, 3m13.544s. Standard ignored Turbo summary:
  .turbo/runs/3KSfyPhwo8jM7P638KiUNx9HAvs.json.
- Docs impact: updated architecture.md, control-panel-frontend.md and
  configuration.md for the backend session path and shared request byte ceiling.
- Provider tests: no hosted/provider run or deployment; this task changes admission
  only and explicitly forbids runtime/provider effects. Local PostgreSQL and complete
  deterministic Worker/runtime owners ran freshly.
- Debug residues: none; temporary gate transcript removed after bounded results
  were recorded. Standard ignored Turbo summaries/logs retained as validation evidence.
  All owned Testcontainers/isolated databases/Clients used normal teardown; no cloud
  resources were created. Tracked/untracked diff reviewed; only intended task changes.
- Deviations: none. UI and old MCP/general REST creation remain for Tasks 299–301.
  Next executable: Task 299.
