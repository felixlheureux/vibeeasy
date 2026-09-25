Yes. I would treat **live preview as part of the core VibeEasy contract**, not as a convenience layered on top of `workspace.write`.

The experience should be:

```text
User asks LLM to change the app
        ↓
LLM calls workspace.ensure once
        ↓
VibeEasy wakes/rehydrates Sandbox
        ↓
Vite dev server is already running on :5173
        ↓
LLM immediately gives user a preview URL
        ↓
User opens preview ONCE
        ↓
LLM edits files
        ↓
Vite sees filesystem changes
        ↓
HMR/WebSocket pushes update
        ↓
open browser changes automatically
        ↓
LLM keeps working
```

The user should **not refresh, reopen the preview, wait for a deploy, or understand Vite/Sandbox/GitHub**.

### HMR should work exactly like local development

Your starter is already set up correctly for this: Vite listens on `0.0.0.0:5173` with a strict port.  Cloudflare's Vite integration supports Vite HMR, and Sandbox preview/proxy connections can carry WebSockets. ([Cloudflare Docs][1])

So if the agent changes:

```text
src/client/App.tsx
```

with `workspace.write`, that writes directly into:

```text
/workspace/project/src/client/App.tsx
```

Vite's watcher sees the filesystem event just as it would on a developer's laptop.

Then:

```text
Vite
 ↓ WebSocket
preview proxy
 ↓
browser
```

and React updates without the page being manually reloaded.

Your existing Task 02 already covers the important HTTP side: `/@vite/client`, `/src/...`, SPA paths, etc. must be proxied after the initial signed-token request.

But I would strengthen that task because **HTTP proxying alone isn't enough**. Vite HMR uses a WebSocket. The preview layer needs an explicit WebSocket path:

```text
GET /@vite/client      ──HTTP──────→ Sandbox :5173

GET /src/App.tsx       ──HTTP──────→ Sandbox :5173

Upgrade: websocket
                      ──WebSocket──→ Sandbox :5173
                                      ↑
                                 Vite HMR server
```

Cloudflare's Sandbox SDK supports Worker-controlled WebSocket connections to services inside a Sandbox through the SDK's WebSocket connection capability; the exact API should match your pinned Sandbox preview version. ([Cloudflare Docs][2])

That HMR behavior should be part of the **real cloud golden E2E**:

```text
open preview
→ record dev process ID
→ agent writes App.tsx
→ existing browser updates
→ page itself was not manually refreshed
→ dev process ID did not change
```

That proves actual hot reload rather than merely proving that refreshing the page shows new source.

---

## The preview URL should appear very early

This is especially important for using VibeEasy through ChatGPT, Claude, another web LLM, etc.

Suppose the user says:

> Make me a simple CRM dashboard.

The agent should not work invisibly for 10 minutes and only provide something at the end.

It should roughly operate like this:

```text
apps.create
workspace.ensure
        ↓
preview ready

"Your live preview is here:
 https://app_xxx.sandbox.vibeeasy.dev/..."

        ↓

agent starts editing
        ↓
user watches app evolve live
```

The user can leave that browser tab beside their LLM chat.

Then when the agent changes:

```text
header
sidebar
dashboard
table
colors
API
database
```

the preview continually changes.

That makes even a normal web LLM feel much closer to an interactive development environment.

### I would actually move to per-app preview origins

We currently planned:

```text
sandbox.vibeeasy.dev
```

for every app.

I think the better final shape is:

```text
app_<id>.sandbox.vibeeasy.dev
```

For example:

```text
app_01k...sandbox.vibeeasy.dev
```

Then:

```text
App A
a.sandbox.vibeeasy.dev

App B
b.sandbox.vibeeasy.dev
```

have separate browser origins.

That gives isolation for:

```text
cookies
localStorage
IndexedDB
service workers
browser caches
```

A single shared `sandbox.vibeeasy.dev` origin makes every generated app same-origin in the user's browser. Even if VibeEasy strips platform cookies correctly, App A and App B can still potentially interfere with browser-owned state on that shared origin.

So I would promote **per-app preview origins from “later” to an MVP security/UX requirement**.

The signed URL could still bootstrap access:

```text
https://app_xxx.sandbox.vibeeasy.dev/s/<signed-token>/
```

The first request:

```text
verify token
→ verify token belongs to app_xxx
→ set HttpOnly preview session cookie for this app origin
→ proxy /
```

Afterward Vite can naturally request:

```text
/@vite/client
/src/client/App.tsx
/api/hello
/dashboard
```

and establish the HMR WebSocket on that same origin.

That is cleaner than trying to make Vite live permanently under `/s/<token>/`.

---

# The LLM operating contract matters just as much

