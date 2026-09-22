# Task 24 — Closed-Beta Access and Personal Workspace Bootstrap

**Priority: P0 — first closed-beta product task**

## Goal

Make a newly admitted beta user immediately usable by VibeEasy without exposing workspace administration as a prerequisite.

The first authenticated experience must establish exactly one personal workspace membership for the user and make closed-beta admission explicit. After this task, normal app creation/discovery can treat workspace identity as an internal authorization boundary rather than something the user or agent has to discover manually.

## Product contract

For the beta:

```text
sign up / sign in
→ admission check
→ ensure personal workspace exists
→ user can immediately list/create projects
```

A user must not need to:

```text
create a workspace manually
know a workspace ID
select an organization
understand membership tables
```

Do not remove workspace entities from the architecture. They remain the durable ownership/authorization boundary and preserve the future team/org path.

## 1. Closed-beta admission

Add one deliberately small admission mechanism.

Preferred beta shape:

- sign-in remains available to existing users;
- creation of a new account is allowed only for an admitted email/user;
- admission data is durable and reviewable;
- no public self-service signup bypass exists;
- denial is a normal expected error/user-facing state, not an internal exception.

Implement the smallest durable model that fits Better Auth cleanly. A small PostgreSQL table such as `beta_invites` / `beta_access` is acceptable. Do not build a general invitations/team system.

Suggested durable information:

```text
email (canonicalized)
status: invited | claimed | revoked
created_at
claimed_at nullable
```

If Better Auth hooks provide a simpler safe insertion point, use them; do not fork or replace Better Auth.

### Security

- canonicalize email consistently before admission lookup;
- never authorize a user merely because the client claims an email;
- admission check belongs in the trusted auth/account-creation path;
- revoking beta access must not silently delete user projects/source;
- existing authenticated accounts remain usable unless explicitly revoked by the beta policy.

Add canonical expected errors/pages for `beta.access_required` or equivalent only if a public machine-readable failure is actually needed. Do not overload `auth.required` for an authenticated-but-not-admitted user.

## 2. Personal workspace bootstrap

Ensure every admitted user has one default personal workspace.

The operation must be idempotent under:

```text
repeated sign-in
concurrent first requests
retry after DB timeout
account already partly bootstrapped
```

Use PostgreSQL constraints to make duplicate personal workspaces/memberships impossible rather than relying on a request-local check.

Choose a durable representation that preserves future multi-workspace support. Options include an explicit workspace kind/owner marker or a deterministic one-to-one personal-workspace record. Do not infer personal ownership from a mutable name such as `Personal`.

The bootstrap must create:

```text
workspace
workspace_members(role = owner)
```

atomically inside PostgreSQL.

Do not contact GitHub or Cloudflare during personal workspace creation.

## 3. Resolve the normal actor workspace internally

Add one authoritative application-level helper/service operation for resolving the actor's personal/default workspace.

Do not duplicate queries in:

```text
REST
MCP
control panel
AppsService
```

The next task will use this operation so `apps.list` and `apps.create` can work naturally without a required `workspace_id` in the personal beta path.

If an impossible invariant occurs (for example two personal workspaces exist despite the constraint), treat it as reportable platform corruption rather than arbitrarily choosing one.

## 4. Human beta administration

Do not build a full admin UI.

Provide a documented, auditable way for the maintainer to admit/revoke users before launch, for example:

```text
small protected script/command
or
manually documented PostgreSQL operation through the approved admin path
```

Prefer a small repository script using the existing DB tooling if it materially reduces mistakes.

Never require editing source and redeploying merely to invite one beta tester.

## 5. Tests

Use PostgreSQL 18 Testcontainers for all durable behavior.

Prove at least:

- admitted new user can complete account bootstrap;
- non-admitted new user cannot create an account/use beta;
- existing admitted user can sign in repeatedly;
- personal workspace creation is idempotent;
- concurrent bootstrap attempts still produce one workspace and one owner membership;
- membership/ownership constraints are enforced by PostgreSQL;
- bootstrap recovery works if workspace exists but the request is retried;
- revoked/invalid admission does not leak project/source information;
- no GitHub/Sandbox call is involved in workspace bootstrap.

Use the real Better Auth integration where practical; if one narrow auth-provider boundary must be isolated for a focused test, retain an integration test proving the actual signup/bootstrap hook path.

## 6. Documentation impact

Update:

- `docs/architecture.md` for the closed-beta admission boundary and personal workspace invariant;
- `docs/local-development.md` with the local/test admission workflow;
- `AGENTS.md` only if a durable new invariant must be locked in beyond the task.

Do not document beta invite lists or actual user emails.

## Verification

Run focused auth/bootstrap tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

## Acceptance criteria

- public beta registration is closed;
- admitted users can authenticate using the existing Better Auth system;
- every admitted user converges to exactly one personal workspace + owner membership;
- bootstrap is safe under concurrency/retry;
- the personal workspace can be resolved without user-visible workspace navigation;
- no new auth system or organization product is introduced;
- tests use real PostgreSQL for the durable invariants;
- active docs describe the new beta/auth ownership contract.

## Non-goals

- No team invitations.
- No organizations product.
- No workspace switcher.
- No roles beyond the existing workspace model.
- No billing/plan enforcement.
- No public waitlist product.
- No admin dashboard.
