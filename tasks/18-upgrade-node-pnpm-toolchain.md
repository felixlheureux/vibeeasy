# Task 18 — Upgrade Node and pnpm Toolchain

**Priority: P1 — execute immediately after Task 03**

## Goal

Move VibeEasy onto the current supported toolchain baseline while the project is still young, before more CI, Sandbox, starter, deployment, and release work accumulates around older versions.

Standardize on:

- the current Node.js **LTS** line, presently Node 24, using the latest stable patch available when this task is implemented
- the current stable **pnpm major**, presently pnpm 12, using the latest stable release available when this task is implemented

Re-check the official Node.js and pnpm release information immediately before editing. Do not blindly preserve a stale patch version from this task text.

Do not use Node Current merely because its version number is higher. The repository baseline is Node LTS.

## Why now

VibeEasy is still a new project. Upgrade the toolchain while compatibility fallout is cheap rather than carrying an older runtime/package-manager baseline into beta and migrating after more product code depends on it.

Task 03 is already in progress, so do not interrupt or re-scope it. Execute this task immediately after Task 03 and before Task 04.

This is a deliberate toolchain migration, not a general dependency-refresh sweep.

## Required changes

Inspect every repository location that declares, installs, assumes, or documents Node/pnpm versions. Update all real consumers consistently rather than changing only root `package.json`.

At minimum inspect and update as applicable:

```text
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
.node-version / .nvmrc / mise/asdf config if present
GitHub Actions / CI configuration
Dockerfiles / Sandbox image definitions
Wrangler/build scripts
scripts/**
templates/starter/**
docs/local-development.md
AGENTS.md
README.md when it states the toolchain
```

Do not add multiple competing version-manager files without a concrete reason. Prefer one simple repository-level Node version hint in addition to `package.json` engine/package-manager metadata when useful for local tooling.

## Root package contract

Pin pnpm explicitly with Corepack metadata:

```json
"packageManager": "pnpm@<exact stable 12.x version>"
```

Add or update the Node engine contract:

```json
"engines": {
  "node": "24.x"
}
```

Use the exact pnpm release selected by this task rather than `latest`.

Continue using `corepack pnpm ...` in CI and agent instructions where reproducibility matters. Plain local `pnpm` is acceptable when Corepack is enabled and resolves the repository-pinned package manager.

## pnpm 10 → 12 migration review

Do not assume the migration is complete merely because install succeeds.

Review pnpm 11/12 breaking changes relevant to this repository, especially:

- Node runtime requirements
- lockfile format/version changes
- workspace/config behavior
- lifecycle/build-script trust and approval behavior
- `pnpm-workspace.yaml` settings
- Corepack/package-manager resolution

Regenerate/update `pnpm-lock.yaml` intentionally with the selected pnpm version.

Do not opportunistically upgrade unrelated dependencies unless required for Node 24/pnpm 12 compatibility. Keep compatibility fixes narrow and explain each required dependency change.

## Runtime consistency

The following environments must agree on the supported Node/pnpm baseline wherever they actually execute repository tooling:

```text
local development
CI
platform build/test tooling
Sandbox/build images where Node is installed by VibeEasy
canonical starter development/build workflow
```

Do not confuse the Cloudflare Worker runtime compatibility date/API with the local/build Node runtime. Only change Worker compatibility settings when this migration actually requires it.

## Starter impact

If `templates/starter` declares its own `packageManager`, Node engine, Docker/runtime version, or generated toolchain metadata, update it consistently.

Do not introduce a starter-level pin that conflicts with the repository contract unless customer applications intentionally require a distinct runtime and that distinction is documented.

## CI / Corepack

Ensure CI enables/uses Corepack correctly for the pinned pnpm release and does not separately install a conflicting global pnpm version.

CI must prove the selected Node LTS + pnpm combination rather than inheriting arbitrary runner versions.

## Tests and verification

At minimum verify with the selected Node 24.x + pnpm 12.x versions:

```bash
node --version
corepack pnpm --version
corepack pnpm install --frozen-lockfile
corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
```

Also run focused Sandbox/image/build checks affected by any version declarations changed in this task.

If CI images/workflows changed, verify they resolve the same Node/pnpm versions rather than only validating workflow syntax.

Record the exact versions used in the completion report.

## Documentation impact

Update `AGENTS.md` and `docs/local-development.md` to reflect the implemented toolchain baseline. Update other active docs only if they currently state a conflicting runtime/package-manager contract.

Do not document the upgrade as complete until the repository and validation actually use the new versions.

## Non-goals

- No Node Current adoption while it is not LTS.
- No unrelated dependency modernization sweep.
- No package-manager change away from pnpm.
- No removal of Corepack-based reproducibility.
- No Worker runtime/provider migration.
