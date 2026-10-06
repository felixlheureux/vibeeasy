# Task 278 — App Authentication Recipe and Optional Activation

**Status:** Deferred post-beta — do not execute unless explicitly promoted by human direction.

**Priority:** P1 post-beta

**Parent:** [272 — App Starter Foundation Plan](272-app-starter-foundation-plan.md)

**Depends on:** completed Task 277 App v1 catalog promotion plus a fresh security/runtime research pass.

## Task-size gate — research + executable design gate required before implementation

This file records the intended application-authentication direction but is intentionally not part of the beta critical path.

Before implementation, re-run the task-size gate. If complete authentication lifecycle + recipe distribution + secret ownership + Working/Live acceptance is too large for one focused task, split it before coding.

Do not use this task as permission to add partial auth plumbing to App v1.

---

# Goal

Provide a maintained, production-grade way to activate application end-user authentication in an App Project without conflating it with VibeEasy platform/dashboard/MCP authentication.

Better Auth is the preferred candidate unless fresh research shows another established library is materially better for the current App runtime.

## Locked identity boundary

Keep three identities separate:

~~~text
VibeEasy human / Project owner
VibeEasy agent / MCP authorization
application end user
~~~

Application users must never automatically inherit VibeEasy platform authorization.

Generated applications must never receive VibeEasy session cookies, OAuth access tokens, MCP credentials, control-plane Better Auth secrets, or platform authorization state.

## Intended capability

Long-term user request:

~~~text
"add login/accounts"

agent applies maintained App auth recipe
→ exact supported dependency/version
→ application-owned Better Auth configuration
→ D1/Drizzle auth tables + migration
→ server auth endpoint
→ React auth client/session integration
→ login/signup/logout
→ protected route/server helper
→ owned-record authorization example
→ two-user isolation tests
~~~

Do not build VibeEasy's own password/session cryptography.

## Why deferred

Shipping auth correctly requires product/runtime decisions beyond package installation:

~~~text
per-Project application auth secret provisioning
Working vs Live secret/environment isolation
D1 auth schema and migration ownership
session cookie scope/security
preview/Live origin behavior
signup policy
email verification
password reset
email capability dependency
development checkpoint sensitivity
production user-data durability
recipe conflict/application semantics
~~~

App v1 must not ship half of this.

## Required future research

Before implementation, re-check current official sources and exact versions for:

~~~text
Better Auth Hono/Workers integration
Better Auth D1/Drizzle support
Cloudflare compatibility flags/runtime requirements
cookie/security guidance
secret provisioning mechanism
password reset/email requirements
migration generation flow
~~~

Start with:

- https://www.better-auth.com/docs/integrations/hono
- https://www.better-auth.com/docs/adapters/drizzle
- https://www.better-auth.com/docs/installation
- https://developers.cloudflare.com/workers/

Follow docs/external-dependency-research.md.

## Recipe ownership

Do not create permanent starter-auth, starter-no-auth, starter-auth-email forks.

Preferred product model:

~~~text
App starter
+
versioned maintained Accounts recipe
~~~

The exact recipe-distribution mechanism must be researched against current shadcn registry capabilities and VibeEasy exact-edit/source ownership semantics.

A recipe is more than UI source. It must own:

~~~text
dependencies
source files
routes
migrations
configuration
secret/capability prerequisites
tests
version compatibility
conflict behavior
~~~

Applying the recipe twice must not duplicate routes, migrations, dependencies or resources.

Applying to customized source must stop on conflicts rather than overwrite user code.

## Activation UX

Do not add a generic runtime feature-toggle framework.

"Enable authentication" should mean a deliberate source/capability transformation, not a boolean checked throughout application code.

The dashboard may eventually expose a product-level capability action, but that requires its own product architecture and is not implied by this task.

## State / retry / unknown outcome

Before implementation define:

~~~text
how application auth secret identity is owned durably
what is created in Working vs Live
how migration application is fenced
what happens if secret/provider creation succeeds and response is lost
how recipe application detects already-applied state
how customized-source conflicts stop safely
~~~

Do not use blind retries for provider/secret mutations.

Do not rely on source comments or prompt discipline as the only idempotency mechanism.

## Security proof obligations

When implemented, require at least:

~~~text
two distinct application users
user A cannot read/write user B owned record
unauthenticated protected API denied
session cookie secure/HttpOnly/SameSite behavior validated
Working and Live secrets/data correctly separated
no platform credential reaches generated app
password/session values excluded from telemetry/errors
auth database state survives intended release/recovery behavior
~~~

If password recovery is not fully implemented with a real email path, do not ship a decorative Forgot password link.

## Application data / checkpoint implications

Authentication data in development D1 is customer-sensitive data.

Before enabling auth, explicitly review:

~~~text
checkpoint snapshot contents
who can access restored Working data
cross-Project isolation
test fixture cleanup
logs/errors
Working → Live non-copy rule
~~~

Development auth users must not be silently imported into production.

## Non-goals

~~~text
No beta blocker
No custom password/session cryptography
No reuse of VibeEasy login
No OAuth provider zoo by default
No billing/teams/orgs
No fake forgot-password flow
No generic feature flag engine
No multiple auth starter forks
No automatic development-data import to Live
~~~

## Stop condition

When this task is eventually promoted, stop at one production-grade Accounts capability with complete security/lifecycle proof.

Split email recovery, social login, organizations, roles, and other independently meaningful features into later tasks.

# Completion report

When eventually implemented, append the full tasks/TEMPLATE.md engineering report including:

~~~text
Auth library/version:
Current official research:
Secret ownership:
Working/Live isolation:
D1 schema/migrations:
Cookie/session model:
Recipe install/idempotency/conflict model:
Two-user authorization proof:
Development checkpoint review:
Production data behavior:
Recovery capabilities actually supported:
Tests:
Cloud proof:
Deviations:
Follow-ups:
~~~
