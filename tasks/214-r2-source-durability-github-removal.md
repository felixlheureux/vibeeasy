# Task 214 — R2-Native Project Source Durability and GitHub Backend Removal

**Type:** Parent Plan / Blocking Persistence Migration — execute children, not this file.
**Priority:** P0 — mandatory after the in-flight native recovery closure work and before Task 193 final acceptance.
**Working branch:** \`migrate-sandbox-1\`.
**Predecessor:** Task 211/212/213 remain the current process-lifecycle workstream. Do not resize or reopen those tasks.

## Goal

Make VibeEasy Projects fully creatable, checkpointable, recoverable and editable with GitHub completely unavailable by moving durable Project source to immutable Git bundle artifacts in R2, keeping Git only inside the Sandbox for agent/developer ergonomics, and removing all GitHub backend/config/schema dependencies.

## Final architecture — locked

~~~text
PostgreSQL
└── Project
    └── current development checkpoint
        ├── source_artifact_id ─────────────┐
        └── db_snapshot_id ─────────────┐   │
                                        │   │
R2                                      │   │
├── source/v1/<sha256>.bundle ◀─────────┘   │
└── development-db/v1/.../*.sql ◀───────────┘

Sandbox
└── /workspace/project
    └── local .git repository
        ├── status/diff/log/blame/restore for agents
        └── NO required remote

GitHub
└── no Platform runtime dependency, no checkpoint dependency, no Project bootstrap dependency
~~~

Authoritative responsibilities:

~~~text
PostgreSQL
→ mutable Project/checkpoint metadata and current pointer

R2
→ immutable source and DB artifacts

local Git in Sandbox
→ working-tree/history tool and bundle producer/consumer

GitHub
→ absent from backend for now
~~~

A successful \`workspace.checkpoint\` must not perform a GitHub API call, fetch or push.

A cold \`workspace.ensure\` must not require GitHub.

A new Project must not provision a GitHub repository.

## Why this architecture

Current checkpointing waits on GitHub smart HTTP to publish and re-fetch an exact branch SHA before PostgreSQL finalization. GitHub is therefore on the source-durability and cold-recovery critical path.

VibeEasy already has the correct R2 pattern for development DB snapshots:

~~~text
immutable key
+ SHA-256
+ size/format metadata
+ conditional PUT
+ HEAD reconciliation
+ PostgreSQL ready/current state
~~~

Source must use the same persistence philosophy.

Current official guarantees checked at authoring:

- Git \`git bundle\` is the standard offline transfer/backup format for refs and Git objects, can create self-contained full backups, can be cloned/fetched without a Git server, and has \`git bundle verify\`.
- R2 read-after-write, metadata, delete and listing operations are strongly globally consistent.
- R2 Workers API supports conditional PUT and caller-supplied SHA-256 integrity checks.

Official references:

~~~text
https://git-scm.com/docs/git-bundle
https://git-scm.com/docs/bundle-format
https://developers.cloudflare.com/r2/reference/consistency/
https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
~~~

Recheck current docs and pinned Git/Cloudflare runtime before implementation.

## Source artifact v1 — locked decisions

Use **self-contained full Git bundles** for v1.

Do not implement incremental/prerequisite bundle chains yet.

Reason:

~~~text
one checkpoint
→ one independently restorable source artifact
→ no prerequisite chain
→ simple corruption/recovery semantics
~~~

Incremental bundles/bundle-URI are a future storage optimization only after measured artifact size justifies the complexity.

Source artifact identities are distinct:

~~~text
checkpoint UUID
→ product durability identity

source artifact SHA-256
→ object integrity/content identity

Git commit SHA
→ local source-history identity
~~~

Do not use Git commit SHA as the sole checkpoint identity because DB-only changes can produce a new checkpoint with the same source commit.

## Starter template — locked decision

GitHub is not the template source.

The active Project template is VibeEasy-owned, immutable versioned source committed with the platform.

For a Project with **no ready checkpoint**:

~~~text
selected immutable template version
→ materialize exact template source into staging
→ initialize local Git branch vibeeasy/dev
→ deterministic initial commit
→ verify clean worktree
→ atomic promote to /workspace/project
~~~

The platform must retain the source for every template version referenced by retained Projects.

Do not silently rebuild an old Project from the newest starter files.

No R2/S3 operator credential is required to publish the starter merely to create a Project.

## Migration safety

Development currently has retained Test1 and a live native runtime.

Existing Projects may still depend on a GitHub repository until migrated.

The migration is therefore staged:

1. add internal source artifact capability;
2. switch checkpoint durability to R2;
3. add R2/template restore;
4. stop creating GitHub repositories for new Projects;
5. migrate each retained legacy development Project to a verified internal source checkpoint;
6. prove cold recovery with GitHub unavailable;
7. remove all GitHub runtime/config/schema/dependency code.

Temporary legacy hydration is allowed only as an explicit migration seam for retained pre-migration Projects.

It must be removed by the final child task.

No permanent dual source-of-truth model.

## Execution plan

1. [215 — Immutable R2 source artifact persistence](215-r2-source-artifact-persistence.md)
2. [216 — Local Git bundle capture and restore runtime](216-local-git-bundle-runtime.md)
3. [217 — R2-native source + D1 checkpoint protocol](217-r2-native-checkpoint-protocol.md)
4. [218 — GitHub-free template bootstrap and Project creation](218-github-free-project-bootstrap.md)
5. [219 — Internal source hydration and legacy Project migration seam](219-r2-source-hydration-migration.md)
6. [220 — Development R2-only source cutover and cloud proof](220-development-r2-source-cutover.md)
7. [221 — Remove GitHub backend/config/schema/dependencies](221-remove-github-backend.md)
8. Close this parent, then resume Task 193 final acceptance against the architecture that will actually remain.

Required queue:

~~~text
current 211/212/213 work
→ 215 → 216 → 217 → 218 → 219 → 220 → 221
→ close 214
→ Task 193 final recovery acceptance
→ 208 → 209 → 210 → close 207 → 187
~~~

## Final-state invariants

At parent close:

- [ ] Project creation performs no GitHub provider call.
- [ ] Platform runtime has no GitHub App secret/IDs/organization config.
- [ ] No Project source durability operation uses GitHub.
- [ ] No cold workspace hydration uses GitHub.
- [ ] Local workspace remains a real Git repository for agents.
- [ ] Local Git has no required remote.
- [ ] Source checkpoint is a verified immutable full bundle in R2.
- [ ] D1 snapshot remains a verified immutable R2 artifact.
- [ ] PostgreSQL current checkpoint is the only mutable durable pointer pairing those artifacts.
- [ ] Existing retained development Projects are migrated before legacy fallback removal.
- [ ] GitHub provider code, Octokit dependencies, repository DB model and GitHub cloud-test fixtures/config are removed.
- [ ] Full repository config scans reject reintroduction of removed GitHub runtime coordinates where appropriate.
- [ ] Task 193 final three-cycle recovery proves R2 source + R2 D1 recovery, not GitHub branch recovery.

## Explicit non-goals

Do not build:

~~~text
a Git smart-HTTP server
git-upload-pack / git-receive-pack hosting
R2-backed mutable Git refs
incremental bundle chains
GitHub import/export/sync
customer BYO Git provider
production deployment source changes beyond what is required to remove current development GitHub coupling
~~~

GitHub integration can return later as a separate interoperability/export feature with no checkpoint authority.
