# Unified platform Worker decision

The platform Worker owns REST, MCP, Better Auth, PostgreSQL through Hyperdrive, GitHub integration, Sandbox development, preview proxying, and deployment workflows. It exports the Cloudflare Sandbox Durable Object class and uses `getSandbox()` directly. The production dispatch Worker remains separate and has no Neon, GitHub, MCP, or Sandbox binding.

```text
agent / console → apps/platform → Hono / MCP / Auth
                           ├── Hyperdrive → PostgreSQL
                           ├── GitHub App
                           ├── Deploy Workflow
                           └── getSandbox() → Sandbox DO → container

production traffic → apps/dispatch → Workers for Platforms
```

The platform service checks app access through `AppsService` before selecting a Sandbox instance. Workspace hydration, pnpm install, development process control, file operations, and checkpointing are internal modules. Git traffic from the container still passes through the Worker outbound handler, which checks the exact allowed repository and adds a repository-scoped installation token. Preview routes use signed, expiring tokens.

The bridge HTTP API, service bearer secret, bridge client package, bridge-specific OpenAPI contract, and control-plane-to-bridge network hop are outside the new architecture. `apps/sandbox-bridge` and Go remain temporarily for the existing migration baseline and generated Go contract. Delete both when the unified Worker passes the real cloud golden development loop and no migration check needs them. The local Worker bundle and PostgreSQL tests do not establish that cloud parity.

Production dispatch is a separate `apps/dispatch` Worker. For a public app ID `app_<26 canonical Crockford characters>`, its initial production host is `app_<26 characters>.<apps domain>` and its Workers for Platforms script name is `project-<26 characters>`. `packages/protocol` owns this mapping for both the future deployment workflow and dispatch. Dispatch rejects hosts outside the configured apps domain and app ID format. Its Wrangler config generator requires `VIBEEASY_DISPATCH_NAMESPACE` and `VIBEEASY_APPS_DOMAIN` in deployment mode; the namespace comes from the OpenTofu output. The app domain needs DNS routing to the dispatch Worker before a live production fixture can pass.

OpenTofu continues to own long-lived Neon, Hyperdrive, and dispatch namespace infrastructure. Runtime app repositories, Sandbox instances, and future customer resources use provider APIs. The platform Worker is deployed through Wrangler, not OpenTofu.
