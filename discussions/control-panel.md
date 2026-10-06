> **2026-10-06 update:** This file is retained as historical control-panel product thinking. The current dashboard UI/UX foundation, navigation recommendation, account/security scope, Guide/prompt model and beta/post-beta roadmap are in [dashboard-ui-ux-foundation.md](dashboard-ui-ux-foundation.md). Where the two conflict, that newer discussion should guide future planning; do not infer implementation work from either discussion without a numbered task.

For VibeEasy, the control panel MVP should be **small and operational**, not a browser IDE.

The human control panel has a different job from the agent:

```text
Agent
= build, edit, test, debug, checkpoint, deploy

Human control panel
= find projects, watch progress, open previews, approve important actions,
  inspect status, manage integrations/settings, recover when something is wrong
```

I’d ship only **four real surfaces** initially.

## 1. Projects

This is the home screen.

```text
Projects

CRM Dashboard
Last activity 8 min ago
● Development ready
Production: live
[Open] [Preview]

Invoice Portal
Last activity yesterday
○ Sandbox sleeping
Production: not deployed
[Open]

Landing Page
Last activity Sep 14
Production: live
[Open]
```

Core functionality:

* search projects
* sort by recent activity
* create project
* open existing project
* show development/production state
* launch live preview
* delete/archive project

This UI should use the same underlying `apps.list`, `apps.search`, `apps.inspect`, etc. as MCP/REST.

No separate dashboard business logic.

---

# 2. Project page

This should be the heart of the MVP.

Something like:

```text
┌────────────────────────────────────────────────────────┐
│ CRM Dashboard                         Production ● Live │
├────────────────────────────────────────────────────────┤
│                                                        │
│  Development                                           │
│  ● Ready                                               │
│                                                        │
│  [ Open Live Preview ]     [ Open in new tab ]         │
│                                                        │
│  Last checkpoint: 4 min ago                            │
│  Current work: 3 uncheckpointed changes                │
│                                                        │
├────────────────────────────────────────────────────────┤
│ Recent activity                                        │
│                                                        │
│  16:42  Updated dashboard layout                       │
│  16:41  Browser verification passed                    │
│  16:38  Checkpoint created                             │
│  16:31  Sandbox restored                               │
│                                                        │
├────────────────────────────────────────────────────────┤
│ Production                                             │
│                                                        │
│  Deployment #12     succeeded                          │
│  Sep 21 16:28                                          │
│                                                        │
│  [ View production ]                                   │
└────────────────────────────────────────────────────────┘
```

The user cares about:

```text
Is my app alive?
What is the agent doing?
Can I see it?
Is my work saved?
What's in production?
Did something fail?
```

That's the dashboard.

Not:

```text
Git branch
Git SHA
Cloudflare DO ID
Sandbox ID
GitHub repo
workflow instance ID
dispatch script name
Hyperdrive ID
```

Those stay internal.

---

# 3. Live Preview + Agent Activity

This is where VibeEasy could feel really good.

I'd eventually make the project page split-view:

```text
┌──────────────────────────┬──────────────────────────────┐
│ Agent activity           │ Live app                     │
│                          │                              │
│ Reading Dashboard.tsx    │                              │
│                          │     actual live preview      │
│ Edited sidebar           │                              │
│                          │                              │
│ ✓ TypeScript clean       │                              │
│ ✓ Browser console clean  │                              │
│                          │                              │
│ Edited Projects.tsx      │                              │
│                          │                              │
│ Checking browser...      │                              │
└──────────────────────────┴──────────────────────────────┘
```

But I would **not require this for the first usable MVP**.

The first version can simply have:

```text
Open Live Preview
```

and a compact activity feed.

Then when Browser Run integration exists, embed the live view later.

The key architectural point is that the control panel **observes the same development session the LLM is operating**.

There should not be:

```text
agent preview
vs
dashboard preview
```

They're the same logical preview.

---

# 4. Settings / Integrations

Keep this brutally small initially.

Per user/workspace:

```text
Account
Workspace name
GitHub App status (internal/admin-facing if appropriate)
Cloudflare/environment health if needed
Delete account/workspace
```

Per project:

```text
Project name
Production domain
Environment variables / secrets
Danger zone
```

Eventually:

```text
custom domains
billing
team members
integrations
usage
database/resources
```

But don't build those until there is product need.

