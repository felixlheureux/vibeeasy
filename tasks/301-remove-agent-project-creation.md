# Task 301 — Remove Agent Project Creation and Rewrite MCP Operating Contract

**Status:** Complete — 2026-10-09.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** dashboard creation/handoff Tasks 297–300 complete.
**Successor:** [302 — Dashboard-Only Project Creation Integrated Acceptance](302-dashboard-project-creation-acceptance.md)

## Goal
Remove Project creation from the agent/general machine surface and make the MCP operating contract consistently dashboard-first for new Projects.

## Remove from machine surface
```text
projects.create MCP registration
projects.create manifest entry
MCP create-only schemas/usability examples
general machine-authorized POST /v1/projects creation path
```

Do not remove `ProjectsService.create`; Task 298 control-panel session-only path uses it.

## General REST
`/v1/projects` remains for reads/search and existing-Project operations. Creation must not be reachable through another bearer/OAuth alias.
There is no backward-compatibility requirement for agent Project creation.

## MCP instructions
Rewrite authoritative `MCP_SERVER_INSTRUCTIONS`.
New model:
```text
list/search existing Projects
0 matching Projects → tell user to create one in VibeEasy dashboard
1 matching Project → offer/continue
several → help select/search
new-app intent with no Project → direct user to dashboard
after creation → list/search/select and continue
```
Do not tell the model to work around this via REST.

## docs/agent-interface.md
Remove active prose for projects.create, search-before-create, explicit-new-app creation, creation approval/consequence entries, and workflow examples. Preserve historical completed task files.

## Tool budget
Re-measure manifest characters/tokens and update regression ceilings from actual output. `projects.database.enable` remains.

## Security proof
Prove MCP discovery lacks create; compatible protocol profiles lack create; bearer POST cannot create; dashboard cookie path still creates; OAuth has no alternate route; list/search/inspect/database-enable remain functional.

## AX behavior
Update deterministic model fixtures so `build me a new game` with no Project yields concise dashboard-creation guidance rather than loops/fabricated success. Once a Project exists, the agent should select it and proceed normally.

## Acceptance criteria
- [x] projects.create absent from MCP discovery/manifest/runtime;
- [x] bearer/general REST cannot create Projects;
- [x] dashboard session creation remains functional;
- [x] MCP instructions direct new intent to dashboard;
- [x] agent-interface docs match final behavior;
- [x] AX covers empty/new-intent behavior;
- [x] database enable remains available;
- [x] tool-count/token ceilings remeasured;
- [x] full deterministic gate passes.

## Stop condition
Stop when there is no supported machine-agent creation path and all active guidance matches dashboard-only creation.

## Non-goals
```text
No removal of rename/archive/reopen
No removal of capability enable
No dashboard UI changes
No compatibility shim for projects.create
```

## Completion report
```text
MCP removal: registration, manifest, obsolete public creation schema and examples removed; modern/legacy stale calls rejected.
Manifest/tool count: 31; 6,733 characters / 1,684 estimated tokens; ceilings 6,800 / 1,700.
General REST removal: no POST creation handler; bearer/mixed slash/create/cookie-only aliases denied.
Dashboard creation regression: 7/7 real PostgreSQL tests, including capability policy, membership, concurrent replay, response loss and no provider work.
Instructions rewrite: dashboard-first empty/new intent; explicit existing Project selection; no REST workaround.
Agent-interface docs: updated alongside architecture, vocabulary, engineering/testing/local guidance.
AX empty/new intent: scripted empty new-game handoff and later search/select/read; 17/17 tests.
Existing Project development regression: real SDK modern/legacy, list/search/inspect, source/exec/browser/checkpoint and retained rename disconnect proof.
Database enable regression: retained discovery/manifest, canonical selector-only contract and real PostgreSQL modern/legacy/REST convergence proof.
Full gate: fresh corepack pnpm check; 32/32 tasks, zero cached, 1,848 Vitest tests; 3m8.618s.
Deviations: cloud fixtures migrated to the real cookie-session API; private optional-DB catalog setup retired in favor of published Basic. Hosted rollout/acceptance remains Task 302.
```

## Implementation and proof record — 2026-10-09

