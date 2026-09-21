# Task 10 — Archive Legacy Docs and Validate IaC in CI

## Goal

Finish separating historical migration material from active documentation and add non-mutating OpenTofu validation to CI.

The authoritative documentation map, current app standard, documentation-impact rules, and `docs:check` already exist. Preserve them.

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

Also move the superseded implementation-decision note:

```text
docs/unified-platform-worker.md
```

to an appropriate file under `docs/archive/`.

Then remove both historical paths from the active `docs/` root.

Do not create a separate `docs/status.md`. Current implementation status belongs in `tasks/README.md`, CI results, and tests; duplicating it in another manually maintained status file would create a new drift source.

### Verify active documentation

Run `corepack pnpm docs:check` and ensure active docs do not depend on archived migration material.

Do not rewrite `docs/app-standard.md` back to the older aspirational TanStack/Tailwind/shadcn/SDK design. The active v1 standard intentionally follows the starter that actually exists.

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

- historical Go/Sandbox Bridge migration instructions are preserved only as archive/history
- active docs contain no links to the archived migration files
- `corepack pnpm docs:check` passes
- CI checks IaC formatting/validation
- CI never provisions infrastructure

## Verification

Run:

```bash
corepack pnpm docs:check
corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
tofu fmt -check -recursive infra
```

Run the same `tofu init -backend=false` / `tofu validate` pattern documented by the repo for affected environment roots.

## Non-goals

- No runtime deployment.
- No OpenTofu apply.
- No customer app feature additions.
- No new manually maintained status document.
