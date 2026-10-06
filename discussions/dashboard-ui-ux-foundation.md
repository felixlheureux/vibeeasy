# Dashboard UI/UX Foundation — Discussion

**Status:** Product/design discussion — not an executable task.

**Date:** 2026-10-06

## Why this discussion exists

VibeEasy is intentionally aimed at people who should not need to understand development infrastructure.

The current dashboard is functionally coherent, but its shell and guidance still reflect an earlier, developer-oriented product shape:

~~~text
persistent sidebar
→ Projects
→ Getting started
→ appearance
→ sign out

Project
→ Overview
→ Deployments
~~~

That is a lot of permanent navigation chrome for very few destinations, while basic account/help surfaces are still missing.

The upcoming Working/Live Project redesign also makes the Project page substantially less technical. The global dashboard should follow the same product direction.

This discussion defines the intended dashboard foundation and roadmap. It does not authorize implementation by itself.

---

# Product principle

> The dashboard is where a non-technical user understands, owns and manages their apps. The AI assistant is where they ask for changes.

The dashboard should make these questions easy:

~~~text
Where are my apps?
What is happening to this app?
Can I see the version being worked on?
What is live and shareable?
How do I continue working later?
How do I connect/use my AI assistant?
Where do I manage my account and security?
What happened after I clicked something?
What should I do next?
~~~

Normal use should not require understanding:

~~~text
MCP
Sandbox
checkpoint
Worker
deployment routing
HMR
D1
KV
Workflow
preview token
provider IDs
~~~

---

# Current dashboard audit

## Global shell

Current desktop navigation is a persistent sidebar whose meaningful global destinations are essentially:

~~~text
Projects
Getting started
~~~

The sidebar also contains appearance and sign-out controls.

That is poor information density: a large permanent region is dedicated to two real destinations.

The current shell was a sensible starting point from the selected dashboard-01/shadcn pattern, but the preset is not a product requirement.

## Projects

Projects is already the natural dashboard home and should remain so.

It owns:

~~~text
search
active/archived filtering
recent Project list
empty-state onboarding
refresh
~~~

## Project workspace

Current Project navigation is:

~~~text
Overview
Deployments
~~~

Tasks 261–264 will further simplify the primary Project mental model:

~~~text
Your app
→ Working · Private
→ Live · Public
~~~

Project-specific navigation should remain contextual to the selected Project rather than becoming global dashboard navigation.

## Getting started

The existing Getting Started surface already has a useful foundation:

~~~text
choose assistant
connect VibeEasy
copy connection URL
copy starter prompt
return to Projects
~~~

But it is mostly first-time installation.

Users also need help with recurring jobs:

~~~text
start another Project
continue an existing Project
resume work in a new chat
ask for a change
understand Working vs Live
check whether an update is live
recover when they do not know what to ask
~~~

The surface should evolve from Getting started into an ongoing Guide.

## Account/security

There is no real dashboard account/settings area.

Current controls are essentially:

~~~text
appearance
sign out
~~~

Auth currently enables Better Auth email/password only. There is no 2FA plugin enabled.

Better Auth already provides comparatively narrow primitives for:

~~~text
change password
revoke other sessions
revoke all sessions
update user information
~~~

2FA is larger because it requires plugin/schema/enrollment/challenge/recovery work. It must not be treated as a simple settings field.

---

# Research findings

## 1. A sidebar is not automatically best practice

Cloudflare, Vercel and Linear use sidebars because their information architectures are broad and deep.

VibeEasy today is not.

### Cloudflare

Recent Cloudflare dashboard changes emphasize:

~~~text
task-oriented grouping
overview pages for common actions
less product-brand jargon at top level
settings closer to the resources they affect
guided onboarding and clearer next steps
~~~

The useful Cloudflare lesson is clarity, consistency, task language and compact visual density.

We should not copy Cloudflare's sidebar just because we like the visual system. Cloudflare has many dozens of destinations.

### Vercel

