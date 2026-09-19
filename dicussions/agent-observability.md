Exactly. The agent needs **two observability loops**:

```text
1. Sandbox / server
   stdout
   stderr
   process state
   build/typecheck/test errors

2. Browser
   rendered DOM
   console.log/warn/error
   uncaught JS exceptions
   failed network requests
   HTTP 4xx/5xx responses
   screenshots
   navigation state
```

Right now we've built most of #1. We should make #2 a first-class VibeEasy capability.

I would use **Cloudflare Browser Run + Playwright/CDP** rather than putting Chromium inside every Sandbox. Cloudflare Browser Run now exposes CDP, so Playwright/CDP clients can connect remotely, and its Playwright support includes traces with screenshots, DOM snapshots, actions, and console messages. ([Cloudflare Docs][1])

## The agent loop I want

Imagine the coding agent changes a component:

```text
Agent
 │
 ├── workspace.write("src/App.tsx")
 │
 │
 ▼
Sandbox
 pnpm dev
 native HMR
 │
 ▼
Browser session
 │
 ├── DOM updated?
 ├── console errors?
 ├── page exceptions?
 ├── request failures?
 ├── screenshot
 └── network responses
 │
 ▼
Agent
```

So after writing code it can immediately do something like:

```text
browser.inspect(app_id)
```

and receive:

```json
{
  "url": "https://sandbox...",
  "title": "My App",

  "console": [
    {
      "level": "error",
      "message": "TypeError: Cannot read properties of undefined"
    }
  ],

  "page_errors": [
    {
      "message": "ReferenceError: user is not defined",
      "source": "src/App.tsx"
    }
  ],

  "failed_requests": [
    {
      "method": "GET",
      "url": "/api/users",
      "status": 500
    }
  ],

  "dom": {
    "text": "Dashboard\nSomething went wrong"
  },

  "screenshot": "..."
}
```

That's enormously more useful to an agent than:

> I wrote the file successfully.

---

## I wouldn't expose raw Playwright as the main agent API

We want the same philosophy as the VibeEasy app framework:

> reduce decisions and give the agent high-signal primitives.

So rather than initially giving it 70 browser commands, I'd probably expose around **five**.

```text
browser.open
browser.inspect
browser.screenshot
browser.interact
browser.close
```

Maybe:

### `browser.open`

```json
{
  "app_id": "app_..."
}
```

VibeEasy resolves the current Sandbox URL automatically.

Returns:

```json
{
  "browser_session_id": "brs_...",
  "url": "...",
  "title": "..."
}
```

No agent copying preview URLs around.

---

### `browser.inspect`

This is the important one.

```json
{
  "browser_session_id": "brs_..."
}
```

Return a compact diagnostic snapshot:

```text
DOM summary
console errors/warnings since last inspect
uncaught page errors
failed requests
4xx/5xx responses
current URL
page title
maybe screenshot reference
```

This is probably the tool the agent calls constantly.

---

### `browser.screenshot`

When visual understanding actually matters:

```text
browser.screenshot
```

The agent can see:

```text
button clipped
modal behind overlay
mobile layout broken
wrong spacing
blank page
```

But I wouldn't force screenshot reasoning for every change.

Structured browser data is much cheaper and more precise.

---

### `browser.interact`

Something simple like:

```json
{
  "action": "click",
  "selector": "[data-testid='submit']"
}
```

or:

```json
{
  "action": "fill",
  "selector": "#email",
  "value": "test@example.com"
}
```

Later this can become richer.

Initially:

```text
click
fill
press
navigate
```

is probably enough.

---

## Console capture is straightforward

Internally we'd attach Playwright listeners:

```ts
page.on("console", ...)
page.on("pageerror", ...)
page.on("requestfailed", ...)
page.on("response", ...)
```

Conceptually:

```ts
page.on("console", msg => {
  browserEvents.push({
    type: "console",
    level: msg.type(),
    message: msg.text(),
  });
});

page.on("pageerror", error => {
  browserEvents.push({
    type: "page_error",
    message: error.message,
    stack: error.stack,
  });
});

page.on("requestfailed", request => {
  browserEvents.push({
    type: "request_failed",
    method: request.method(),
    url: request.url(),
    error: request.failure()?.errorText,
  });
});

page.on("response", response => {
  if (response.status() >= 400) {
    browserEvents.push({
      type: "bad_response",
      status: response.status(),
      url: response.url(),
    });
  }
});
```

Now the agent sees the same stuff you'd see opening Chrome DevTools.

---

# The really nice part: keep the browser alive

This matters.

We don't want:

```text
edit
↓
launch browser
↓
load entire app
↓
inspect
↓
destroy browser
```

every time.

Instead:

```text
browser.open()
       ↓
persistent Browser Run session
       │
       │ HMR
       │ HMR
       │ HMR
       │
browser.close()
```

Then the agent experiences essentially what **you** experience when developing locally:

```text
VS Code
+
terminal
+
browser open beside it
```

except:

```text
workspace tools
+
sandbox logs
+
remote browser
```

This also lets it genuinely observe HMR rather than constantly refreshing the page.

---

# Browser events should be incremental

Don't dump the full browser console every time.

Give browser events a sequence/cursor:

```text
event 101
event 102
event 103
```

Agent calls:

```text
browser.inspect(cursor=100)
```

and receives only:

```text
101+
```

