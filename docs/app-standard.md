# VibeEasy Application Standard (v1)

This document defines the architectural standards, directory conventions, runtime requirements, and capability models for customer applications built and deployed on VibeEasy.

---

## 1. Core Architectural Philosophy

> **VibeEasy favors explicit, stable, low-magic application primitives because agents must be able to inspect, modify, debug, and recover applications deterministically.**

The framework deliberately prioritizes **narrow search spaces and operational predictability** over meta-framework complexity:
- **Explicit client/server boundary:** React is a pure client SPA; Hono is a pure HTTP worker API. There are no build-time compiler macros, no server functions split by bundlers, and no SSR hydration mismatches.
- **Narrow failure domains:** If a failure occurs, an agent immediately knows where to look:
  ```text
  UI rendering or navigation?  → src/routes/ or src/components/
  API contract or parameters?  → src/server/routes/ or src/shared/
  Core business logic?         → src/server/services/
  Database schema or queries?  → src/db/schema.ts
  Database migrations?         → migrations/
  Client-to-backend calls?     → src/api.ts
  ```
- **No SSR by default:** VibeEasy apps are predominantly internal tools, B2B SaaS, customer portals, dashboards, booking tools, and business workflows. A fast Vite SPA served from Cloudflare's edge asset network paired with an edge Hono API Worker is simpler, faster, and radically more robust than server-rendered React.

---

## 2. Supported Technology Stack (Standard v1)

| Layer | Technology | Purpose & Notes |
|---|---|---|
| **Language** | TypeScript | Strict typing across client, server, and schema |
| **Frontend** | React + Vite | SPA architecture; fast HMR in dev; static assets in prod |
| **Client Router**| TanStack Router | Type-safe, file-based routing (`src/routes/`) without meta-framework SSR |
| **Styling & UI** | Tailwind CSS + shadcn/ui | Predictable, composable utility styling and UI components |
| **Server Runtime**| Hono on Cloudflare Workers | Lightweight, explicit HTTP Worker runtime; zero-dependency WinterCG standard |
| **Server API** | Hono RPC + Zod | End-to-end type safety between client and server without code-gen |
| **Database ORM** | Drizzle ORM | Type-safe SQL queries, schema definitions, and migration generation |
| **Database** | Cloudflare D1 (SQLite) | Edge SQLite database provisioned per environment |
| **Platform SDK** | `@vibeeasy/sdk` | Logical resource bindings, platform events, and runtime helpers |
| **Testing** | Vitest | Fast unit and integration testing |
| **Package Mgr** | pnpm | Fast, deterministic dependency resolution |

### Explicit Non-Goals for Standard v1
- ✖ **No SSR or Hydration by default:** Eliminates hydration bugs and isomorphic runtime hazards.
- ✖ **No React Server Components (RSC):** Avoids multi-tier compilation and vendor lock-in.
- ✖ **No compiler-level server functions:** Client/server communication occurs via explicit, typed HTTP endpoints.
- ✖ **No monorepos:** No `apps/web`, `apps/api`, or `packages/shared`. Full-stack apps live in a unified directory.
- ✖ **No duplicated API schemas:** Hono routes export `AppType`, consumed directly by `hc<AppType>()`. Zod request validators may live in shared domain modules (`src/shared/`) when reused, but there must not be a second client-side copy of the API contract. Hono `AppType` remains authoritative for transport typing.

---

## 3. Canonical Project Structure

Customer applications follow a strict, unified full-stack layout:

```text
my-app/
├── src/
│   ├── routes/              # TanStack Router file-based UI pages
│   │   ├── __root.tsx       # Root layout, navigation, global providers
│   │   ├── index.tsx        # Home page route
│   │   └── notes.$id.tsx    # Dynamic parameter route
│   │
│   ├── components/          # Reusable React components (shadcn/ui, design system)
│   │
│   ├── server/              # Hono server application
│   │   ├── app.ts           # Root Hono instance (exports AppType)
│   │   ├── routes/          # API route modules (notes.ts, auth.ts)
│   │   │   ├── notes.ts
│   │   │   └── webhooks/    # External machine endpoints (e.g. stripe.ts)
│   │   └── services/        # Reusable domain business services
│   │
│   ├── db/                  # Database definitions
│   │   ├── schema.ts        # Drizzle schema definitions
│   │   └── index.ts         # D1 database client initialization
│   │
│   ├── shared/              # Shared Zod schemas, types, DTOs, and constants
│   ├── lib/                 # Client utilities (cn, formatting helpers)
│   └── api.ts               # Typed Hono RPC client (hc<AppType>('/api'))
│
├── migrations/              # Generated Drizzle SQL migrations
├── public/                  # Static assets (favicons, robots.txt)
├── tests/                   # Vitest unit and integration tests
├── vibeeasy.config.ts       # Platform metadata & logical resource bindings
├── drizzle.config.ts        # Drizzle Kit configuration
├── vite.config.ts           # Vite + TanStack Router configuration
├── tsconfig.json            # Path aliases (@/routes, @/server, @/db, etc.)
└── package.json
```

---

## 4. End-to-End Type Safety: Hono RPC

Client and server communicate via **Hono RPC**, guaranteeing end-to-end type safety without manual fetch glue:

### Server Endpoint (`src/server/routes/notes.ts`)
```typescript
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';

const createNoteSchema = z.object({
  title: z.string().min(1),
  content: z.string(),
});

export const notesRoutes = new Hono()
  .get('/', async (c) => {
    // Return typed note list from D1
    return c.json({ notes: [] });
  })
  .post('/', zValidator('json', createNoteSchema), async (c) => {
    const data = c.req.valid('json');
    return c.json({ id: 'note_123', ...data }, 201);
  });
```