Vercel moved to a resizable sidebar in 2026 because it has substantial team/project navigation and many developer workflows.

That validates a sidebar for a complex product, not for two global destinations.

### Linear

Linear's sidebar is customizable because its product has many workflows. Its 2026 UI refresh emphasizes calmer hierarchy, consistent headers/navigation and allowing content to dominate.

Again, the useful lesson is visual discipline rather than navigation count.

## 2. Visible top-level navigation is better when there are few destinations

GOV.UK service-navigation guidance recommends exposing the most important top-level areas and explicitly says navigation is not a sitemap.

WAI guidance emphasizes predictable placement, visible current state and consistent labels. Horizontal top navigation is a normal application pattern.

A dropdown can be accessible, but hiding the only two important destinations inside a generic menu reduces discoverability.

Therefore the recommended desktop pattern is:

~~~text
visible primary links
+
account dropdown for account-level utilities
~~~

not:

~~~text
one dashboard dropdown
→ Projects
→ Guide
~~~

Dropdowns are appropriate for the account menu and mobile collapse.

## 3. Settings should be contextual

Cloudflare's recent navigation direction moves settings closer to what they affect.

VibeEasy should distinguish:

~~~text
global/user settings
→ account menu / Account area

Project-specific behavior
→ Project workspace
~~~

Do not create one generic Settings dumping ground.

## 4. Help must be part of the product, not only onboarding

Cloudflare's recent AI dashboard improvements focus on clear onboarding, starter prompts and useful next steps.

For VibeEasy this matters even more because the primary interaction happens in an external AI assistant.

The dashboard should teach the conversation model, not only connection setup.

## 5. Security/account basics are expected

Cloudflare exposes profile, appearance and authentication/security controls under the user's profile.

For VibeEasy, a user menu should make Account and Security discoverable even if advanced controls arrive later.

Current Better Auth research:

~~~text
change password
→ core capability

revoke other/all sessions
→ core capability

2FA
→ supported by plugin
→ requires plugin + schema + enrollment + sign-in challenge + backup-code recovery
→ separate feature
~~~

---

# Recommended global information architecture

For the beta-size product, use a compact top navigation bar.

## Desktop

Conceptually:

~~~text
┌───────────────────────────────────────────────────────────────────┐
│ VibeEasy       Projects       Guide                  ?   [user ▾]│
└───────────────────────────────────────────────────────────────────┘
~~~

Recommended primary navigation:

~~~text
Projects
Guide
~~~

That is enough.

Do not add Home separately when Projects is the natural home.

Do not add Activity until a real human-useful activity product exists.

Do not add Billing, Usage, Teams, Domains, Integrations or Settings merely to make the navigation feel complete.

### Right side

Use an account menu.

Conceptually:

~~~text
<signed-in email>

Account
Security
Appearance

Sign out
~~~

A separate Help icon is optional. If Guide already owns help, do not duplicate it unless they later become different jobs.

Use a standard accessible menu-button pattern with keyboard support, visible focus and appropriate expanded/menu semantics.

### Project-level navigation

Inside a Project:

~~~text
Project identity
Overview
Deployments
~~~

Keep this contextual under the Project header.

Do not put Project destinations into global navigation.

After Tasks 261–264, reconsider whether Overview should eventually become App. Do not churn the label before the Working/Live redesign can be reviewed as one experience.

## Mobile

Collapse Projects/Guide only when width requires it.

Keep:

~~~text
same labels
same order
same destinations
~~~

Do not invent a separate mobile information architecture.

---

# Why not a persistent sidebar now?

The current sidebar effectively provides:

~~~text
large persistent region
for
two real links
~~~

It also takes horizontal space away from the embedded Working app, which will become the most important Project surface.

A sidebar should return only if the product grows enough to justify it.

## Trigger to reconsider a sidebar

Re-evaluate when there are roughly:

~~~text
5+ stable top-level product areas
and/or
multiple nested global groups
and/or
team/workspace context switching
and/or
high-frequency global destinations such as:

Projects
Activity
Domains
Usage
Team
Integrations
Admin
~~~

Do not optimize today's shell for hypothetical future complexity.

---

# Visual direction

The desired feeling is closer to Cloudflare's authenticated dashboard than to a marketing SaaS dashboard.

## Principles

~~~text
clean
quiet
compact
consistent
functional
high information clarity
minimal decorative chrome
~~~

Avoid:

~~~text
huge hero headings in routine product pages
giant cards for every small item
excessive vertical whitespace
nested card-on-card layouts
gratuitous gradients
fake dashboard metrics
~~~

Prefer:

~~~text
20–24px normal page titles
small useful secondary copy
compact controls
tables/lists for repeated data
subtle borders/separators
light neutral background hierarchy
white/quiet content surfaces
semantic status colors used sparingly
~~~

The existing Vega/shadcn primitives remain the implementation foundation.

The Cloudflare design-system lesson is more important than matching exact pixels: one set of primitives/tokens/components should make the entire product feel coherent.

---

# Discoverability and affordance rules

## 1. Important destinations stay visible

Projects and Guide should not be hidden behind a generic desktop menu.

## 2. Controls use user language

Prefer:

~~~text
Open live app
Copy live link
Continue building
View Projects
Change password
Sign out
~~~

Avoid:

~~~text
Inspect
Hydrate
Checkpoint
Restart runtime
Open preview
Production URL
~~~

unless the screen is intentionally advanced.

## 3. Do not rely on disabled controls alone

When something is unavailable, explain why and what the user can do.

Example:

~~~text
Working app is resting.
Continue building with your AI assistant to start it again.
~~~

not only a disabled button.

## 4. Feedback appears near the action/state

Examples:

~~~text
Copy live link
→ Copied

Refresh
→ Refreshing…

password update
→ inline success + session consequence

live update
→ state changes in the Live surface
~~~

Critical feedback should not exist only in a disappearing toast.

Toasts may supplement state; they should not own important truth.

## 5. Loading never implies success/failure

Keep the existing principle:

~~~text
loading
≠ Ready
≠ Live
≠ Unavailable
~~~

Use skeleton/status presentation until authoritative state arrives.

## 6. Errors answer what now?

Safe errors should communicate:

~~~text
what happened
what remains safe
what the user can do next
~~~

Example:

~~~text
Your latest update did not go live.
Your current live app is still available.
View deployment details.
~~~

---

# Account and settings foundation

Do not build one giant generic Settings area.

Use an Account area reached from the user menu.

Suggested routes:

~~~text
/account
/account/security
/account/appearance
~~~

The Account area can use compact local navigation because these screens are clearly related.

## Beta Account page

Keep it basic:

~~~text
Account

Email
<current email>

Name
only if VibeEasy actually starts using a meaningful display name
~~~

Current signup hard-codes the Better Auth name as VibeEasy user, so a prominent editable Name field today would be fake functionality.

Email can be read-only until change-email verification is actually implemented.

Never expose internal user/account IDs.

## Beta Security page

Good beta candidates because Better Auth already owns the primitives:

~~~text
Change password
→ current password
→ new password
→ revoke other sessions clearly offered/recommended

Sessions
→ at minimum Sign out other sessions
→ optionally list sessions if the current auth boundary can safely expose a minimal human-readable list
~~~

Security mutations need:

~~~text
fresh server authorization
same-origin HttpOnly auth
explicit success/failure
no optimistic security state
~~~

### 2FA

Plan it, but treat it as a separate auth feature.

Better Auth's current 2FA plugin supports TOTP/OTP, backup codes and trusted devices.

Adding it requires:

~~~text
plugin/config
schema migration
enrollment UI
verification UI
sign-in challenge changes
backup-code recovery
tests
~~~

Post-beta is the default recommendation unless security policy makes it a launch requirement.

## Appearance

Move Light / Dark / System into Account → Appearance.

A compact theme shortcut in the user menu can be reconsidered later if it proves useful.

