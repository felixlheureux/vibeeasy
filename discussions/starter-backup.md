Yes — **that is probably exactly what we should do for the starter app.**

Cloudflare explicitly says backups can be reused across multiple sandbox instances, effectively letting you “fork” the same prepared filesystem into many sandboxes. Production restores are copy-on-write, so every user gets their own writable upper layer while the shared backup remains unchanged. ([Cloudflare Docs][1])

So instead of every new app doing this:

```text
new user/app
   ↓
create repo
   ↓
clone starter
   ↓
pnpm install
   ↓
start Vite
```

we can prepare a **golden VibeEasy starter workspace** once:

```text
VibeEasy starter source
        ↓
pnpm install --frozen-lockfile
        ↓
remove disposable caches
        ↓
createBackup("/workspace/project")
        ↓
store backup handle
```

Then every newly created app starts from:

```text
new app
   ↓
new Sandbox
   ↓
restore VibeEasy starter backup
   ↓
make it this app's Git checkout / origin
   ↓
start pnpm dev
```

That eliminates the expensive dependency install from the normal cold-start path.

Cloudflare's backup feature is specifically intended to avoid repeatedly doing `git clone` + `npm install`, and the same backup can be restored into many Sandbox instances. ([Cloudflare Docs][1])

## But I would separate two kinds of backup

This distinction is important.

### 1. Global **template backup**

Shared by every new application:

```text
template-v1
├── package.json
├── pnpm-lock.yaml
├── node_modules/
├── src/
├── vite.config.ts
└── framework plumbing
```

Created when we publish a new VibeEasy application template.

Something like:

```text
template_version = 7
backup_id = ...
source_sha = ...
lockfile_hash = ...
```

Then:

```text
app A ─┐
app B ─┼─ restore template-v7
app C ─┘
```

This is safe because production restore uses the backup as a read-only lower layer and writes changes into each Sandbox's own writable copy-on-write layer. ([Cloudflare Docs][2])

### 2. Per-app **workspace backup**

Once someone has worked on an app:

```text
app A
↓
code changed
dependencies maybe changed
↓
checkpoint to GitHub
↓
create app-specific backup
```

Then the next time **that app** wakes:

```text
app-specific backup
        ↓
restore
        ↓
verify Git HEAD
        ↓
continue
```

So the hierarchy becomes:

```text
App has current workspace backup?
        │
       yes
        ↓
restore app backup
        │
       no
        ↓
restore global starter backup
        │
        ↓
sync Git to app's vibeeasy/dev
```

And ultimate fallback:

```text
no usable backup
↓
git clone
↓
pnpm install
```

GitHub still remains authoritative.

## I would not bake the project template entirely into the Sandbox Docker image

We could technically do:

```dockerfile
COPY starter /workspace/project
RUN pnpm install
```

because Cloudflare supports custom Sandbox images. ([Cloudflare Docs][3])

But I don't think that's the best lifecycle.

The **Sandbox image** should contain the reusable development environment:

```text
Node
pnpm
git
rg
jq
ast-grep
language servers
system tools
```

while the **backup** contains the VibeEasy application template:

```text
React
Vite
Hono
Drizzle
@vibeeasy/app
node_modules
starter source
```

That lets us update them independently.

For example:

```text
sandbox-image-v4
template-v13
```

A UI/framework template change shouldn't force us to rebuild our whole Sandbox image.

## The starter backup should include `node_modules`

That's where most of the startup win comes from.

Otherwise:

```text
restore source
↓
pnpm install
```

still dominates startup time.

So I'd backup approximately:

```text
/workspace/project/
├── node_modules/        ← yes
├── package.json
├── pnpm-lock.yaml
├── src/
├── vite.config.ts
└── ...
```

But exclude caches that don't behave well with the copy-on-write overlay. Cloudflare specifically warns about Vite's `node_modules/.vite` cache because overlayfs can cause cross-device rename failures. ([Cloudflare Docs][4])

So:

```ts
await sandbox.createBackup({
  dir: "/workspace/project",
  excludes: [
    "node_modules/.vite",
    "dist",
    ".git"
  ]
});
```

I would probably **not put `.git` in the global template backup**.

Instead:

```text
restore template
↓
initialize/attach app repo
↓
checkout vibeeasy/dev
```

That avoids every new app inheriting Git metadata from the golden image.

## Even better: version the backup by lockfile

Something like:

```text
template_version:
  source_sha
  pnpm_lock_hash
  backup_handle
```

When we update dependencies:

```text
pnpm-lock.yaml changed
↓
build new golden workspace
↓
pnpm install
↓
createBackup
↓
publish template-v8
```

New apps use `v8`.

Existing apps continue using whatever their Git repo says.

No global mutation.

## Startup could get very short

Normal fresh-app path:

```text
Create App
   ↓
GitHub repo provisioned
   ↓
new Sandbox
   ↓
restore golden backup
   ↓
attach/check out app repo
   ↓
pnpm dev
   ↓
port ready
```

Instead of:

```text
container boot
+ clone
+ package resolution
+ download hundreds of npm packages
+ install
+ start
```

And Cloudflare says restores use a mounted SquashFS/FUSE overlay rather than extracting the entire backup in production, which is why it can be substantially faster. ([Cloudflare Docs][5])

So yes: **one golden starter backup shared across all new VibeEasy apps is the right model.**

Then I'd layer per-app backups on top purely as a performance cache:

```text
GitHub                 = durable truth
global starter backup  = fast new-app bootstrap
per-app backup         = fast resume
Sandbox filesystem     = disposable active state
```

That gives us both fast startup and the clean durability model we've already designed.

[1]: https://developers.cloudflare.com/changelog/post/2026-02-23-sandbox-backup-restore-api/?utm_source=chatgpt.com "Backup and restore API for Sandbox SDK · Changelog"
[2]: https://developers.cloudflare.com/sandbox/concepts/backup-restore/?utm_source=chatgpt.com "Directory backups · Cloudflare Sandbox SDK docs"
[3]: https://developers.cloudflare.com/sandbox/configuration/dockerfile/?utm_source=chatgpt.com "Dockerfile reference · Cloudflare Sandbox SDK docs"
[4]: https://developers.cloudflare.com/sandbox/guides/backup-restore/?utm_source=chatgpt.com "Backup and restore · Cloudflare Sandbox SDK docs"
[5]: https://developers.cloudflare.com/sandbox/api/backups/?utm_source=chatgpt.com "Backups · Cloudflare Sandbox SDK docs"
