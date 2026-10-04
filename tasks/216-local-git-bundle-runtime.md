# Task 216 — Local Git Bundle Capture and Restore Runtime

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [215](215-r2-source-artifact-persistence.md)

## Task-size gate — must pass before implementation

One runtime outcome:

~~~text
the Sandbox runtime can produce a bounded self-contained Git bundle
for the exact local checkpoint commit
and can reconstruct a clean local Git worktree from a verified bundle
without any Git remote
~~~

Do not add R2, PostgreSQL checkpoint orchestration, Project creation or GitHub cleanup here.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read:

~~~text
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/native-io.ts
apps/platform/src/sandbox/native-files.ts
apps/platform/src/sandbox/processes.ts
apps/platform/tests/runtime/native/**
~~~

Current GitManager mixes:

~~~text
local Git working-tree operations
+
GitHub clone/fetch/push transport
~~~

This task extracts/reuses the local Git behavior needed for bundle capture/restore without changing application checkpoint ownership.

## B. Known-good patterns

Reuse:

~~~text
reserved staging directory + validation + atomic promote from hydrateWorkspace
bounded native command execution
readArtifact/writeArtifact streamed transfer
unknown-outcome semantics from Tasks 196/199
PROJECT_DIR canonical root
ProjectCoordinator caller owns mutation serialization
~~~

Do not create a generic filesystem or Git transport framework.

## C. State/race/retry model

Capture:

~~~text
local worktree is serialized by existing Project lease
→ git add/commit
→ resolve exact commit
→ create bundle containing that commit/history
→ verify bundle locally
→ stream exact immutable artifact to caller
~~~

Restore:

~~~text
caller supplies already integrity-verified bundle bytes + expected commit
→ stage bundle outside PROJECT_DIR
→ git bundle verify
→ clone/initialize into reserved staging directory
→ checkout exact expected commit on local vibeeasy/dev branch
→ verify clean worktree + root + HEAD
→ atomic promote only when target is absent
~~~

Unknown command/file transfer outcome never authorizes deleting an existing Project worktree.

## D. Trust boundary

Bundle content is untrusted customer source data when restored.

Validate with Git itself and explicit expected commit.

Never execute hooks from the bundle.

Use safe Git configuration so restore/bootstrap cannot invoke remote helpers, credential helpers or hooks.

Do not trust bundle refs to choose filesystem paths or runtime commands.

## E. External guarantees

Recheck official Git documentation for:

~~~text
git bundle create
git bundle verify
self-contained full bundle prerequisites
git clone/fetch from bundle
branch/ref behavior
safe checkout of an exact commit
~~~

Inspect the Git version baked into the current Sandbox image and record it.

## F. Configuration ownership

Bundle staging paths and format filenames are local runtime constants.

Bundle/source size cap comes from the canonical source-artifact quota established in Task 215.

Git command timeouts remain existing runtime config unless a measured bundle-specific operation requires an explicit existing owner.

No new environment variables.

## G. Applicable repository rules

~~~text
workspace runtime boundary
→ WorkspaceRuntime + Sandbox adapter

path confinement
→ PROJECT_DIR + reserved staging paths

unknown command outcomes
→ existing completion requirement; no exit-zero unknown accepted
~~~

No public schema changes.

---

## Goal

Provide bounded local Git bundle capture and bundle-based cold reconstruction primitives inside the Sandbox runtime, with no remote Git dependency.

## Why now / dependency

Task 215 stores bundle bytes but does not know how to produce or materialize Git repositories.

Task 217 will call these runtime capabilities during checkpoint/restore.

## Current implementation / starting map

Current hydrateWorkspace clones from http://github.com/... and verifies origin branch/HEAD. Current prepareLocalCheckpoint already creates a local commit correctly.

Preserve useful local Git behavior; remove remote assumptions only from the new bundle path in this task.

## Locked decisions / invariants

~~~text
- local workspace remains a normal Git repository
- local branch name remains vibeeasy/dev unless current code proves another canonical owner
- no required origin remote after bundle restore
- source bundle is self-contained for the expected checkpoint commit
- bundle is verified before leaving capture and before restore promotion
- restore checks exact expected Git commit SHA
- restore never overwrites an existing workspace
- interrupted staging path is the only disposable restore path
- hooks/remote helpers are not trusted
- no R2/GitHub provider calls in runtime
~~~

## Implementation decisions still open

~~~text
- whether to retain GitManager name for local-only operations or split a narrow local source helper
- exact bundle staging file path
- exact git bundle ref specification that guarantees self-contained history
- whether clone-from-bundle or init+fetch is simpler while preserving exact branch/HEAD checks
~~~

## Scope

### Expected to change

~~~text
apps/platform/src/sandbox/git.ts or a narrow adjacent local-git module
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/ide/runtime.ts
focused unit/native tests
~~~

### May change

~~~text
apps/platform/src/sandbox/native-io.ts only if an existing artifact transfer capability needs a typed narrow addition
docs/code-architecture.md
docs/testing.md
~~~

### Do not change

~~~text
R2 store/service
checkpoint ledger/schema
ProjectsService
template schema/bootstrap
GitHub client/config
cloud tests
~~~

---

# Engineering proof obligations

Prove:

~~~text
capture happy path
→ dirty source commits, exact HEAD known, self-contained bundle created and verified

capture unchanged path
→ existing HEAD bundles correctly without synthetic extra commit

capture bounds
→ oversize bundle fails while producing/streaming; no unbounded Worker memory collection

restore happy path
→ clean local repo at exact expected commit/branch with no required remote

restore corruption
→ invalid/truncated bundle fails before promotion

restore wrong commit
→ bundle not containing expected commit fails

existing workspace
→ never overwritten

interrupted prior staging
→ only owned staging path may be removed/recreated

unknown native command/file outcome
→ fail closed; no promote/delete of actual PROJECT_DIR
~~~

---

# Implementation playbook

## Milestone 1 — local checkpoint bundle capture

Refactor/reuse current local commit preparation.

Add a runtime operation returning a source artifact descriptor/stream through a narrow internal type, conceptually:

~~~text
gitCommitSha
sizeBytes
sha256
stream/owned staged artifact
cleanup
~~~

Do not force the complete bundle into Worker memory.

Create the bundle under an owned internal artifact/staging path.

Verify with git bundle verify before exposing it.

### Validate

Focused local/native tests with dirty, clean and nontrivial history.

## Milestone 2 — bundle reconstruction

Add restore primitive accepting staged verified bundle + expected commit.

Use an owned temporary checkout directory.

Verify:

~~~text
Git worktree true
root exact
HEAD exact
branch exact
status clean
no required remote
~~~

Promote atomically only after all checks.

### Validate

Native round trip:

~~~text
create local history
capture bundle
destroy/remove only owned test checkout
restore bundle
read exact source
git log/status/diff work
~~~

## Milestone 3 — interruption/confinement proof

Inject:

~~~text
bundle truncation
wrong expected SHA
command unknown
staging exists
target exists
stream interruption
~~~

Prove only staging artifacts are cleaned.

---

# Cross-cutting implementation rules

~~~text
- runtime owns Git/files/process mechanism, not R2/DB durability semantics
- no network Git command in the new bundle path
- no shell-concatenated customer paths/refs
- no hooks/credential helpers
- no unbounded bundle buffering
~~~

# Failure / recovery cases

~~~text
git add/commit unknown
bundle create nonzero/unknown
bundle verify failure
artifact stream interrupted
restore stage partially written
clone/fetch from bundle fails
expected commit absent
promotion response unknown
~~~

Each failure leaves actual Project source untouched unless the operation had already safely created a new workspace in an empty target and can prove completion.

# Tests

Run focused unit/native tests, then:

~~~bash
corepack pnpm test:native
corepack pnpm check
~~~

The native test must use the real Sandbox image Git executable.

# Documentation impact

Document local Git as workspace tooling and bundle format as internal source transport. Do not claim R2 checkpoint integration until Task 217.

# Acceptance criteria

- [ ] dirty and clean worktrees produce verified self-contained bundles;
- [ ] bundle capture is bounded/streamed;
- [ ] restore produces exact clean Git worktree at expected commit;
- [ ] restored repo needs no Git remote;
- [ ] corrupt/wrong bundle never promotes;
- [ ] existing PROJECT_DIR is never overwritten;
- [ ] interruption cleans only owned staging;
- [ ] real native round-trip passes;
- [ ] no new provider dependency introduced;
- [ ] full deterministic check passes.

# Stop condition

Stop when local bundle capture/restore is proven. Do not wire it into checkpoint or hydration.

# Non-goals

~~~text
no R2 calls
no checkpoint DB changes
no starter bootstrap
no GitHub removal
no incremental bundles
~~~

# Completion report

Report exactly the template completion fields, including exact Git version and official Git bundle docs checked.