This is the other half of what you're pointing out.

VibeEasy can't assume the agent is **our** agent.

It might be:

```text
ChatGPT
Claude
Gemini
Cursor
VS Code agent
a custom company agent
some future MCP client
```

So the correct workflow needs to be taught through the **MCP interface itself**, not hidden in a VibeEasy-specific system prompt.

MCP actually has exactly the mechanism we need: **server instructions**. The current MCP TypeScript SDK lets a server provide an `instructions` string specifically for cross-tool workflows and constraints. MCP clients may expose that to the model as part of its context. ([GitHub][3])

Your server should eventually have something conceptually like:

```ts
new McpServer(
  {
    name: "vibeeasy",
    version: "0.1.0",
  },
  {
    instructions: `
VibeEasy is a live development environment.

When modifying an app:

1. Call workspace.ensure near the beginning of the task.
   It starts or restores the development environment and returns
   the user-facing preview URL.

2. Surface the preview URL to the user as soon as it is ready.
   The user may keep it open while you work.

3. Normal source-file writes are reflected automatically through
   Vite HMR. Do not restart the dev server or ask the user to refresh
   after ordinary source edits.

4. Make coherent edits rather than leaving the app in a broken
   intermediate state for long periods.

5. Use workspace.logs and appropriate tests after meaningful edits.
   If the dev server becomes unhealthy, use the platform lifecycle
   operations rather than starting competing dev servers manually.

6. workspace.checkpoint makes work durable. It does not refresh the
   preview and should be used at meaningful stable milestones.

7. Arbitrary workspace.exec commands may have unknown outcome after
   a timeout. Inspect state before retrying commands with side effects.
`
  }
);
```

That is precisely what MCP server instructions are intended for: telling an arbitrary model how several tools are meant to work together. ([Model Context Protocol Blog][4])

But instructions alone aren't reliable enough for critical behavior. The MCP maintainers explicitly caution that instructions are hints to models, not security/correctness enforcement. ([Model Context Protocol Blog][4])

So VibeEasy itself should make the **easy path also the correct path**.

For example, `workspace.ensure` should return something structured like:

```json
{
  "status": "ready",
  "app_id": "app_...",
  "preview": {
    "url": "https://app_....sandbox.vibeeasy.dev/",
    "hot_reload": true
  },
  "dev_server": {
    "status": "running",
    "port": 5173
  }
}
```

And its tool description should explicitly say:

> Starts/restores the app development environment and returns the user-facing live preview URL. Call near the beginning of an editing task. Ordinary source edits update this preview through HMR; do not repeatedly call this tool after each edit.

Then `workspace.write` says:

> Writes a file into the live development checkout. If the dev server is running, compatible frontend edits become visible automatically through HMR. A checkpoint is not required for preview updates.

And `workspace.checkpoint` says:

> Makes the current development source durable in GitHub. Checkpointing does not control or refresh the live preview.

That lets even a mediocre agent infer the right mental model.

---

## One other thing I would avoid

Don't make agents manage Vite themselves with:

```bash
pnpm dev
pkill vite
pnpm dev
```

unless they're debugging something unusual.

VibeEasy should own the **canonical dev process**.

The contract should be:

```text
workspace.ensure
    ↓
hydrate
install if necessary
ensure exactly one canonical dev process
wait for :5173
return preview
```

Then an ordinary file write does **nothing** to the process.

Certain changes legitimately require a restart:

```text
vite.config.ts
package.json dependencies
wrangler config
some environment/binding changes
```

For those, I would eventually expose something intentional such as:

```text
workspace.restart
```

or:

```text
workspace.ensure({ restart: true })
```

rather than teaching every LLM process-management shell commands.

That's part of making VibeEasy a platform rather than merely “a Linux box an agent happens to SSH into.”

---

The UX we should be targeting is essentially:

```text
USER                      LLM                     VIBEEASY

"Make the sidebar dark"
  │
  ├──────────────────────►│
  │                       │ workspace.write()
  │                       ├─────────────────────►│
  │                       │                      │ writes App.tsx
  │                       │                      │
  │                       │                      │ Vite detects change
  │                       │                      │
  │   browser already     │                      │ HMR websocket
  │   open                │                      ├───────────────►
  │   ◄──────────────────────────────────────────┘
  │
  │ sidebar changes
  │ instantly
  │
  │                       │ run/check logs
  │                       │ checkpoint
  │◄──────────────────────┤
  │ "Done — preview       │
  │  updated live."       │
```

No deploy. No refresh. No new preview URL. No asking the user to wait for a build.

