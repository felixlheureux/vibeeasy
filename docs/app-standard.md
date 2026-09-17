# Customer Application Standard

This document defines the architectural standards for customer applications deployed on VibeEasy.

---

## 1. Supported Runtime & Stack

The primary customer runtime target is **Cloudflare Workers for Platforms**:

| Concern | Recommended Standard |
|---|---|
| Server API | Hono (`hono`) running on Cloudflare Workers |
| Frontend | React + Vite |
| Database | Cloudflare D1 (SQLite) |
| ORM & Migrations | Drizzle ORM (`drizzle-orm`, `drizzle-kit`) |
| Asset Storage | Static assets bundled into artifact `assets/` |

Customer applications must be fully self-contained and bundle dependencies (using `esbuild` or `vite`).

---

## 2. Logical Resource Bindings

Customer manifests express **logical platform bindings**, never physical or provider-specific resource IDs:

```json
{
  "bindings": [
    {
      "name": "DB",
      "type": "d1",
      "logical_resource": "primary_database"
    }
  ]
}
```

- **`name`**: The environment property name exposed to the Worker (`c.env.DB` in Hono).
- **`type`**: The platform resource capability (`d1`, `r2`, `kv`).
- **`logical_resource`**: Logical name (e.g. `primary_database`). VibeEasy resolves this logical binding to the physical Cloudflare D1 database provisioned for the specific application environment.

---

## 3. Packaging Pipeline

To package an application for deployment:
1. Compile the server script to a single ES module at `dist/worker/index.js`.
2. Build the client frontend to `dist/assets/`.
3. Export Drizzle SQL migrations to `dist/migrations/`.
4. Generate `dist/manifest.json` with computed SHA-256 checksums for each migration file.
5. Create a tar.gz archive:
   ```bash
   tar -czf app.tar.gz -C dist manifest.json worker assets migrations
   ```

---

## 4. Health Check Invariant

Every customer worker must provide a `GET /health` route returning HTTP 200:
```typescript
app.get('/health', (c) => c.json({ status: 'healthy' }));
```
The VibeEasy deployment workflow probes this route during Phase 6 (`health_check`) before accepting and routing live traffic to the deployment.
