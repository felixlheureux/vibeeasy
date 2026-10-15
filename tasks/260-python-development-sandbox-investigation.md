# Task 260 — Investigate Python in the Development Sandbox

**Task contract:** 2
**Kind:** investigation
**Status:** planned
**Priority:** P1
**Depends on:** [111](111-sentry-defect-capture-and-source-maps.md), [112](112-control-panel-observability-and-privacy.md), [113](113-beta-observability-alerts-and-runbook.md)
**Open questions:** none

## Goal

Determine with measured evidence whether Python should be included in VibeEasy's canonical development Sandbox image, and define the smallest safe package set if the answer is yes.

### Why after Sentry

Python is a developer-convenience/runtime-image decision, not a beta correctness blocker. The P0 MCP usability fixes and Sentry defect coverage should land first.

## Scope

Independent/deferred prerequisite: this file is not automatically admitted at the end of the active queue. Preserve its stated prerequisites and obtain the already-required assignment/promotion before execution; this formatting update does not admit it.

### Stop condition

Stop at the evidence-backed decision. Do not install Python as part of this investigation.

### Non-goals

~~~text
No Dockerfile production change
No pip ecosystem support
No Python MCP tool
No generic "developer utilities" expansion
No unrelated image optimization
~~~

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued — execute after Sentry Tasks 111–113.
**Priority context:** P1 investigation
**Dependency context:** Tasks 111–113 complete.

### Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/local-development.md
docs/testing.md
docs/configuration.md
docs/external-dependency-research.md
apps/platform/Dockerfile
apps/platform/Builds.Dockerfile
apps/platform/Migrations.Dockerfile
apps/platform/src/ide/admitted-operations.ts
packages/config workspace/runtime policy
recent MCP dogfood / AX evidence
~~~

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

This task does not authorize adding Python.

Its single outcome is a go/no-go recommendation, backed by measured evidence, for whether Python should become part of the canonical development Sandbox image.

~~~text
[x] one decision outcome
[x] one runtime/image boundary
[x] one measured compatibility/size/cold-start tradeoff
[x] <=3 milestones
[x] no production behavior change unless a follow-up is created
~~~

---

### Engineering-quality gate

#### A. Audited runtime and current verification

The image inventory below is the original investigation baseline. At assignment inspect the current Dockerfiles and actual published image; preserve newer correct changes and record Python availability rather than assuming the historical absence remains true.

Development Sandbox image:

~~~text
apps/platform/Dockerfile
FROM node:24.21.0-bookworm-slim

installed:
curl
git
procps
coreutils
util-linux
tini
ca-certificates
Node + pnpm
VibeEasy runtime tooling
TypeScript language server tooling
~~~

Python is not installed.

The dogfood observation was:

~~~text
agent used workspace.exec for a small Python rewrite
→ python: not found
→ workspace.edit solved the task safely
~~~

This is not itself proof that Python belongs in the runtime.

#### B. Product question

Determine whether adding Python materially improves agent development efficiency enough to justify:

~~~text
larger Sandbox image
larger image pull/cold-start cost
additional runtime/package/security surface
another interpreter agents may overuse instead of structured MCP operations
potential dependency/version expectations
~~~

The preferred product rule remains:

> use structured workspace operations when they express the intent safely; use workspace.exec for genuine program/build/tool execution.

Python should be added only if it unlocks common legitimate workflows not well served by Node/shell/structured MCP operations.

#### C. Investigation scope

Research and measure:

~~~text
1. Current Debian Bookworm package options
   python3
   python3-minimal
   python-is-python3 if relevant

2. Image impact
   compressed/uncompressed layer delta
   resulting Sandbox image size
   image build time

3. Runtime impact
   cold Sandbox startup / ensure path
   no-regression warm path
   any native Sandbox publication constraints

4. Agent-use evidence
   review recent dogfood / MCP workflows
   identify concrete tasks where Python materially helps
   distinguish convenience from required capability

5. Security/maintenance
   CVE/update surface
   package-manager expectations
   whether pip would be present or intentionally absent
   whether arbitrary dependency installation would create new product expectations
~~~

Use official Debian package metadata and current Cloudflare Sandbox/container documentation where relevant.