I would add a dedicated **“Live Preview + Agent Experience Contract” task** before we consider the MCP IDE surface finished, and I would expand Task 02's acceptance criteria to explicitly verify the Vite HMR WebSocket—not just `/@vite/client` HTTP routing. That is important enough to be an MVP invariant, not polish.

[1]: https://developers.cloudflare.com/workers/vite-plugin/?utm_source=chatgpt.com "Vite plugin · Cloudflare Workers docs"
[2]: https://developers.cloudflare.com/sandbox/api/ports/?utm_source=chatgpt.com "Ports · Cloudflare Sandbox SDK docs"
[3]: https://github.com/ArcadeAI/mcp-typescript-sdk/blob/main/docs/server.md?utm_source=chatgpt.com "mcp-typescript-sdk/docs/server.md at main · ArcadeAI/mcp-typescript-sdk · GitHub"
[4]: https://blog.modelcontextprotocol.io/posts/2025-11-03-using-server-instructions/?utm_source=chatgpt.com "Server Instructions: Giving LLMs a user manual for your server | Model Context Protocol Blog"

Yes. This should be **obvious both to the human and to any LLM using VibeEasy**.

Right now `apps.list`/`apps.inspect` exist, but the UX is too low-level because `apps.list` expects a `workspace_id`. A user should never need to remember a workspace ID just to say:

> “Show my projects.”

I’d make the retrieval contract look like this:

```text
apps.list
→ list all apps the current user can access
→ default sort: recently active

apps.search
→ find accessible apps by name

apps.inspect
→ metadata/details for one app

workspace.ensure
→ open/recover that app and return its live preview
```

Then normal conversation becomes:

```text
User: show my projects
Agent: apps.list()

User: open the CRM one
Agent: apps.search("CRM")
       workspace.ensure(app_id)

User: continue the project I was working on yesterday
Agent: apps.list(sort="recent")
       workspace.ensure(app_id)
```

The important point is that **workspace membership is an authorization concern, not something the user should have to navigate manually**.

### I’d change `apps.list`

Instead of:

```json
{
  "workspace_id": "wsp_..."
}
```

make the normal form:

```json
{
  "limit": 20,
  "cursor": null
}
```

returning everything the actor can access:

```json
{
  "apps": [
    {
      "id": "app_...",
      "name": "CRM Dashboard",
      "workspace": {
        "id": "wsp_...",
        "name": "Personal"
      },
      "updated_at": "2026-09-21T18:20:00Z"
    }
  ],
  "next_cursor": null
}
```

An optional `workspace_id` can still exist as a filter.

Then add:

```text
apps.search
```

with something like:

```json
{
  "query": "crm",
  "limit": 10
}
```

No semantic/vector search needed. PostgreSQL name matching is plenty for now.

---

### The LLM instructions should explicitly teach recovery

This belongs in the MCP server instructions we were just discussing:

```text
When the user refers to an existing or previous project:

- Do not create a new app unless the user clearly asks for one.
- Use apps.list when the user asks to see previous/recent projects.
- Use apps.search when the user refers to a project by name.
- If one clear match exists, use workspace.ensure to restore/open it.
- If multiple plausible matches exist, show the names and ask the user which one.
- workspace.ensure transparently recovers a cold/disposed Sandbox from durable source.
```

That prevents a particularly bad UX:

```text
User: continue working on my CRM
Agent: *creates another CRM*
```

VibeEasy should strongly steer agents away from that.

### And the user should see useful information, not IDs

A normal web LLM response could be:

> You have 3 recent projects:
>
> **CRM Dashboard** — edited today
> **Invoice Portal** — edited Sep 18
> **Landing Page** — edited Sep 14
>
> Which one do you want to continue?

Then:

> “CRM”

causes:

```text
apps.search
→ workspace.ensure
→ preview returned
```

and:

> Opened **CRM Dashboard**. Your live preview is ready: …

The internal `app_...`, `wsp_...`, GitHub repo, Sandbox ID, etc. stay hidden.

---

One schema detail I'd add is a meaningful activity timestamp. `apps.updated_at` shouldn't only mean “some DB row field happened to change.” For this UX you eventually want either:

```text
last_activity_at
```

or

```text
last_opened_at
```

updated intentionally when meaningful work happens.

Then “recent projects” actually means what the user expects.

So the full natural-language lifecycle becomes very simple:

```text
"show my projects"
        ↓
apps.list

"find my invoice app"
        ↓
apps.search

"open it"
        ↓
workspace.ensure
        ↓
live preview

"change the header"
        ↓
workspace.write
        ↓
HMR
        ↓
preview updates automatically

"save this"
        ↓
workspace.checkpoint
```

That is the level of simplicity I think VibeEasy should target. The user talks about **projects**, while the platform handles apps, workspaces, Git, Sandboxes, recovery, and preview underneath.
