# Task 511 — Remove preview deployment and infrastructure declarations

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 510. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Remove preview-only deployment/configuration resources while preserving shared domain and Live TLS ownership.

## Why now / dependency

The infrastructure flag enable_preview_routing currently also controls Auth/API/dashboard Custom Domains and the certificate pack includes the Live wildcard. A blind flag/resource deletion would break retained services. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/platform-infrastructure.md; docs/resource-naming.md; docs/configuration.md; docs/local-development.md; docs/doppler-bootstrap.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- packages/config/src/{contract,environments,policy}.ts and config projections/tests — preview coordinates, secret and quotas.
- apps/preview/; apps/{platform,control-panel}/scripts/wrangler-config.ts; worker type/config outputs — preview deployment unit and consumers.
- scripts/{deploy-platform,infra}.ts, root/package task graph and local launchers — exact deployment/config ownership.
- infra/modules/cloudflare-platform/{main,variables,outputs}.tf and tests/preview_routing.tftest.hcl.
- infra/environments/{development,production}/{main,variables,outputs}.tf — remove feature declarations in both roots; apply only authorized development in 513.

**Known-good pattern:** Reuse EnvironmentConfig/CONFIG_CONTRACT projection, OpenTofu-owned domains/DNS/TLS and Wrangler-owned Worker deployment. Retain resource addresses where semantics/identity are unchanged.

## Engineering-quality gate and proof obligations

- Shared ownership → application_namespaces certificate and auth/platform/dashboard domains → plan must retain their identities/coverage and Live route/KV/Dispatch.
- Secret → SANDBOX_ACCESS_SECRET actual consumers → remove preview-only projection/Doppler requirement, never confuse it with VIBEEASY_APP_AUTH_ROOT_SECRET.
- Declarative authority → exact state addresses/provider IDs and generated config → no resource abandonment via state removal and no broad destroy.
- Compatibility → all environment schemas/local/test/deploy projections → delete retired keys/destinations/aliases rather than accept-and-ignore.
- Environment boundaries → development rollout only in 513; production declarations may change without applying production.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete apps/preview, its package/task graph/importers, Wrangler generation/deployment/smoke targets, bindings, private-preview domain/prefix/secret inputs, viewer frame-src and preview-only native budgets after last callers are gone.
- Remove enable_preview_routing completely. Give retained Custom Domains and TLS their correct existing independent ownership condition; do not keep a renamed preview toggle or silently disable the shared resources.
- Delete only preview DNS/Worker routes and preview-only outputs. Preserve Auth/API/dashboard domain identities and Live wildcard DNS/route/Dispatch/KV.
- Shared advanced TLS must retain apex/Live coverage. Removing a preview SAN may require a new certificate pack: new retained-domain coverage must be observed Active before the old shared pack is removed. create_before_destroy alone is insufficient. Prepare exact staged steps and stable identity/state mapping; no permanent duplicate certificate architecture.
- Preserve unrelated secret validation, query redaction, CSP/auth isolation and production-only build origins. Remove 'preview' environment aliases only when they are obsolete feature compatibility, not by blind text replacement of legitimate provider terminology.
- No cloud apply/deletion or secret rotation in this local implementation child; 513 owns execution and final no-residue proof.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

One removal of environment/deployment projection, with exact infrastructure plan. Shared service changes are limited to decoupling the old flag and preserving identity. Re-run sizing if this needs multiple independent provider changes; split before implementation. Do not reset databases, delete Projects or touch unrelated provider resources.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Inspect pinned OpenTofu and Cloudflare provider schema/lockfile. Check https://developers.cloudflare.com/ssl/reference/certificate-rotation/ and https://opentofu.org/docs/language/meta-arguments/lifecycle/ for replacement/deletion semantics; verify actual provider plan/API behavior rather than assuming creation equals active coverage. Inspect Wrangler Worker deletion and service-binding ownership before 513's runbook.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Remove feature configuration and deployment unit

**Deliverable / implementation:** Delete preview schema/projections, app package and deployment/local-launch targets; refresh generated types/lockfile/task graph through normal tooling. Audit secret names and every environment/test projection, keeping retained domains and auth root.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run config/architecture/generator checks with no preview keys and validate retained services' generated config. Fix a red boundary before the next milestone.

### Milestone 2 — Separate shared infrastructure and prepare exact retirement

**Deliverable / implementation:** Refactor only the shared enable condition, remove preview resources/outputs and plan shared TLS replacement with Active verification. Keep unchanged resource addresses where possible and produce a reviewable exact add/change/destroy inventory for development.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run formatting/backend-free validate and focused infrastructure tests. Inspect planned resource set; no plan may delete Auth/API/dashboard/Live routes or their required active TLS. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Removing the old flag would remove retained domains/TLS | Fix ownership before apply; fail validation/plan review. |
| Replacement certificate is pending/failed | Keep old active Live coverage; do not proceed to deletion. |
| Provider deletion response is lost | 513 inspects exact resource identity/state before another mutation. |
| A secret/config key still has a retained consumer | Resolve that consumer explicitly; no accept-and-ignore compatibility key. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/config test
corepack pnpm config:scan
corepack pnpm check:architecture
corepack pnpm exec vitest run --config vitest.root.config.ts tests/config/project-sandbox-generation.test.ts
~~~

Record actual backend-free OpenTofu init/validate/test commands and pinned provider availability. A parsed generated config or local plan is not deployed deletion. Inspect final lockfile/task graph and direct Worker access paths, not only DNS.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] No preview app/package/deployment target/config key/secret projection or viewer-specific CSP remains.
- [ ] Preview DNS/routes/outputs are absent from final declarations without a feature flag or alias.
- [ ] Auth/API/dashboard domains and Live DNS/Dispatch/KV/TLS retain correct independent ownership.
- [ ] The exact development retirement/TLS replacement plan preserves active coverage and names every provider object/owner.
- [ ] Config/infrastructure/fresh deterministic checks and active docs are current; actual apply/delete is assigned to 513.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Predecessor handoff from509

apps/preview/src/index.ts is now a plain404 retiring entrypoint with no forwarding/bindings use; its deployed/config ownership is removed here before the coherent513 rollout. Remove its direct route-absence case/import from apps/platform/src/routing.test.ts when deleting the deployable. Platform rejects all old preview hosts itself; do not restore a fallback/proxy. Preview coordinates/secrets/projections remain here for complete destination cleanup; preserve the App auth root.

Root tests/project-ingress.test.ts also imports the retiring deployment entrypoint;509 migrated its canonical-forwarding assertion to no-forwarding/no-redirect/no-cookie refusal for all6 old/malformed hosts and upgrades. Delete that exclusive file with apps/preview here; Platform routing refusal tests remain authoritative.
