# Task 301 — Remove Agent Project Creation and Rewrite MCP Operating Contract

**Status:** Queued — execute after Task 300.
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
- [ ] projects.create absent from MCP discovery/manifest/runtime;
- [ ] bearer/general REST cannot create Projects;
- [ ] dashboard session creation remains functional;
- [ ] MCP instructions direct new intent to dashboard;
- [ ] agent-interface docs match final behavior;
- [ ] AX covers empty/new-intent behavior;
- [ ] database enable remains available;
- [ ] tool-count/token ceilings remeasured;
- [ ] full deterministic gate passes.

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
MCP removal:
Manifest/tool count:
General REST removal:
Dashboard creation regression:
Instructions rewrite:
Agent-interface docs:
AX empty/new intent:
Existing Project development regression:
Database enable regression:
Full gate:
Deviations:
```