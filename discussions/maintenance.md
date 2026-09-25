Yes. I’d make this a **resource reconciler / janitor**, not just a periodic cleanup script.

VibeEasy will create resources across multiple providers:

```text
GitHub repos
Cloudflare Sandbox IDs / containers
Browser Run sessions
Workers for Platforms user Workers
Cloudflare Workflows
D1 databases
R2/KV resources
preview sessions
possibly temporary build Sandboxes
```

If creation succeeds at the provider but VibeEasy crashes before recording the result, or deletion partially fails, you will eventually accumulate garbage.

The right model is:

```text
             PostgreSQL
         desired platform state
                  │
                  ▼
        Maintenance Workflow
          scheduled periodically
                  │
       ┌──────────┼──────────┐
       ▼          ▼          ▼
     GitHub   Cloudflare   Browser
       │          │          │
       └──────────┼──────────┘
                  ▼
          reconcile / clean
```

Cloudflare now supports scheduled Workflows directly, and Workflows are durable/retryable, which fits this very well. A regular Cron Trigger could also start the job, but I’d prefer a scheduled Workflow because provider cleanup is exactly the kind of multi-step process where retries and persisted progress are useful. ([Cloudflare Docs][1])

## The important part: don't blindly scan and delete

PostgreSQL should know about **every provider resource VibeEasy intentionally owns**.

I'd introduce something close to:

```text
provider_resources

id
app_id nullable
workspace_id nullable

provider
  github
  cloudflare

kind
  github_repository
  sandbox
  browser_session
  production_worker
  build_sandbox
  d1_database
  r2_bucket
  kv_namespace

provider_resource_id
provider_resource_name

lifecycle
  persistent
  ephemeral

state
  provisioning
  ready
  deleting
  deleted
  error

created_at
last_used_at
delete_after
```

Not necessarily exactly that schema, but that idea.

Then VibeEasy has a central answer to:

> What infrastructure do we believe exists?

And the provider has the other answer:

> What infrastructure actually exists?

The reconciler compares them.

```text
DATABASE                    PROVIDER

app A repo         ←→       repo exists
sandbox A          ←→       sandbox exists
prod worker A      ←→       worker exists

app B deleted      ←→       worker still exists
                            ↑
                         orphan
```

That second case gets cleaned up.

### Two different jobs

I would actually separate **cleanup** from **reconciliation**.

**Cleanup** handles resources VibeEasy already knows should disappear:

```text
browser session expired
→ close it

build Sandbox finished
→ destroy it

app deleted 7 days ago
→ delete production Worker
→ delete D1
→ delete GitHub repo
```

**Reconciliation** detects discrepancies:

```text
DB says resource exists
provider says missing
→ mark/recover

DB says resource deleted
provider still has it
→ cleanup

provider has VibeEasy-owned resource
DB has no record
→ orphan candidate
```

The last case is particularly important for crashes during provisioning.

---

## Ownership markers are critical

Never delete a resource merely because its name *looks vaguely familiar*.

Every resource VibeEasy creates should be identifiable as VibeEasy-owned.

You already have a good model with repositories:

```text
vibeeasy/project-<full UUID>
```

Production Workers similarly:

```text
project-<canonical app id>
```

For providers that support tags/metadata, add something equivalent to:

```text
managed_by = vibeeasy
environment = production
app_id = <internal id>
```

If tagging isn't supported, deterministic names plus durable provider IDs stored in PostgreSQL are the fallback.

Then the janitor's rule is:

> **Never delete a resource unless ownership is proven.**

That should be an AGENTS.md-level safety invariant.

## Sandboxes need slightly different treatment

Cloudflare Sandbox containers already sleep automatically after inactivity, but Cloudflare explicitly notes that sleeping containers can still count toward account limits; `destroy()` actually frees the resources. ([Cloudflare Docs][2])

So I'd have something like:

```text
active editing
→ container alive

short inactivity
→ sleep naturally

long inactivity
→ destroy physical container

next user request
→ same logical app
→ new container
→ hydrate from GitHub
```

Which matches the architecture we've already chosen:

```text
logical Sandbox
≠
physical container
```

The janitor can therefore safely destroy old **physical compute** without deleting the project.

But I would not do this after 10 minutes. Something more user-friendly like:

```text
30-60 min inactivity
→ allow sleep

6-24h inactivity
→ destroy physical container
```

can be tuned later based on cost and user behavior.

And if the workspace has known uncheckpointed changes, I'd be more conservative. Ideally the platform tracks something like:

```text
workspace_dirty = true
last_mutation_at
```

so cleanup policy can distinguish:

```text
clean + idle
→ aggressive cleanup

dirty + idle
→ longer grace period / warning / optional auto-checkpoint policy
```

I would **not auto-checkpoint silently** initially because checkpointing changes durable source semantics.

## Ephemeral resources should be aggressively cleaned

Build Sandboxes are different.

Production build flow:

```text
create BUILD Sandbox
→ clone exact SHA
→ install
→ build
→ upload
→ verify
→ destroy
```