---

# What I would explicitly NOT build for MVP

No browser VS Code clone.

No Monaco editor.

No terminal UI.

No Git branch UI.

No full file tree.

No drag-and-drop infrastructure builder.

No Kubernetes-style resource dashboard.

No giant observability console.

No generic cloud resource management.

No “AI chat” inside the control panel unless you have a compelling reason. The whole point is that the user may already be using ChatGPT, Claude, Cursor, etc.

That gives VibeEasy a nice distinction:

```text
LLM client
= where conversation happens

VibeEasy control panel
= where the resulting applications live
```

That is much cleaner.

---

# The navigation could literally be

```text
VibeEasy

Projects
Activity
Settings
```

And maybe later:

```text
Usage
```

That's it.

Inside a project:

```text
Overview
Deployments
Settings
```

I wouldn't even add more tabs initially.

## Project Overview

Everything important:

```text
development status
preview
agent/runtime activity
checkpoint status
production status
latest deployment
errors
```

## Deployments

Simple history:

| Version | Status    | Created   | Duration |
| ------- | --------- | --------- | -------- |
| #12     | Succeeded | 4:28 PM   | 18s      |
| #11     | Failed    | 3:52 PM   | 9s       |
| #10     | Succeeded | Yesterday | 17s      |

Clicking one gives useful high-level phases:

```text
Source prepared       ✓
Build                 ✓
Upload                ✓
Health check          ✓
Activated             ✓
```

Not raw Workflow internals unless the user expands diagnostics.

## Settings

```text
Name
Production URL
Secrets
Archive/Delete
```

---

# One feature I think is essential: project state should be human-readable

Don't show:

```text
sandbox_state = RUNNING
deployment_state = SUCCEEDED
dirty = true
```

Translate platform state into product concepts:

```text
Development
Ready
3 unsaved changes

Production
Live
Updated 27 minutes ago
```

And if something is wrong:

```text
Development
Needs attention

The development server stopped.
[Restart development]
```

or:

```text
Deployment failed

The build failed during dependency installation.
Your previous production version is still live.
[View details]
```

That last sentence is particularly important because it communicates the invariant the platform guarantees.

---

# Activity should be semantic, not raw logs

Bad:

```text
16:21:11 POST /sandbox/...
16:21:12 process 7f123 stdout
16:21:12 ws upgrade
```

Good:

```text
16:21  Sandbox restored
16:22  Agent changed 3 files
16:22  Live preview updated
16:23  TypeScript check passed
16:24  Checkpoint saved
16:25  Production deployment started
16:25  Deployment succeeded
```

The underlying logs are there for debugging, but humans shouldn't need them for normal operation.

---

# Approval UX

Because VibeEasy is agent-first, the human dashboard becomes valuable for **approval boundaries** later.

For example:

```text
Agent requests approval

Deploy CRM Dashboard to production?

Changes:
• New customer search
• Updated dashboard layout
• Added database migration

[Review Preview]      [Approve Deploy] [Reject]
```

Or:

```text
Agent wants to delete production database.

This action is destructive.

[Reject] [Approve]
```

This is eventually one of the strongest reasons for the control panel to exist.

But MVP approval can simply be:

```text
Deploy
Delete app
change production secrets
```

No need for an elaborate policy engine yet.

---

# How I would phase it

### MVP 0

Enough to prove product usability:

```text
Login

Projects
  list/search
  create
  open

Project
  development state
  live preview link
  checkpoint/dirty status
  production status
  recent activity

Deployments
  simple history/status

Settings
  rename
  environment/secrets
  delete
```

### MVP 1

Once Browser Run and full agent loop work:

```text
embedded live preview
agent activity stream
browser/runtime health
errors
deployment approval
```

### Later

```text
team members
custom domains
usage/billing
resource explorer
database administration
audit history
live Browser Run view
human intervention in agent browser
```

---

The key product principle I would lock in is:

> **The control panel is not where you code. It is where you own, observe, approve, and recover your apps.**

That keeps the product architecture coherent:

```text
ChatGPT / Claude / Cursor
          │
          │ MCP
          ▼
       VibeEasy
          │
     ┌────┴─────┐
     │          │
   Agent      Human
 interface   control panel
     │          │
     └────┬─────┘
          ▼
 same application services
```

And that means the control panel should be surprisingly small for the MVP.
