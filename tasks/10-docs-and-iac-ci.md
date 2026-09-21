# Task 10 — Documentation Cleanup and IaC CI Validation

## Goal

Make active docs describe the current TypeScript/Cloudflare platform and add non-mutating OpenTofu validation to CI.

No product runtime behavior should change in this task.

## Documentation changes

### Archive migration history

Move the historical contents of:

```text
docs/rebuild-progress.md
```

to:

```text
docs/archive/typescript-rebuild-2026-09.md
```

Then remove the active `docs/rebuild-progress.md` path.

### Add current status

Create `docs/status.md` containing only current information:

- working functionality
- not implemented functionality
- known blockers/risks
- next milestone
- last real cloud acceptance result/date

Do not carry stale Go/bridge migration instructions into this file.

### Rewrite app standard to reality

Update `docs/app-standard.md` so the authoritative v1 standard matches the actual canonical starter currently supported.

Current baseline should describe only what actually exists, centered on:

```text
TypeScript
React + Vite
Hono
Cloudflare Workers
D1 + Drizzle
pnpm
```

Remove active-contract claims about dependencies/features the starter does not yet contain, such as TanStack Router, Tailwind, shadcn/ui, `@vibeeasy/sdk`, or `vibeeasy.config.ts`, unless the starter has genuinely adopted them before this task runs.

Preserve future aspirations in a design/roadmap discussion if useful, not in the active v1 contract.

### Update cross-links

Make `README.md`, `docs/architecture.md`, and `AGENTS.md` links point to active docs rather than the archived migration log where appropriate.

## CI changes

Add OpenTofu check-only validation.

At minimum:

```text
tofu fmt -check -recursive infra
```

Validate each environment root without applying resources.

Use a stable/pinned OpenTofu setup mechanism in GitHub Actions.

Never run `tofu apply` in ordinary CI.

Do not require real Cloudflare or Neon credentials merely to validate static IaC configuration if the provider tooling supports offline schema validation after init.

## Acceptance criteria

- active docs contain no stale Go/Sandbox Bridge architecture instructions
- app standard matches the starter that exists
- migration history is preserved but clearly archived
- CI checks IaC formatting/validation
- CI never provisions infrastructure

## Verification

Run:

```bash
corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
tofu fmt -check -recursive infra
```

Run the same `tofu init -backend=false` / `tofu validate` pattern documented by the repo for affected environment roots.

## Non-goals

- No runtime deployment.
- No OpenTofu apply.
- No customer app feature additions.