The Workflow should have cleanup in its normal path, but the janitor is the backup for:

```text
Workflow crashed
provider timeout
Worker deployment error
bug in cleanup
```

So:

```text
build sandbox older than 2h
AND no active deployment references it
→ destroy
```

Same idea for Browser Run sessions.

A persistent browser is useful during active development, but an abandoned session should expire quickly:

```text
browser session inactive 30m–2h
→ close
```

No reason to leave browser compute hanging around overnight.

## Persistent resources need tombstones and grace periods

Repos, D1 databases, R2 buckets and production Workers should be treated very differently.

Don't do:

```text
user clicks Delete App
→ immediately DELETE everything everywhere
```

I'd do:

```text
app state = deleting
deleted_at = now
purge_after = now + grace period
```

Then:

```text
user deletion
      ↓
logical app unavailable
      ↓
7-day tombstone
      ↓
Maintenance Workflow
      ↓
delete external resources
      ↓
verify gone
      ↓
mark purged
```

Especially GitHub repositories.

Deleting a GitHub repository requires elevated GitHub App administration permission, so I would not grant that capability casually or let a generic application request path use it. ([GitHub Docs][3])

It belongs exclusively to a tightly scoped cleanup capability.

You could even postpone automatic repository deletion initially and do:

```text
soft-delete app
production disabled
Sandbox destroyed
repo retained 30 days
```

Repositories are cheap compared with accidentally deleting user source.

## I would put the janitor inside `apps/platform`

No new microservice.

Something like:

```text
apps/platform/
  src/
    maintenance/
      workflow.ts
      reconcile.ts
      policies.ts
      github.ts
      cloudflare.ts
```

Then perhaps:

```text
export class MaintenanceWorkflow extends WorkflowEntrypoint
```

scheduled hourly.

The scheduled job should not process the entire universe in one giant invocation.

Instead:

```text
find 100 cleanup candidates
→ process each idempotently
→ persist results
→ next run continues
```

Provider operations should be individually retryable steps because Cloudflare Workflows can persist successful steps and retry failed ones. ([Cloudflare Docs][4])

Something conceptually like:

```text
hourly
  ↓
find expired ephemeral resources
  ↓
destroy safely
  ↓
find tombstoned apps ready for purge
  ↓
delete provider resources
  ↓
verify results
  ↓
record cleanup
```

And perhaps once daily:

```text
provider inventory audit
→ detect unknown/orphan resources
```

because full provider enumeration is more expensive and doesn't need to happen every hour.

## There should also be a resource lifecycle policy table

I'd encode the policy in one place rather than sprinkling durations around the code:

| Resource              | Normal lifetime         | Cleanup                                 |
| --------------------- | ----------------------- | --------------------------------------- |
| Dev Sandbox container | active session          | destroy after long idle                 |
| Build Sandbox         | one deployment          | immediately; janitor fallback after ~2h |
| Browser session       | active editing          | close after short idle                  |
| Preview session/token | hours                   | expire automatically                    |
| GitHub repo           | app lifetime            | tombstone + long grace                  |
| Production Worker     | app/deployment lifetime | delete when app purged                  |
| D1/R2/KV              | app lifetime            | delete on purge, carefully              |
| Workflow instance     | operation lifetime      | let Workflow lifecycle manage           |

The exact TTLs can be tuned later. The **classification** is the important architectural part.

And I would expose internal observability like:

```text
maintenance.last_run
maintenance.resources_scanned
maintenance.resources_deleted
maintenance.resources_failed
maintenance.orphans_detected
maintenance.orphans_quarantined
```

The word **quarantined** matters.

If the reconciler discovers:

```text
production Worker exists
DB has never heard of it
```

don't immediately delete it.

Mark:

```text
orphan_candidate
first_seen_at
```

Then only delete if it remains unexplained after a grace period and ownership is proven.

That protects you from bugs in your own database/reconciliation code.

So yes—this is absolutely infrastructure VibeEasy will need, and I think the correct concept is:

> **Desired-state reconciliation with conservative garbage collection.**

Not Kubernetes-scale machinery, just a small PostgreSQL-backed maintenance subsystem with a scheduled Cloudflare Workflow.

It also fits the architecture nicely because PostgreSQL remains the durable VibeEasy control-plane truth, while the janitor continually makes external provider state converge toward that truth.

[1]: https://developers.cloudflare.com/workers/configuration/cron-triggers/?utm_source=chatgpt.com "Cron Triggers · Cloudflare Workers docs"
[2]: https://developers.cloudflare.com/sandbox/api/lifecycle/?utm_source=chatgpt.com "Lifecycle · Cloudflare Sandbox SDK docs"
[3]: https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps?utm_source=chatgpt.com "Permissions required for GitHub Apps - GitHub Docs"
[4]: https://developers.cloudflare.com/workflows/get-started/guide/?utm_source=chatgpt.com "Build your first Workflow · Cloudflare Workflows docs"