### Server Root (`src/server/app.ts`)
```typescript
import { Hono } from 'hono';
import { notesRoutes } from './routes/notes';

// Mount modular sub-routers under the typed API router
const api = new Hono()
  .route('/notes', notesRoutes);

// AppType exports the API router for end-to-end type safety via Hono RPC
export type AppType = typeof api;

// Root Worker application
const app = new Hono()
  .get('/health', (c) => c.json({ status: 'healthy' }))
  .route('/api', api);

export default app;
```

> [!NOTE]
> **Post-Deployment Health Check Probe:**
> Immediately following script deployment, the VibeEasy engine probes the deployed worker URL with an HTTP GET request (sending `User-Agent: VibeEasy-HealthProbe/1.0`). Applications must return an HTTP 2xx status code within the timeout window to confirm cold-start and runtime readiness. If health checking fails, the deployment operation enters a failure state and rollback procedures engage.

### Client Typed Consumer (`src/api.ts` & `src/routes/index.tsx`)
```typescript
// src/api.ts
import { hc } from 'hono/client';
import type { AppType } from './server/app';

export const api = hc<AppType>('/api');

// src/routes/index.tsx
import { api } from '@/api';

async function loadNotes() {
  const res = await api.notes.$get();
  if (res.ok) {
    const data = await res.json(); // 100% typed response
    return data.notes;
  }
}
```

---

## 5. Logical Resource Bindings

Customer code expresses **logical platform requirements**, never physical or provider-specific resource IDs:

```typescript
// vibeeasy.config.ts
import { defineConfig } from '@vibeeasy/sdk';

export default defineConfig({
  appStandard: 1,
  templateVersion: 1,
  resources: {
    db: { type: 'd1', logicalResource: 'primary_database' },
    storage: { type: 'r2', logicalResource: 'user_uploads' },
  },
});
```

During deployment, the VibeEasy deployment engine translates these logical bindings into concrete Cloudflare Workers bindings (`c.env.DB`, `c.env.STORAGE`).

### Database Identity and Growth Path

Database configuration distinguishes three concepts:

| Concept | Meaning |
|---|---|
| Logical resource (`primary_database`) | Stable application requirement managed by VibeEasy |
| Engine (`sqlite`, future `postgres`) | SQL, schema, transaction, and migration semantics visible to the agent |
| Provider (D1, future managed PostgreSQL host) | Physical infrastructure and credentials managed by VibeEasy |

Standard v1 supports D1/SQLite. The existing `type: 'd1'` configuration remains the v1 format; this distinction does not introduce a new configuration schema or claim PostgreSQL support today.

Keep database initialization and schema in `src/db/`, queries in explicit server-side service modules, and engine-specific SQL in `migrations/`. Avoid scattering `env.DB.prepare(...)` throughout routes. Keep the client API independent of the database provider without inventing a universal query framework.

Managed PostgreSQL is a future growth path for applications whose requirements justify it. The agent must know the engine while provider identities and credentials remain hidden. Moving from SQLite to PostgreSQL may require schema/query changes, data conversion, validation, and a controlled cutover; it is not a configuration-only switch. Preview and checks must use the chosen engine's semantics when that support is implemented. Code rollback does not reverse data migration or reconcile writes made after cutover.

---

## 6. Modular Capability Addons

The standard starter is intentionally lean. Additional platform capabilities are layered on-demand via standard recipes:

| Capability | Implementation Pattern |
|---|---|
| **Authentication** | Better Auth mounted in `src/server/routes/auth.ts` with Drizzle D1 schema |
| **File Storage** | Cloudflare R2 binding via `@vibeeasy/sdk` |
| **Async Queues** | Cloudflare Queues consumer handling background tasks |
| **Stripe Payments** | Stripe webhook route in `src/server/routes/webhooks/stripe.ts` |
| **Email** | Transactional email sender via AWS SES or Resend binding |
| **Cron / Scheduled** | Scheduled event handler in `src/server/app.ts` (`export default { scheduled: ... }`) |

---

## 7. Two Symmetrical Workflows, One Standard

There are two primary entry points to create a VibeEasy app, both converging on the **exact same application standard**:

```text
Option A — Local-First
npx create-vibeeasy-app my-app
        ↓
local filesystem source tree
        ↓
agent or developer works locally
        ↓
push/import to VibeEasy Source Workspace
        ↓
build → artifact → deployment
```

```text
Option B — Remote-First
Create app in VibeEasy (MCP / Dashboard)
        ↓
VibeEasy initializes managed Source Workspace (src_)
        ↓
populated with canonical template as rev_001
        ↓
remote agent edits through MCP/API
        ↓
build → artifact → deployment
```

Both workflows consume the authoritative template in `packages/app-template`. Once created, the project source code is the sole source of truth.

---

## 8. Packaging Pipeline & Health Check Invariant

### Packaging Pipeline
The build pipeline compiles the application into an immutable artifact:
1. **Server Worker:** Bundles `src/server/app.ts` into a single ES module at `dist/worker/index.js`.
2. **Client Assets:** Builds the Vite SPA into `dist/assets/`.
3. **Database Migrations:** Exports Drizzle SQL migrations into `dist/migrations/`.
4. **Manifest Generation:** Produces `dist/manifest.json` containing entrypoints, logical bindings, and migration SHA-256 checksums.
5. **Archive Packaging:** Compresses `manifest.json`, `worker/`, `assets/`, and `migrations/` into a content-addressed `app.tar.gz`.

### Health Check Invariant
Every customer worker must expose a root `GET /health` route returning HTTP 200:
```typescript
app.get('/health', (c) => c.json({ status: 'healthy' }));
```
The deployment engine probes this route after the Worker update becomes live. In App Standard v1 this is post-deploy verification, not pre-activation gating.
