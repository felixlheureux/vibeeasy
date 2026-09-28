# Task 140 — Development Preview Custom-Domain Routing

**Priority:** P0

## Task-size gate

One dominant outcome:

> Move development/test Project preview origins off unsupported nested `workers.dev` hostnames and onto the owned `vibeeasy.dev` Cloudflare zone with correct wildcard DNS, Worker routing, certificate coverage, typed configuration, and real HTTPS/HMR acceptance.

This task owns the **development preview edge/routing infrastructure only**. It does not own workspace persistence, browser screenshot behavior, or production preview naming.

## Why this task exists

Real cloud acceptance repeatedly proved that the current development preview hostname is not a supported public wildcard origin:

```text
project-<payload>.sandbox-dev.vibeeasy.workers.dev
```

Chromium fails TLS with:

```text
ERR_SSL_VERSION_OR_CIPHER_MISMATCH
```

This is not a workspace/Sandbox reconstruction failure. Git recovery has already reached a healthy dev server before this edge failure.

Cloudflare's current Sandbox documentation states:

```text
- `.workers.dev` does not support the wildcard-subdomain model required by public Sandbox preview URLs;
- public preview URLs should use a custom domain with wildcard DNS + Worker routing;
- if the Worker/preview base is itself a subdomain, preview hosts are a deeper wildcard;
- Universal SSL covers only the apex + one subdomain level;
- a hostname such as `*.sandbox-dev.vibeeasy.dev` therefore needs explicit deeper-subdomain certificate coverage;
- Advanced Certificate Manager supports explicit multi-level wildcard coverage;
- Total TLS is another option when enabled for an eligible full-setup zone.
```

Official references to re-check immediately before implementation:

```text
https://developers.cloudflare.com/sandbox/guides/preview-urls-custom-domain/
https://developers.cloudflare.com/sandbox/concepts/preview-urls/
https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/
https://developers.cloudflare.com/ssl/edge-certificates/additional-options/total-tls/
https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/
https://developers.cloudflare.com/ssl/troubleshooting/version-cipher-mismatch/
```

## Human/environment prerequisite

The `vibeeasy.dev` zone is now available in the Cloudflare account used for development.

Before applying infrastructure, verify:

```text
zone status = Active
zone belongs to the same Cloudflare account used by development `api-dev`
exact Zone ID is known
DNS authority/nameservers are active
Advanced Certificate Manager is available if `advanced_pack` remains the selected certificate mode
```

**STOP AND ASK THE HUMAN** if the exact Zone ID or account ownership cannot be established. Do not guess a Zone ID, use another account, move DNS authority, or switch certificate products silently.

## Locked environment naming

Development/test preview base:

```text
sandbox-dev.vibeeasy.dev
```

Canonical Project preview shape:

```text
<project-host>.sandbox-dev.vibeeasy.dev
```

Required certificate wildcard:

```text
*.sandbox-dev.vibeeasy.dev
```

Reserved hostname:

```text
sandbox.vibeeasy.dev
```

`sandbox.vibeeasy.dev` is reserved and must **not** be consumed by this development task.

Do not change current production preview configuration in this task. Production naming is independently owned by production environment configuration.

### Why `sandbox-dev.vibeeasy.dev` instead of `sandbox.dev.vibeeasy.dev`

Use the existing `*-dev` service naming convention (`api-dev`, `auth-dev`, `sandbox-dev`) and avoid adding another DNS label unnecessarily.

```text
preferred:
project-x.sandbox-dev.vibeeasy.dev

avoid:
project-x.sandbox.dev.vibeeasy.dev
```

Both require explicit wildcard certificate coverage, but the first is simpler, shorter, and consistent with the rest of the development environment.

## Existing implementation to reuse

The repository already contains the correct infrastructure shape in `infra/modules/cloudflare-platform`:

```text
proxied wildcard DNS record
base preview DNS record
wildcard Worker route
base Worker route
Advanced Certificate Manager certificate pack
optional Total TLS mode
```

Reuse that module. Do not create a second DNS/certificate implementation.

Existing intended resources should become:

```text
DNS:
  sandbox-dev.vibeeasy.dev
  *.sandbox-dev.vibeeasy.dev

Worker routes:
  sandbox-dev.vibeeasy.dev/*        → api-dev
  *.sandbox-dev.vibeeasy.dev/*      → api-dev

Advanced certificate hosts:
  vibeeasy.dev
  sandbox-dev.vibeeasy.dev
  *.sandbox-dev.vibeeasy.dev
```

The existing RFC 5737 placeholder origin IP may remain for proxied DNS if current Cloudflare guidance/provider behavior still supports it.

## Configuration ownership

Do not fix this through one-off CLI `TF_VAR_*` exports.