- Removed MCP registration/manifest and general REST creation handler. Removed the obsolete machine creation schema and retry-key export; kept the internal `CreateProjectCommand` and `ProjectsService.create`, with unchanged PostgreSQL admission/recovery semantics. Dashboard still uses the canonical strict session-only contract.
- Discovery contains 31 tools. Actual compact manifest: 6,733 characters / 1,684 estimated tokens; ceilings tightened to 6,800 / 1,700. Instructions: 2,009 UTF-8 bytes against the existing 2,048-byte ceiling.
- Modern/legacy SDK HTTP rejects stale creation calls and retains list/search/inspect/database enable. Real OAuth bearer and mixed credentials cannot create at general REST, slash/create aliases or the cookie-only endpoint. Real PostgreSQL dashboard/BFF proof retains initial capability policy, concurrency, lost-response convergence and no provider work.
- Deterministic AX adds empty `build me a new game` → concise dashboard guidance → later search/select/read. Existing edit/exec/checkpoint/browser proof begins with an already selected Project. This is a scripted policy fixture, not an inference-model run.
- All cloud creation setup now uses the actual human cookie-session endpoint, separate from bearer MCP. Optional-database acceptance starts from published Basic and authors its observation endpoint through workspace tools; private template registration/cleanup is retired. Existing recovery/release/DB/isolation assertions remain. Hosted execution and rollout belong to Task 302 and were not run here.

Coverage mapping: machine creation discovery/schema/REST assertions removed with the retired feature and replaced by rejection checks; creation admission/quota/concurrency/source/capability/replay proofs retained in the service/dashboard tests; legacy disconnect durability migrated to isolated rename; invalid-input/error correlation migrated to the retained list route, with separate actual-Worker retirement proof. No retained behavior lost coverage.

Focused evidence: MCP adapters 34/34; PostgreSQL MCP regression 18/18; admission 10/10; dashboard creation 7/7; Auth RPC/OAuth 8/8; manifest/schema 14/14; AX 17/17; actual Worker HTTP 6/6. Cloud tooling type check and static gate passed before final acceptance.

First-failure evidence: the first broad gate stopped at `http.runtime.test.ts`'s obsolete creation-validation expectation (404 actual vs 400 expected), after 26/30 tasks completed, zero cached. The correction preserves validation-error correlation on `GET /v1/projects?limit=0` and separately proves retired POST returns canonical 404 for anonymous/bearer/cookie callers. Focused unchanged-clock Worker HTTP passed 6/6 before a second fresh full gate. Earlier focused failures were stale count/instruction/scope fixtures and shared rename state; corrected through exact fixture expectations and isolated domain admission. Docker preflight initially failed inside the filesystem sandbox; the available Docker runtime and real PostgreSQL tests passed with approved local-runtime access. No timeout, retry, scheduling, coverage or trust relaxation.

Research: pinned MCP client/server 2.0.0; checked [current tool specification](https://modelcontextprotocol.io/specification/draft/server/tools), [legacy tool specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) and [SDK release notes](https://github.com/modelcontextprotocol/typescript-sdk/releases). Pinned SDK dispatch rejects absent tools (`Tool <name> not found`); actual modern/legacy wire tests verify discovery/removal. No provider/protocol upgrade or new mechanism required.

Docs impact: AGENTS.md, project-vocabulary.md, agent-interface.md, architecture.md, code-architecture.md, testing.md, local-development.md and task-authoring.md now describe dashboard-only creation and retained machine development. Historical task evidence is unchanged.

Second broad-gate evidence: endpoint rejection succeeded, but the three new no-mutation assertions compared the entire shared PostgreSQL database while other integration files created/activated their own `Migration` Projects. Isolated 18/18 had hidden that unrelated-state race. Corrected the assertions to exact fixture ownership Workspace rows, ordered by Project ID, matching the original test's isolation boundary; no worker/scheduling changes. The smallest contention reproduction is MCP contract regression plus production-migrations integration on the normal shared test database. Fresh complete acceptance remains required after that affected proof.

The focused contention reproduction passed 55/55 across both integration files under normal scheduling. The third full gate is justified by this new evidence and the task's required fresh acceptance; smaller tests cannot establish that every required owner passes. Target: local deterministic repository only; cleanup: standard browser/Worker/Testcontainers teardown and exact scratch-log removal after redacted evidence is recorded.

Final acceptance: the third fresh complete gate passed 32/32 tasks, zero cached, with 1,848 Vitest tests, all required type/build/static owners and the fresh migrated-table/retained-row D1 check. Both earlier broad failures are preserved above rather than claimed as passes. No real-cloud/provider acceptance or deployed rollout was attempted for Task 301.

Debug residues: removed owned scratch scripts and temporary logs after preserving bounded failure/pass evidence here. No probes, debug overrides, credentials, traces or bypasses were introduced. Worker/browser/Testcontainers teardown completed; Docker inventory contains only the existing `vibeeasy-postgres` local-development container, which is unrelated and preserved. Worktree changes are intentional product/test/documentation changes.

Post-cleanup focused verification passed: five real PostgreSQL files 80/80 under normal concurrency and AX 17/17; final documentation/link check passed. No Vitest/workerd process remained before this verification; its own standard teardown completed. The temporary verification log was removed after recording these results.
