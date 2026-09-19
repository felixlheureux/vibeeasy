# packages/sandbox-bridge — Agent Operating Contract

This document is the authoritative engineering contract for coding agents working on `packages/sandbox-bridge`.

It defines the architecture, invariants, and API boundaries of the VibeEasy **Sandbox Bridge**.

If any code, comment, or test in this package conflicts with this document, this document is authoritative.

---

# 1. Product Context & Revised Boundary

The Sandbox Bridge is the **thin adapter** between the VibeEasy Go control plane and Cloudflare Sandbox.

```text
Go/Postgres
    apps
    repositories
    durable operations & leases
    deployment state
    authorization
    GitHub metadata

GitHub
    authoritative durable source

Bridge
    auth
    validation (Zod / OpenAPI)
    Cloudflare Sandbox adapter
    secure sandbox proxy

Cloudflare Sandbox
    filesystem (/workspace/app)
    Git checkout (vibeeasy/dev)
    shell & package manager
    processes (pnpm dev)
    HMR
```

### Architectural Flow

```text
VibeEasy Go Control Plane
          │
  authenticated HTTP
          │
          ▼
┌─────────────────────────┐
│  Sandbox Bridge Worker  │  (Hono router, OpenAPI, Bearer auth)
└───────────┬─────────────┘
            │
      Sandbox SDK 1.0
            │
            ▼
┌─────────────────────────┐
│  Cloudflare Sandbox DO  │  (Cloudflare container lifecycle)
└───────────┬─────────────┘
            │
            ▼
     Linux Container
            │
     /workspace/app
            │
    Git Working Tree
            │
           Git
            │
            ▼
   GitHub (vibeeasy/dev)
```

---

# 2. Key Architectural Invariants

1. **No Bridge-Local Database & Stateless Worker**:
   - The bridge does not maintain a secondary SQLite database or in-memory isolate state machines.
   - GitHub is the source of truth for code; PostgreSQL owns durable control-plane state.
   - Inspect actual Cloudflare Sandbox reality via `sandbox.listProcesses()` on every request.
2. **Exact Process Matching**:
   - The standard dev server is identified strictly by:
     - `state == "running"`
     - `cwd == "/workspace/app"`
     - `command == ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"]`
   - Never use substring matching or `command.includes("dev")`.
3. **Transparent Cold-Container Recovery via Dedicated Hydration**:
   - Cloudflare containers are disposable.
   - `hydrate(spec)` ensures `/workspace/app` is cloned from `vibeeasy/dev` if cold or replaced.
   - Read/write/exec operations require workspace hydration, but **do not require dev server health** (allowing agents to debug and repair broken applications).
   - `ensure(spec)` guarantees both workspace hydration AND running dev server on port 5173.
4. **Observation-Only Logs & Inspect**:
   - `Logs` and `Inspect` strictly observe existing container state. They never wake, recreate, or hydrate a container.
   - If the dev process is not running, return `{ process_id: null, stdout: "", stderr: "", truncated: false, status: "not_running" }`.
5. **Outbound Git Credential Injection**:
   - The Worker acts as the outbound credential handler for `github.com`.
   - Credentials are never stored in `/workspace/app`, `.git/config`, or container process environment variables.
6. **Sacred Working Tree & Strict Checkpoint**:
   - `/workspace/app` is a normal, standard Git working tree.
   - `checkpoint` verifies `status --porcelain`, runs `add -A`, `commit`, `push origin HEAD:vibeeasy/dev`, and `rev-parse HEAD`.
   - Every step must exit with code 0. Never fabricate success or return fake commit SHAs.
   - Uncheckpointed Sandbox edits are ephemeral; if compute is replaced before checkpoint, uncommitted edits are lost.
7. **All Commands Use Argv**:
   - Wire contract and execution use `argv: string[]`. No shell string splitting (`split(" ")`).
   - Short commands check exit code.
8. **Path Containment for Raw Filesystem APIs**:
   - File endpoints (`/file`, `/files`) operate on raw bytes directly via `sandbox.readFile`, `sandbox.writeFile`, and `sandbox.listFiles`.
   - All paths are strictly validated and contained under `/workspace/app`.
9. **Fail-Closed Security**:
   - Missing `API_SECRET` in production yields HTTP 500 configuration failure (bypassed only if `LOCAL_DEV_AUTH_BYPASS === "true"`).
   - Signed sandbox URLs (`/s/:token/*`) encode `v1.workspace_id.expires_at.nonce.hmac`. Expired or tampered tokens return 404.
10. **No Public Stop / Reset**:
    - Compute lifecycle is managed by Cloudflare. Public agent tools do not expose stop/reset. Internal `destroy` is reserved for lifecycle testing.

---

# 3. Package Layout

```text
packages/sandbox-bridge/

src/
├── index.ts
├── http/
│   ├── app.ts
│   ├── auth.ts
│   ├── schemas.ts
│   ├── errors.ts
│   └── openapi.ts
│
├── sandbox/
│   ├── runtime.ts
│   ├── workspace.ts
│   ├── processes.ts
│   ├── git.ts
│   └── proxy.ts
│
└── platform/
    ├── tokens.ts
    └── logging.ts

test/
├── unit/
└── integration/

Dockerfile
vitest.config.ts
wrangler.jsonc
tsconfig.json
package.json
```

---

# 4. Tooling & Dependencies

### Runtime Dependencies
- `@cloudflare/sandbox` (pinned)
- `hono`
- `zod`
- `@hono/zod-openapi`

### Development Dependencies
- `@cloudflare/vitest-plugin`
- `vitest`
- `typescript`
- `wrangler`

### Standard Commands
```bash
pnpm wrangler types
pnpm typecheck
pnpm test
pnpm dev
pnpm deploy
```