The development/test preview routing coordinates must have typed canonical ownership in `@vibeeasy/config`, then be projected to OpenTofu through `buildTofuChildEnv()`.

At minimum the environment model must own equivalents of:

```text
sandboxHostname = sandbox-dev.vibeeasy.dev
preview routing enabled = true
preview zone ID = exact vibeeasy.dev Zone ID
preview domain = vibeeasy.dev
preview subdomain = sandbox-dev
```

Use repository naming conventions and avoid duplicating derivable values unnecessarily. If `previewDomain` / `previewSubdomain` can be safely derived from one canonical hostname with deterministic validation, prefer that over storing inconsistent duplicates.

Development and `test` must point at the same deployed development preview origin.

Do not put the zone ID in a secret projection; it is a provider coordinate, not a credential.

`buildTofuChildEnv()` must project the reviewed values required by the development environment root, for example:

```text
TF_VAR_cloudflare_zone_id
TF_VAR_enable_preview_routing
TF_VAR_domain
TF_VAR_preview_subdomain
```

Do not allow arbitrary ambient `TF_VAR_*` variables through the sanitizer.

## Scope

Expected to change:

```text
packages/config/src/environments.ts
packages/config/src/load-node.ts
packages/config tests
infra/environments/development/main.tf
infra/environments/development/variables.tf
infra/modules/cloudflare-platform/** only if current provider/docs require a narrow correction
apps/platform generated Wrangler/config expectations if hostname projection changes
docs/configuration.md
docs/platform-infrastructure.md
docs/local-development.md
tests/cloud preview/HMR routing acceptance
```

May change:

```text
apps/platform/src/ide/preview-token.ts
contracts preview-host helpers
```

**only if** the current canonical host builder cannot produce the required `project-host.sandbox-dev.vibeeasy.dev` mapping. Do not redesign token/cookie semantics if the current builder already supports the new base host.

Do not change:

```text
workspace Git hydration/checkpoint semantics
Task-135 persistence cleanup
Sandbox backup/restore
Browser session/screenshot APIs
production preview hostname
generated-app deployment domain (`appsDomain`)
```

## Implementation playbook

### Milestone 1 — Canonical development coordinates

1. Re-check official Cloudflare custom-domain/TLS docs and pinned provider version.
2. Verify `vibeeasy.dev` is Active in the development account.
3. Obtain the exact Zone ID from the human/current Cloudflare environment.
4. Set development/test `sandboxHostname` to:

```text
sandbox-dev.vibeeasy.dev
```

5. Add the minimum typed config necessary to enable the existing preview-routing infrastructure.
6. Extend `buildTofuChildEnv()` to project only those reviewed coordinates.
7. Add config tests proving:
   - development/test use `sandbox-dev.vibeeasy.dev`;
   - reserved `sandbox.vibeeasy.dev` is not selected for development;
   - preview routing projection is enabled only for the intended environment;
   - no arbitrary `TF_VAR_*` passthrough is introduced.

Focused validation:

```bash
corepack pnpm config:scan
corepack pnpm check:architecture
```

### Milestone 2 — Plan/apply DNS, routes, certificate

The development OpenTofu plan should create/own the existing module resources with `preview_subdomain = sandbox-dev`:

```text
proxied A sandbox-dev.vibeeasy.dev
proxied A *.sandbox-dev.vibeeasy.dev
Worker route sandbox-dev.vibeeasy.dev/* → api-dev
Worker route *.sandbox-dev.vibeeasy.dev/* → api-dev
Advanced certificate covering *.sandbox-dev.vibeeasy.dev
```

Use the repository commands:

```bash
corepack pnpm infra:plan development
```

Review the plan before apply. The plan must not unexpectedly replace unrelated Neon, Worker, namespace, or DNS resources.

Then:

```bash
corepack pnpm infra:apply development
```

If provider credentials, Zone ID, or Advanced Certificate Manager entitlement are missing, **stop and report the exact prerequisite**. Do not substitute a different certificate mode or manually create unmanaged dashboard resources merely to get a green test.

After apply, wait until the wildcard certificate is actually Active. A successful OpenTofu apply is not enough to claim TLS readiness.

Useful provider evidence:

```text
DNS records proxied
Worker routes present
certificate status Active
certificate SAN includes *.sandbox-dev.vibeeasy.dev
```

### Milestone 3 — Deploy application config and prove the real route

Deploy the Platform Worker using the canonical deployer:

```bash
corepack pnpm deploy:development -- --platform-only
```

Then verify a **real canonical Project hostname**, not just the base host.

Required route/TLS proof:

```text
projects.create → workspace.ensure
→ returned preview URL hostname ends with .sandbox-dev.vibeeasy.dev
→ HTTPS handshake succeeds
→ bootstrap/token flow reaches the Project preview
→ cleaned browser URL stays on the same Project origin
→ `/`, Vite client/assets and SPA route work
→ HMR WebSocket uses the same Project origin
→ malformed/sibling hosts fail closed
```

Use the existing preview/HMR cloud acceptance rather than inventing a provider-only shortcut:

```bash
corepack pnpm test:cloud \
  tests/cloud/preview-hmr.cloud.test.ts
```

If the exact cloud filename changed, use the canonical current equivalent and record it.

After this passes, rerun Task 74's focused real Browser Run loop.

## Certificate choice

Default/locked choice for this task:

```text
Advanced Certificate Manager advanced certificate pack
```

Reason:

```text
- repository already models it;
- explicit SAN/wildcard ownership is deterministic;
- `*.sandbox-dev.vibeeasy.dev` is deeper than Universal SSL coverage;
- it avoids changing hostname architecture again.
```

Do not switch to Total TLS simply because it is automatic unless current provider evidence makes the explicit advanced pack impossible or a human intentionally changes the design. If that happens, update this task with the reason and verify the exact hostname certificate issued.

## Bad fixes explicitly prohibited

Do not:

```text
- keep nested Project previews under `vibeeasy.workers.dev`;
- use `sandbox.vibeeasy.dev` for development;
- use `sandbox.dev.vibeeasy.dev` without an explicit human architecture change;
- disable Chromium/TLS verification;
- accept HTTP instead of HTTPS;
- route all `*.vibeeasy.dev` traffic to `api-dev` when only preview hosts need routing;
- create per-Project DNS records/certificates;
- create per-Project Workers;
- use a shared preview hostname that removes Project origin isolation;
- bypass the signed token/cookie bootstrap flow;
- manually create dashboard DNS/cert resources while leaving OpenTofu unaware;
- hard-code provider Zone IDs in random scripts/tests;
- treat a healthy `sandbox-dev.vibeeasy.dev` base response as proof wildcard Project TLS works;
- count an OpenTofu apply as acceptance before certificate activation.
```

## Failure classification

Classify failures before editing code:

```text
DNS does not resolve
→ DNS/OpenTofu/provider ownership

TLS ERR_SSL_VERSION_OR_CIPHER_MISMATCH
→ certificate coverage/status/proxy mode

404/host rejected after valid TLS
→ Worker route or canonical host parsing

401/403/bootstrap loop
→ preview token/cookie binding

HTTP/assets work but HMR fails
→ Worker WebSocket proxy / Vite HMR config

only Browser Run fails while Chromium/public route works
→ Task 74 / Browser Run provider path
```

Do not cross these boundaries without evidence.

## Tests

Deterministic:

```bash
corepack pnpm config:scan
corepack pnpm check:architecture
corepack pnpm check
```

Infrastructure:

```bash
corepack pnpm infra:plan development
corepack pnpm infra:apply development
```

Deploy:

```bash
corepack pnpm deploy:development -- --platform-only
```

Real cloud:

```bash
corepack pnpm test:cloud \
  tests/cloud/preview-hmr.cloud.test.ts
```

Then Task 74 owns the Browser Run acceptance.

## Acceptance criteria

- [ ] development/test canonical preview base is exactly `sandbox-dev.vibeeasy.dev`;
- [ ] `sandbox.vibeeasy.dev` remains untouched/reserved by this task;
- [ ] preview routing coordinates have one typed config owner and are projected through the sanitized OpenTofu environment;
- [ ] `vibeeasy.dev` Zone ID/account ownership is verified, never guessed;
- [ ] OpenTofu owns proxied base + wildcard DNS and the narrow base + wildcard Worker routes;
- [ ] an Active certificate covers `*.sandbox-dev.vibeeasy.dev`;
- [ ] real generated Project preview URL uses `.sandbox-dev.vibeeasy.dev` and completes TLS successfully;
- [ ] signed bootstrap/cookie flow remains fail-closed and origin-isolated;
- [ ] real HTTP/assets/SPA/HMR acceptance passes on the custom domain;
- [ ] malformed/sibling preview hosts fail closed;
- [ ] `corepack pnpm check` is green;
- [ ] no workspace-persistence code changes are introduced.

## Completion report

Report exactly:

```text
Cloudflare research revalidated:
Zone/account proof:
Canonical development hostname:
Typed config changes:
OpenTofu plan summary:
Applied DNS/routes:
Certificate type + SAN + Active evidence:
Platform deployment:
Real Project preview hostname:
HTTPS/bootstrap proof:
HTTP/assets/HMR proof:
Fail-closed host proof:
Deterministic tests:
Cloud tests:
Human prerequisites encountered:
Deviations:
Follow-up unblocked:
```
