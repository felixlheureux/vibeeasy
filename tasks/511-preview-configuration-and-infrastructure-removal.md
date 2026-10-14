# Task 511 — Remove preview deployment and infrastructure declarations

**Status:** Completed locally, 2026-10-14. Hosted rollout/retirement remains with 513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 510. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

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

- [x] No preview app/package/deployment target/config key/secret projection or viewer-specific CSP remains.
- [x] Preview DNS/routes/outputs are absent from final declarations without a feature flag or alias.
- [x] Auth/API/dashboard domains and Live DNS/Dispatch/KV/TLS retain correct independent ownership.
- [x] The exact development retirement/TLS replacement plan preserves active coverage and names every provider object/owner.
- [x] Config/infrastructure/fresh deterministic checks and active docs are current; actual apply/delete is assigned to 513.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Predecessor handoff from509

apps/preview/src/index.ts is now a plain404 retiring entrypoint with no forwarding/bindings use; its deployed/config ownership is removed here before the coherent513 rollout. Remove its direct route-absence case/import from apps/platform/src/routing.test.ts when deleting the deployable. Platform rejects all old preview hosts itself; do not restore a fallback/proxy. Preview coordinates/secrets/projections remain here for complete destination cleanup; preserve the App auth root.

Root tests/project-ingress.test.ts also imports the retiring deployment entrypoint;509 migrated its canonical-forwarding assertion to no-forwarding/no-redirect/no-cookie refusal for all6 old/malformed hosts and upgrades. Delete that exclusive file with apps/preview here; Platform routing refusal tests remain authoritative.

## Development retirement plan for 513

**Prepared locally on 2026-10-14; not executed.** Task 513 must re-read the exact development state and provider objects immediately before mutation. The read-only state inventory below identifies ownership; cached state status is not fresh provider/TLS proof. Production is excluded.

All addresses below are under `module.cloudflare_platform.`:

| Disposition | Resource address suffix | Observed state identity / purpose |
| --- | --- | --- |
| Delete | `cloudflare_dns_record.preview_wildcard[0]` | `8b2e80b4f77d51412d4798d593a8820d`, `*.preview.vibeeasy.dev` |
| Delete | `cloudflare_workers_route.preview_wildcard[0]` | `f902542ca776410486b44ae95254dcfc`, `*.preview.vibeeasy.dev/*` → `sandbox-dev` |
| Replace in stages | `cloudflare_certificate_pack.application_namespaces[0]` | `6fd5b869-699c-4674-b000-79e65b585d85`, state Active; apex + preview + Live wildcard |
| Preserve | `cloudflare_workers_custom_domain.auth[0]` | `3ad2f4804ccb905526c9bd57b30c09b453d09e37`, `auth-dev.vibeeasy.dev` → `auth-dev` |
| Preserve | `cloudflare_workers_custom_domain.platform[0]` | `60fa364aaa890428db0f7cf692807cf5b8d25d67`, `api-dev.vibeeasy.dev` → `api-dev` |
| Preserve | `cloudflare_workers_custom_domain.dashboard[0]` | `c6b1fd2a51bdc070100d46da770513ed67ad33b0`, `dash.vibeeasy.dev` → `dash-dev` |
| Preserve | `cloudflare_dns_record.apps_wildcard[0]` | `d4305838f658e6cfa766d0b8e033f617`, `*.apps.vibeeasy.dev` |
| Preserve | `cloudflare_workers_route.apps_wildcard[0]` | `fd212fb785184714859627d2ee01d5f6`, `*.apps.vibeeasy.dev/*` → `vibeeasy-dispatch` |
| Preserve | `cloudflare_workers_for_platforms_dispatch_namespace.production[0]` | `vibeeasy-development` |
| Preserve | `cloudflare_workers_kv_namespace.production_routes` | `fe7a26342a6341ae94bf1e824ba7b3e6`, `production-routes-dev` |
| Preserve | `cloudflare_workers_kv_namespace.oauth` | `99f161a0c3964ee5a7aa96a411805203`, `oauth-dev` |

Wrangler, rather than OpenTofu, owns the exact `sandbox-dev` Worker/service, versions and its `workers.dev`/version access paths. Task 513 must inspect its deployed identity, routes, incoming service bindings and settings before deleting that one service. No replacement ingress is published. The retained Auth/Platform/dashboard/Dispatch Workers, their namespace/bindings, Project runtimes/source/D1, snapshot/source/state buckets and business state are outside this deletion inventory.

### Staged TLS replacement and stable final address