#### D. Candidate designs to compare

At minimum compare:

~~~text
A. keep current image; no Python

B. add python3-minimal only

C. add full python3

D. add python3 + python-is-python3 symlink
~~~

Do not assume the command should be python rather than python3.

Do not include pip unless evidence specifically justifies it.

#### E. Production-build image question

Also inspect apps/platform/Builds.Dockerfile separately.

Do not automatically add Python to both images.

Answer:

~~~text
Would customer production builds legitimately require Python for native Node package toolchains?
Does current pnpm install/build already rely on system Python in any accepted starter/provider proof?
Would adding Python only to development create dev/build skew that matters?
~~~

If build-image Python is independently justified, create a separate implementation task or explicitly justify why the two image changes are inseparable.

#### F. Trust and tool-surface model

Do not add a Python-specific MCP tool.

If Python is eventually installed, it is only another workspace.exec executable.

Do not change:

~~~text
workspace.exec safety
structured edit preference
source bounds
filesystem policy
network/egress policy
command timeout/output bounds
~~~

#### G. Evidence required for a yes

A recommendation to add Python must include:

~~~text
- at least two recurring high-value workflows where structured VibeEasy operations/Node are materially worse;
- measured image-size delta;
- measured cold-start/ensure impact;
- exact proposed package set and version source;
- clear decision on python vs python3 command;
- clear decision on pip availability;
- native/runtime test impact;
- no weakening of structured-edit guidance.
~~~

Convenience alone is insufficient.

---

### Prohibited shortcuts

Do not:

~~~text
edit apps/platform/Dockerfile in this investigation
install Python in deployed development
add pip by default
add Python-specific MCP tools
justify Python solely because one LLM tried it once
claim zero startup impact without measurement
bundle unrelated Unix/dev tools into the proposal
~~~

---

### Research questions

Before recommending implementation, answer:

~~~text
1. Exact current Bookworm package dependency/size data for python3-minimal/python3/python-is-python3?
2. Is Python currently present indirectly in any published Sandbox/build image?
3. What measured size/startup delta results from each candidate?
4. Does Cloudflare Sandbox/container image publication impose a relevant size/startup constraint?
5. Which real agent workflows gain material capability?
6. Is pip required for those workflows, or would stdlib-only Python be sufficient?
7. Would Python create dev/build parity problems?
~~~

## Behavior and acceptance

- [ ] AC1: current Python availability and existing runtime/tool alternatives are verified and documented; official Debian/provider facts are recorded;
- [ ] AC2: candidate package/image designs are compared; image-size and startup effects are measured, not guessed;
- [ ] AC3: real agent workflows are distinguished from one-off convenience; pip/python command expectations are explicitly decided;
- [ ] AC4: dev/build parity is considered; final recommendation is yes/no with a narrow follow-up only if justified;
- [ ] AC5: no runtime/image change is made in this task.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

## Implementation plan

### Milestone 1 — package/runtime research

Inspect official package/provider data and current images; document candidate package sets.

### Milestone 2 — local image measurements

Build temporary experimental images outside the production Dockerfile history and measure image-size/build/startup differences using the existing native Sandbox/runtime methodology.

Do not publish them as canonical VibeEasy images.

### Milestone 3 — recommendation

Produce one decision:

~~~text
NO
→ keep current image; structured tools/Node are sufficient

YES — development only
→ create one narrow implementation task with exact package set/evidence

YES — development + build
→ split into separate tasks unless one measured invariant makes them inseparable
~~~

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Investigation-only evidence retains its existing gate below: reproducible measurements and link/format checks. If committed executable tooling is needed, its focused checks and the fresh root `corepack pnpm check` apply; no production image or deployment change is admitted.

### Verification

The investigation report must include reproducible commands and measured values.

No normal full repository gate is required unless investigation tooling changes committed code. If a helper is committed, run its owning focused checks plus git diff --check.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`260-python-development-sandbox-investigation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Append:

~~~text
Current image:
Official package research:
Measured candidates:
Agent workflow evidence:
Security/maintenance implications:
Dev/build parity:
Decision:
Follow-up task / none:
~~~