Do not retain a permanent sidebar merely to house theme controls.

---

# Guide / prompt guide

Rename Getting started to Guide once it supports ongoing usage.

Getting started becomes the first section inside Guide.

Recommended Guide landing:

~~~text
Guide

Start
→ Connect your AI assistant
→ Start your first app

Build
→ Start a new Project
→ Continue an existing Project
→ Ask for a change
→ Review your Working app

Live
→ Understand Working vs Live
→ Check whether an update is live

Help
→ I cannot find my Project
→ My Working app is resting
→ My app did not update
→ I changed chats/computers
~~~

Do not turn this into technical documentation.

## Prompt guide

Prompts should be goal-oriented recipes with one-tap copy.

### Find/continue work

~~~text
Show me my VibeEasy Projects and help me choose which one to continue.
~~~

### Continue a known Project

~~~text
Continue working on my VibeEasy Project "<name>".
Read the Project brief and current app first, then ask me what I want to change.
~~~

### Start something new

~~~text
Create a new VibeEasy app for <idea>.
Ask only the questions you need for the first useful version, then build it and show me the Working app.
~~~

### Make a change

~~~text
Open my VibeEasy Project "<name>" and change <what I want changed>.
Keep the Working app usable while you work and tell me when the change is ready to review.
~~~

### Check Live state

~~~text
Check whether the latest version of "<name>" is live.
If it is still updating or failed, explain that in plain language.
~~~

Keep these prompts aligned with the MCP operating contract.

Never require users to type workspace.ensure, workspace.checkpoint or other tool names.

## How VibeEasy works

Use a tiny mental model:

~~~text
1. Talk to your AI assistant
2. Watch the Working app change
3. VibeEasy saves/releases stable work
4. Share the Live app
~~~

Exact wording must stay truthful to current save/release semantics.

Do not teach the architecture.

---

# Initial beta dashboard foundation

This is the recommended before/at-beta product foundation. It should later become several small implementation tasks, not one giant dashboard task.

## Navigation

~~~text
compact top navigation
Projects visible
Guide visible
account menu
responsive mobile collapse
no persistent global sidebar
~~~

## Projects

~~~text
search/recent Projects
clear empty state
obvious Project entry
Working/Live Project experience from Tasks 261–264
Deployments as secondary/advanced history
~~~

## Guide

~~~text
assistant connection
starter prompts
continue/resume prompts
Working vs Live explanation
basic recovery/help
~~~

## Account

~~~text
account identity/email
appearance
change password
sign out other sessions
sign out
~~~

Do not add fake profile fields merely to fill space.

## Security

At minimum:

~~~text
change password
session revocation
clear success/failure feedback
~~~

2FA stays a separate planned feature unless launch requirements promote it.

## Product feedback

~~~text
pending states
success confirmation
safe errors with next action
copy feedback
state changes inline
~~~

---

# Post-beta roadmap

Only add these when a real need exists.

## Near-term

~~~text
2FA + backup-code recovery
richer session/device management
email change/verification
connected-assistant management if it can be represented truthfully
notification preferences
better support/contact surface
global Project search/launcher if Project count grows
~~~

Cloudflare now has sophisticated quick search because its information architecture is enormous. VibeEasy does not need that yet.

## Product growth

~~~text
custom domains
usage
billing
team/workspace members
roles
audit activity
integrations
notifications
~~~

When enough of these become real, reconsider global navigation.

## Much later / only with demand

~~~text
customizable/sidebar navigation
keyboard shortcut system
command palette
advanced activity/observability
admin/resource consoles
~~~

Do not build developer-power-user features before the non-technical core journeys are excellent.

---

# Navigation recommendation

For the current product:

~~~text
DESKTOP

top bar
├── VibeEasy
├── Projects
├── Guide
└── account menu
    ├── Account
    ├── Security
    ├── Appearance
    └── Sign out

Project page
├── Project identity
├── Overview
└── Deployments
~~~