The final `application_namespaces[0]` declaration covers only `vibeeasy.dev` and `*.apps.vibeeasy.dev`. Its exact-host postcondition rejects the old superset coverage; `prevent_destroy` rejects destructive replacement. Pinned provider 5.23.0 suppresses a host diff when all planned hosts already exist in the state set (`ModifyPlan`); otherwise the schema requests replacement. It has no Active wait. Do not remove the guard to force a one-apply rotation.

1. In Task 513's isolated development staging checkout, add a **temporary** `cloudflare_certificate_pack.application_namespaces_retiring` resource inside the existing module. Copy the exact old pack's attributes (Google, TXT, 90 days, branding false, apex + both wildcards), with `prevent_destroy = true`. Keep the final declaration at `application_namespaces[0]`. No provider object is abandoned or imported under an assumed name.
2. Back up the exact state privately, verify the old ID above against the provider, then move its tracked identity under the state lock:

   The existing infra launcher does not expose a `state` action. Use the same `buildTofuChildEnv` projection and native `tofu -chdir=infra/environments/development state mv` with these exact arguments:

   ```text
   module.cloudflare_platform.cloudflare_certificate_pack.application_namespaces[0]
   module.cloudflare_platform.cloudflare_certificate_pack.application_namespaces_retiring
   ```

   This is a tracked address move, never `state rm`. Inspect both addresses afterward; a lost response requires state inspection before another move. The temporary declaration retains the old provider object; final ownership converges back to the original indexed address.
3. Generate a saved **targeted create-only** plan for `module.cloudflare_platform.cloudflare_certificate_pack.application_namespaces[0]`. Admit exactly one new advanced pack with apex + Live wildcard. The old pack, domains and Live routes must have no deletion/change. Inspect quotas/entitlement/DCV before apply. Apply the exact reviewed plan only during 513. An uncertain create response requires exact provider/state inspection; do not order another pack blindly.
4. Read the new ID from tracked state and poll the exact certificate-pack GET endpoint until provider status is `active`, verifying its apex/Live hosts and certificate evidence. Prove actual TLS and retained Auth/API/dashboard/Live behavior. Pending/failed/unavailable status means **keep the old pack** and stop deletion. A provider creation receipt or `create_before_destroy` is not readiness.
5. Publish the coherent preview-free candidate from 506–512 through the retained deployment launcher. Recheck all incoming service bindings before deletion. Review/apply the exact preview DNS/route removal plan with the old pack still declared. No Auth/API/dashboard domain, Live DNS/route, Dispatch/KV or Project artifact deletion is admitted.
6. Only after replacement Active/TLS proof, remove the temporary old-pack declaration and review its exact deletion plan. Admit only the recorded old pack ID for certificate destruction; preserve the final pack at the original address. Apply during 513. Reinspect replacement status/TLS after deletion (Cloudflare can briefly re-evaluate edge deployment). Remove the staging-only file; final configuration must contain one retained-domain pack and no moved/import blocks or staging aliases.
7. Delete only `sandbox-dev` via the pinned Wrangler `delete --name sandbox-dev` command with the verified development account, after reviewing service dependencies. **Do not use `--force`** or approve a dependent-service breakage prompt. Lost deletion responses require exact service GET/list inspection before any repeat. Verify Worker/service/version access absence as well as DNS/route absence. Secret sync does not remove old hosted secrets: inspect and remove only the retired `SANDBOX_ACCESS_SECRET` from the exact Platform Worker and applicable development Doppler configs under 513's authority; preserve `VIBEEASY_APP_AUTH_ROOT_SECRET`. No rotation or production secret mutation belongs here.
8. Inspect a fresh full development plan and provider inventory. Require no preview objects, no temporary pack/address, one Active retained-domain pack, unchanged domain/Live/namespace/KV IDs, and no unrelated drift. Complete 513's retained product acceptance before closing rollout. Keep bounded sanitized receipts; remove private plan/state copies and staging files safely.

Expected final resource delta: **one new certificate pack, one superseded certificate pack deletion, two preview routing deletions, one Wrangler-owned service retirement**. Retained domains, Live DNS/route, namespace and KV are unchanged. No production apply. Live-routing input pass-through corrects a root omission to match existing tracked resources; it must never create a duplicate or delete the recorded resources. Any unexpected action returns to inventory review before apply.

