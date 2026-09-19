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

1. **No Bridge-Local Database**: The bridge does not maintain a secondary SQLite/Drizzle database.
   - GitHub is the source of truth for code.
   - Go / PostgreSQL owns durable product state, operations, and leases.
   - The bridge inspects actual runtime reality rather than maintaining a shadow state machine.
2. **Reality-Based Reconciliation**: When `ensure` is called:
   - Does `/workspace/app` have a Git repo? If no, clone or initialize it.
   - Is it on `vibeeasy/dev`? If no, checkout branch.
   - Does `package.json` exist and `node_modules` missing? If yes, `pnpm install`.
   - Is the dev server process running? If no, launch `pnpm dev --host 0.0.0.0 --port 5173`.
   - Return ready status, process ID, port, and head SHA.
3. **No HMR Interference**: Dev server runs natively on `0.0.0.0:5173`. Vite/Next/Hono detects file changes via Linux inotify and manages WebSockets. The bridge simply forwards traffic over `/s/:token/*`.
4. **Sacred Working Tree**: `/workspace/app` is a normal, standard Git working tree. No revision tarballs, no snapshot digests, no source manifests.
5. **Ambiguous Exec**: Shell commands run natively in the container. The bridge does not attempt to fake distributed exactly-once shell execution.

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