Same philosophy as process logs.

Cloudflare Sandbox's long-running process logs already support cursor-based resumption while the same container/process exists. ([Cloudflare Docs][2])

I'd use the same mental model for browser events even if we implement the event cursor ourselves.

---

# Agent-visible errors become very powerful when combined

Suppose it breaks an API call.

The agent gets:

### Browser

```text
POST /api/projects → 500
Uncaught Error: Failed to create project
```

### Sandbox dev-server logs

```text
TypeError: Cannot read properties of undefined
src/routes/projects.ts:42
```

### Agent

```text
browser.inspect
workspace.logs
```

It immediately sees both sides.

Then:

```text
workspace.read src/routes/projects.ts
workspace.write src/routes/projects.ts
```

HMR/reload happens.

Then:

```text
browser.inspect
```

returns:

```text
console_errors: []
failed_requests: []
```

That's the full autonomous debugging loop.

---

# I would actually give it a combined tool too

Eventually I'd add:

```text
app.inspect
```

which aggregates the important runtime state.

Something like:

```json
{
  "sandbox": {
    "status": "ready",
    "dev_server": "running"
  },

  "server": {
    "errors": []
  },

  "browser": {
    "url": "...",
    "console_errors": [],
    "page_errors": [],
    "failed_requests": []
  }
}
```

Then after many edits the default agent loop can simply be:

```text
write code
↓
app.inspect
↓
fix anything broken
↓
app.inspect
```

Rather than deciding which observability subsystem to query.

The lower-level tools remain available when it needs more detail.

---

# Screenshots still matter

I'd definitely give it screenshots.

Cloudflare Browser Run supports full browser sessions, and Cloudflare now also has live view/session recording capabilities for watching agent browser activity. ([Cloudflare Docs][3])

That gives us a really cool UX later:

```text
┌──────────────────────────────────────────────┐
│ Agent                                        │
│                                              │
│ Editing src/components/Dashboard.tsx...      │
│ ✓ typecheck                                  │
│ ✓ browser console clean                      │
│ ✓ /api/dashboard 200                         │
│                                              │
├──────────────────────┬───────────────────────┤
│ Activity             │ Live Sandbox          │
│                      │                       │
│ edited App.tsx       │ [actual browser]      │
│ clicked Login        │                       │
│ fixed console error  │                       │
└──────────────────────┴───────────────────────┘
```

The user could literally watch what the agent is doing.

Browser Run now advertises Live View, session recordings, and human-in-the-loop capabilities, so there's a natural path to this without us building an entire browser streaming stack ourselves. ([Cloudflare Docs][3])

---

# I would not put Playwright inside the application repository

Very important.

The customer repo should **not** become:

```text
my-app
├── src
├── playwright
├── vibeeasy-browser-runtime
├── random agent tooling
└── ...
```

Browser automation is a VibeEasy platform capability.

```text
                    VibeEasy
                       │
        ┌──────────────┴──────────────┐
        │                             │
   Sandbox Bridge               Browser Service
        │                             │
Cloudflare Sandbox           Cloudflare Browser Run
        │                             │
source + server                 actual page
        │                             │
        └──────────────┬──────────────┘
                       │
                     Agent
```

The application doesn't care that Playwright exists.

---

# So agent development becomes three surfaces

I think this is the clean mental model:

```text
                 AGENT
                   │
       ┌───────────┼───────────┐
       │           │           │
       ▼           ▼           ▼
   Workspace     Runtime     Browser
       │           │           │
 read/write      exec        DOM
 search          logs        console
 checkpoint      tests       network
                process      screenshot
                             interact
```

### Workspace

```text
read
write
list
search
checkpoint
```

### Runtime

```text
exec
logs
processes
```

Cloudflare Sandbox is well-suited to this because processes have supervised handles plus streaming/replayable logs. ([Cloudflare Docs][4])

### Browser

```text
open
inspect
interact
screenshot
close
```

Using Browser Run/Playwright/CDP. ([Cloudflare Docs][1])

---

## And I'd make the agent's normal loop ridiculously simple

```text
Understand request
      ↓
workspace.read/search
      ↓
workspace.write
      ↓
workspace.exec(typecheck/test)
      ↓
browser.inspect
      ↓
errors?
 ┌────┴────┐
 yes       no
 │          │
 fix      checkpoint
 │
 └──────↺
```

That, to me, is the actual **VibeEasy agent development environment**.

Not a remote IDE.

Not a collection of random shell commands.

It's a very small standardized environment where an agent can **edit, execute, observe, and visually verify** an application with almost no infrastructure reasoning.

[1]: https://developers.cloudflare.com/changelog/post/2026-04-10-browser-rendering-cdp-endpoint/?utm_source=chatgpt.com "Browser Rendering adds Chrome DevTools Protocol (CDP) and MCP client support · Changelog"
[2]: https://developers.cloudflare.com/sandbox/1-0-preview/processes/?utm_source=chatgpt.com "Process execution · Cloudflare Sandbox SDK docs"
[3]: https://developers.cloudflare.com/changelog/post/2026-04-15-br-rename/?utm_source=chatgpt.com "Browser Rendering is now Browser Run · Changelog"
[4]: https://developers.cloudflare.com/sandbox/1-0-preview/api/?utm_source=chatgpt.com "API reference · Cloudflare Sandbox SDK docs"