Research checked before implementation: [Cloudflare ACM rotation](https://developers.cloudflare.com/ssl/reference/certificate-rotation/) requires Active before deletion; [pinned provider schema](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.23.0/internal/services/certificate_pack/schema.go) requests replacement but [its ModifyPlan implementation](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.23.0/internal/services/certificate_pack/resource.go#L288) suppresses subset removals, and lacks the current docs' wait option; [OpenTofu lifecycle](https://opentofu.org/docs/language/meta-arguments/lifecycle/) supplies ordering/deletion protection, not provider readiness. [Wrangler delete](https://developers.cloudflare.com/workers/wrangler/commands/#delete) and the installed 4.147.0 `src/delete.ts` implementation retain dependency checks; `--force` can break other Workers. [Service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) are caller-owned configuration and require inspection before service retirement. Actual cloud rotation/deletion remains unrun.

## Local validation preparation / debugging record

Candidate: base `ef1bb5b6b1e6c92819f6d9bfb65ddae646561a88` plus this task's worktree diff. No serving revision changed. Authoritative path: CONFIG_CONTRACT/EnvironmentConfig → existing Wrangler/OpenTofu projections; OpenTofu owns shared domains/TLS/Live routing, Wrangler owns Worker publication. This is one coupled feature-declaration retirement, despite its many projection/test/doc consumers; no additional product/domain outcome is admitted.

First focused failures were stale missing-preview-secret and Doppler assertions, then a generator expectation dereferencing absent local `secrets`, and one retained browser script's accidentally removed local environment variable. Corrections preserve optional retained-secret validation and retained script behavior. First failure of the isolated plan was an extraneous Neon lock entry, followed by sandbox restrictions on provider process sockets; use the module's exact lock and native process access. No cloud mutations or provider retries were used.

Hypothesis before the exact-state plan: changing certificate hosts would request replacement. Falsified: pinned provider `ModifyPlan` retained the three-host state set and reported no certificate change. Exact-host postcondition now rejects that state, demonstrated with the real pinned provider, inert token and `-refresh=false`. A mock override of configured `hosts` cannot prove this behavior (OpenTofu ignores configuration overrides); the attempted case was removed, preserving the five valid infrastructure cases and the actual isolated-state evidence. Staged local state mapping subsequently planned one new certificate, two preview routing deletions and no changes to the old pack or retained domains/Live/namespace/KV. These are non-applying plans, not cloud readiness/deletion evidence.

Before full acceptance: question is whether the clean preview-free declaration candidate preserves every deterministic retained boundary. New evidence is passing config/generator/dashboard/routing checks, backend-free infrastructure validation and reviewed exact-state plans. Narrow checks cannot establish the required complete repository acceptance. Target is the local repository and existing deterministic DB/workerd/native fixtures; no cloud deployment/reset is authorized. Run one fresh `corepack pnpm check` with normal prerequisites, preserve first failures, settle owned fixture processes and remove only task-owned scratch state/plans/logs afterward. Hosted rollout, resource deletion, fresh provider Active/TLS and native/host acceptance remain with 513/434.


## Completion report

Implemented:
- Deleted `apps/preview`, its pnpm importer, deploy target, Biome/task consumers and two exclusive ingress-test owners. Deleted preview environment fields, contract keys/destination, obsolete environment alias, Doppler requirement and Worker/build/test projections. Regenerated Platform/dashboard Worker types. Dashboard asset CSP now uses `frame-src 'none'` through its existing shared owner.
- Removed preview DNS/routes/outputs and `enable_preview_routing` from both roots and the shared module. Retained domain/certificate indexed addresses; development+zone owns shared domains/TLS. Passed the existing Live inputs through the development root. Added exact certificate coverage/deletion guards and the staged retirement inventory above.

Engineering evidence:
- authoritative path reused: `EnvironmentConfig`, `CONFIG_CONTRACT`, `buildPlatformSecretProjection`, `buildTofuChildEnv`, existing Wrangler generators/deploy launcher and OpenTofu resource owners; no parallel config path.
- invariants/atomicity/concurrency model: no runtime/business mutation changed; no cloud apply/delete/rotation. Shared serving identities retain addresses, exact old pack stays tracked until replacement Active verification, state moves use native locking, and unknown outcomes require inspection in 513.
- config/constant ownership: deleted retired inputs rather than adding aliases/toggles. Preserved App-auth root validation, optional production credentials, Sentry, query redaction, production build origins, Dispatch/KV and local execution/Chromium/source capabilities. No new product budget or environment knob.
- applicable contract/frontend/developer rules and proof: browser-safe public configuration remains copy-only; no secret projection to browser/Auth/infra/Dispatch; existing schema/projection tests, generated-config assertions and Worker CSP/refusal cases prove the retained boundaries. No form/query/UI behavior changed. Optional App-auth validation's positive/negative cases remain green.
- shortcuts explicitly avoided: no provider upgrade, force deletion, state removal, blanket cleanup, disabled preview Worker, feature flag, compatibility schema, destructive Project/source reset or production rollout. Offline lockfile regeneration was checked, then incidental serialization/reordering was minimized to the removed importer; dependency versions are unchanged.

Research:
- Local OpenTofu 1.13.0, repository constraint >=1.10.0, CI pin 1.12.6; Cloudflare provider 5.23.0, Neon 0.18.0; installed Platform Wrangler 4.147.0. Official/pinned sources and lifecycle consequences are linked in the runbook. Provider `ModifyPlan` suppresses host-subset removal, observed in an isolated exact-state plan; exact-host postcondition now prevents silently retaining the preview SAN. No unsupported Active-wait field is used.

Tests:
- Candidate: base `ef1bb5b6b1e6c92819f6d9bfb65ddae646561a88` plus this diff; no commit/deployment claimed.
- `corepack pnpm --filter @vibeeasy/config test`: 9 files / 39 cases passed; `config:scan`, `check:architecture`, `docs:check` passed.
- `corepack pnpm exec vitest run --config vitest.root.config.ts tests/config/project-sandbox-generation.test.ts`: 1 case passed across local/types/deploy projections, rerun after scratch cleanup.
- `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/worker.test.ts`: 60 cases passed; Platform `src/routing.test.ts`: 18 cases passed. Both affected typechecks and normal Worker-type generation passed.
- `tofu fmt -check -recursive infra`; module `init -backend=false -lockfile=readonly`, `validate`, `test`; both roots `init -backend=false -input=false -lockfile=readonly` and `validate`: passed. Five discovered routing cases passed again on the final formatted declarations.
- Isolated selected-state `tofu plan -refresh=false -input=false`: exact-host guard rejects the old three-host pack. Staged plan: +1 certificate / -2 preview routing objects, with all retained objects and old pack no-op. Targeted certificate plan: exactly +1, no deletions. All temporary state/plans were removed; these were never applied and did not refresh provider resources.
- Fresh `corepack pnpm check`: **32/32 tasks successful, 0 cached, 4m3.634s**. Included Platform unit 636, integration 513, Worker 97 + App-auth 13, CLI Worker 8; dashboard 360; root 357 cases, plus retained templates/Auth/Dispatch/DB/build/static tiers. CI remains `workflow_dispatch` only; no push/hosted-run claim.
- Assertion ledger: retired stub's one Platform case and six root cases disappear with the executable; Platform's 18 host/refusal/health cases retain no-forwarding/no-redirect/no-cookie/no-compute proof. Old exclusive infrastructure preview assertions retire; retained domains/TLS/Live/pending-certificate assertions move to `live_routing.tftest.hcl`, with missing-zone and separate-production admission cases. Credential leak canaries remain intentional negative tests. Two cloud fixture host inputs are explicit historical test constants pending 512, without a retained environment field/alias.

Failure/recovery evidence:
- Pending TLS blocks Live DNS/routes in focused infrastructure tests. Pinned provider subset suppression is diagnosed and rejected in the real local provider plan. Staged plans preserve old TLS/domains/Live identities. No cloud lost-response or Active/readiness claim: 513 owns those exact checks. First focused failure causes and corrections are retained above.

Provider/cloud/AX evidence:
- Development OpenTofu state was read only; exact nonsecret identities are recorded above. No provider resources were created/deleted, no Worker deployed, no secret rotated. Mock-provider tests prove declarations, not Cloudflare readiness. Actual development apply/delete/TLS and retained-product proof belong to 513; named-host/native acceptance remains with 434. No visible UI change required a new AX/visual acceptance.

Docs impact:
- Updated configuration, infrastructure, naming, Doppler/local-development owners, infrastructure/repository overviews, docs ownership map and root deployable architecture. Remaining exclusive fixtures and broad workflow guidance retire in 512, rather than expanding this task. Final declarations and planned cloud retirement are distinguished explicitly.

Deviations from task:
- Corrected the development root's omitted existing Live inputs to preserve the recorded resources. Added exact-host postcondition after the pinned provider contradicted a simple schema-only replacement assumption. Local ignored Platform dotenv's retired signing-key assignment was removed to prevent Wrangler reintroducing it into generated types; unrelated local secrets were preserved. No scope expansion or acceptance waiver.

Follow-ups intentionally not done:
- 512's mixed cloud fixture/guidance migration; 513's exact staged development rollout, Worker/DNS/route/secret/old-certificate retirement, refreshed inventory and no-residue/provider/product acceptance. Production apply, future workspace/autosave changes and separate host/image proof are excluded.

Debug residues: removed. Task-owned isolated state/plan copies, helper scripts and logs were deleted after preserving bounded evidence here; no temporary probes, overrides or test bypasses remain. Existing local tooling caches/configuration and unrelated work were preserved. No task-owned cloud resources or unresolved operations remain.
