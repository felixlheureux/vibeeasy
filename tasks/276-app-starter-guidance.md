# Task 276 — App Starter README and Lightweight Agent Guidance

**Status:** Queued — execute after Task 275.

**Priority:** P0

**Parent:** [272 — App Starter Foundation Plan](272-app-starter-foundation-plan.md)

**Depends on:** Tasks 273–275 complete so documentation describes actual working App source.

**Successor:** [277 — App Template Catalog Promotion and Real Project Acceptance](277-app-template-catalog-cutover.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    document the actual App starter clearly for humans and coding agents

[x] README + lightweight AGENTS.md + necessary source-comment cleanup
[x] no application redesign unless correcting a tiny documented mismatch
[x] <=2 milestones
[x] one reviewable docs-focused diff
~~~

---

# Engineering-quality gate

## A. Documentation must describe reality

Read completed Tasks 273–275 source before writing.

Do not document planned abstractions, commands, packages, or files that do not exist.

If source contradicts a desired invariant, fix only a tiny obvious documentation/source mismatch; otherwise create a follow-up instead of silently implementing architecture in this task.

## B. README audience

templates/app/README.md is primarily for:

~~~text
a human opening a generated Project
an arbitrary coding agent inspecting the generated Project
~~~

It is not platform-internal architecture documentation.

Keep it concise and practical.

Required sections:

~~~text
# App
What this starter is
Quick start
Stack
Project structure
Common development paths
  add/change a page
  add an API operation
  change the database
  add a shadcn component
  change the design/theme
Testing and pnpm check
VibeEasy runtime assumptions
Authentication status
~~~

## C. Runtime truth

Explain only generated-app relevant invariants:

~~~text
pnpm dev uses canonical port 5173
/health must remain available
/api/* is served by the Worker
DB is the D1 binding
Drizzle schema changes produce committed migrations
development D1 is local/persisted according to VibeEasy runtime
VibeEasy owns checkpoint/release; do not manually publish from the workspace
~~~

Do not expose provider IDs, dispatch namespaces, checkpoint storage, Hyperdrive, control-plane databases, internal auth, or other VibeEasy implementation plumbing.

## D. Design freedom — mandatory

README must explicitly state:

~~~text
shadcn components are source-owned.
They are a starting point for accessible behavior, not a required visual style.

The application may freely change:
- colors
- typography
- radius
- spacing
- shadows
- composition
- page structure
- component variants

Prefer semantic theme tokens for app-wide visual changes.
~~~

Do not tell agents to preserve starter appearance.

Do not suggest every App should use dashboards, cards, sidebars, gradients, or a stock shadcn aesthetic.

## E. AGENTS.md budget

templates/app/AGENTS.md must remain intentionally lightweight.

Target:

~~~text
roughly 30–60 lines
high-signal map, not a comprehensive policy manual
~~~

Required guidance:

~~~text
Read README.md first.

Use the existing stack instead of introducing competing frameworks without a concrete need.

Routing
→ TanStack Router

Server state
→ TanStack Query

Forms
→ TanStack Form + Zod

API
→ existing same-origin client + app-owned shared contracts

Database
→ Drizzle/D1 + generated migrations

UI
→ shadcn source is owned/editable
→ design freely for the user's requested product
→ do not default to dashboard/card/sidebar aesthetics merely because primitives exist

Boundaries
→ keep client/server/shared ownership clear
→ never expose Worker secrets to browser code

Preserve runtime
→ /health
→ DB binding
→ port 5173
→ Cloudflare/Vite config

Verification
→ run pnpm check before considering work complete

Auth
→ not included in App v1
→ do not invent password/session cryptography
→ use the maintained application-auth recipe when available
~~~

Do not duplicate README details.

Do not copy platform AGENTS.md or platform-specific Project/deployment/provider rules.

## F. Source comments

Remove obsolete comments inherited from old starter/test structure.

Keep comments only where they explain genuinely non-obvious generated-app invariants, such as:

~~~text
why local D1 persistence is wired
why route tree is generated
why /health must remain available
~~~

Do not annotate obvious React/TypeScript code.

## G. Authentication wording

Be explicit:

~~~text
App v1 does not ship application-user authentication.

VibeEasy platform login is separate and must not be reused as application-user auth.

When end-user authentication is requested, use the maintained application-auth recipe once it exists.
~~~

Do not expose VibeEasy task numbers in generated Project documentation.

Do not describe a nonexistent auth toggle.

# Prohibited shortcuts

Do not:

~~~text
write a huge AGENTS.md
copy platform AGENTS.md
document future Website/Cron architecture
document unavailable auth toggles
invent SDK commands
tell agents to manually deploy through Wrangler
tell agents to preserve starter visual identity
add policy boilerplate unrelated to generated app work
~~~

# Goal

Make the App starter self-explanatory enough that a new human or coding agent can understand where to change code and how to verify work without knowing VibeEasy platform internals.

# Required context

Read:

~~~text
current templates/app/**
tasks/272–275 completion evidence
discussions/starter.md
docs/local-development.md only for actual generated-app runtime invariants
~~~

# Implementation playbook

## Milestone 1 — README

Write the concise development guide against actual commands, paths and architecture.

## Milestone 2 — AGENTS.md and source-comment cleanup

Add the short agent map and remove stale comments.

Run documentation/source verification.

# Verification

Prove:

~~~text
README commands exist in package.json
README paths exist
AGENTS points to actual owners
pnpm check passes inside templates/app
root documentation/repository checks remain green
~~~

# Acceptance criteria

- [ ] App README is concise, accurate and actionable;
- [ ] App AGENTS.md is lightweight/high-signal rather than a copied platform constitution;
- [ ] design freedom with shadcn is explicitly documented;
- [ ] client/server/shared boundaries and canonical libraries are documented;
- [ ] pnpm check is the stated completion command;
- [ ] runtime invariants are documented without leaking platform internals;
- [ ] auth is truthfully described as absent from App v1 and separate from VibeEasy login;
- [ ] no Website/Cron/auth-toggle behavior is invented;
- [ ] App verification remains green.

# Stop condition

Stop when a fresh agent can understand and verify the App source using README + AGENTS without platform tribal knowledge.

# Non-goals

~~~text
No implementation redesign
No catalog promotion
No auth recipe implementation
No Website/Cron documentation
No platform documentation rewrite
~~~

# Completion report

Append:

~~~text
README:
AGENTS length/scope:
Design-freedom guidance:
Runtime guidance:
Auth wording:
Commands verified:
Tests:
Deviations:
Follow-ups intentionally not done:
- Task 277 catalog promotion
~~~