Mobile collapses Projects/Guide while preserving labels/order.

## Specifically: do not use a generic dashboard-sections dropdown on desktop

The top-bar direction is right.

With only Projects and Guide, keep both visible rather than adding another click.

Use dropdowns for:

~~~text
account utilities
future workspace switcher
mobile navigation
~~~

not the two core desktop destinations.

---

# Open product questions

1. **Overview vs App**
   - After Tasks 261–264, does Overview still help?
   - App may eventually be more concrete for non-technical users.

2. **Guide vs Help**
   - Recommendation: one Guide destination first.
   - Add separate Support only when there is a real support product/channel.

3. **Profile name**
   - Do not add until VibeEasy has a real use for display name.

4. **2FA timing**
   - Post-beta by default.
   - Promote only if launch/security policy requires it.

5. **Activity**
   - Do not add top-level Activity until there is a meaningful human semantic feed.

6. **Sidebar return point**
   - Revisit only when real information architecture outgrows the top bar.

---

# Explicit non-goals for this foundation

~~~text
browser IDE
terminal
file tree
embedded AI chat
raw logs/provider console
infrastructure explorer
fake analytics
billing before billing exists
team navigation before teams exist
custom domains before supported
generic Settings dumping ground
sidebar solely because the template had one
~~~

---

# Research references

## Cloudflare

- New Cloudflare One Navigation and Product Experience:
  https://developers.cloudflare.com/changelog/post/new-cloudflare-one-navigation-and-product-experience/

- Network Services navigation update:
  https://developers.cloudflare.com/changelog/post/2026-01-15-networking-navigation-update/

- AI dashboard experience improvements:
  https://developers.cloudflare.com/changelog/post/2026-02-19-ai-dashboard-experience-improvements/

- Profile settings:
  https://developers.cloudflare.com/fundamentals/user-profiles/customize-account/

- Two-factor authentication:
  https://developers.cloudflare.com/fundamentals/user-profiles/2fa/

- Cloudflare design-system/dark-mode discussion:
  https://blog.cloudflare.com/dark-mode/

- Dashboard keyboard/search evolution:
  https://developers.cloudflare.com/changelog/post/2026-05-04-keyboard-shortcuts/

## Other products

- Vercel 2026 dashboard navigation redesign:
  https://vercel.com/changelog/dashboard-navigation-redesign-rollout

- Vercel account/project settings hierarchy:
  https://vercel.com/academy/optimize-your-vercel-account/tour-the-dashboard

- Linear UI refresh:
  https://linear.app/changelog/2026-03-12-ui-refresh

- Linear personalized sidebar/settings:
  https://linear.app/changelog/2024-12-18-personalized-sidebar

## Accessibility / service navigation

- GOV.UK Navigate a service:
  https://design-system.service.gov.uk/patterns/navigate-a-service/

- GOV.UK Service navigation:
  https://design-system.service.gov.uk/components/service-navigation/

- WAI menus:
  https://www.w3.org/WAI/tutorials/menus/

- WAI menu-button pattern:
  https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/

- WAI navigation structure/current state:
  https://www.w3.org/WAI/tutorials/menus/structure/

## Auth capability

- Better Auth users/accounts:
  https://better-auth.com/docs/concepts/users-accounts

- Better Auth session management:
  https://better-auth.com/docs/concepts/session-management

- Better Auth 2FA plugin:
  https://better-auth.com/docs/plugins/2fa

---

# Recommended next step

Do not create a dozen dashboard tasks yet.

First agree on these foundation decisions:

~~~text
1. replace the persistent global sidebar with compact top navigation
2. keep Projects + Guide visible on desktop
3. account menu owns Account / Security / Appearance / Sign out
4. make Guide an ongoing prompt/usage guide, not only connection onboarding
5. keep Project-specific navigation contextual
6. keep visual density compact and Cloudflare-like
7. beta account security = password/session basics; 2FA is separate
~~~

Once these are agreed, convert them into small executable tasks using the normal task template.
