# Task 513 — Retire deployed preview resources and accept the retained product

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 512. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One integrated acceptance verdict with 3 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Prove complete hosted-preview retirement on the authorized development deployment.

## Why now / dependency

Local deletion alone does not remove the deployed Worker, route, certificate SAN, secret or old bootstrap consumers. This is the final removal gate before 453 resumes; it does not run the later workspace/autosave redesign. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/local-development.md; docs/platform-infrastructure.md; docs/resource-naming.md; docs/testing.md; docs/debugging.md; docs/doppler-bootstrap.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- 506–512 completion ledgers and final source/config/infrastructure candidate.
- scripts/deploy-platform.ts and scripts/infra.ts — supported development deployment/plan/apply.
- Exact development OpenTofu state/resource identity and generated Wrangler bindings — never commit secrets/plans/state.
- Current cloud native/auth/Project/source/Live fixture owners and 434's retained cleanup/host-deferral evidence.

**Known-good pattern:** Reuse existing development rollout, provider identity inspection, source backup integrity and fixture-owned cleanup. This acceptance task routes defects to narrow owners instead of implementing another recovery framework.

## Engineering-quality gate and proof obligations

- Candidate → one coherent final Worker/dashboard/image/template/config set → local HEAD is not serving identity.
- Source ownership → old bootstrap/sourceRef consumers and live unsaved compute → verified exact durable source before removing dependencies; no broad reset.
- Provider/TLS → exact Worker/DNS/routes/secret/certificate ownership → bounded destructive set and active retained-domain TLS.
- Lost outcomes → inspect actual deployed version/state/provider object → never blindly repeat certificate or Worker mutations.
- Proof → stale endpoint absence plus retained real local/source/Live journey → local mocks and DNS NXDOMAIN alone are insufficient.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Execute only after 506–512 and 452 complete. Scope is the existing development environment and exact preview-owned resources; production configuration is prepared but no production apply/delete is authorized. No new paid service or upgrade.
- Preserve current Project/source/DB/deployment state. Inventory old immutable bootstrap consumers; preserve their exact source using existing supported durability before removing old refs. A failed preservation blocks that destructive action. No Project-wide reset, destructive recovery, forged saved revision or automatic source rewriting.
- Use one coordinated rollout. Do not deploy intermediate missing-client/server/schema/image/template combinations or resurrect legacy routes for mixed-version support. Existing stale clients fail normally and can reload.
- For shared TLS replacement, establish and verify retained apex/Live certificate coverage before deleting the old shared pack. Preserve Auth/API/dashboard Custom Domains, Live DNS/route, production routing KV, candidate workers and auth root.
- Remove the deployed preview Worker (including direct workers.dev/custom-domain/route access), exact preview DNS/routes, dead service bindings/config/secret entries and obsolete shared certificate preview SAN through their real owners. No Terraform state-only deletion, disabled Worker, dummy endpoint or orphan resource as completion.
- Current human/agent workflow must use confirmed Live review with optional local server/Chromium. Test fixture publication is explicit; visiting the dashboard cannot publish or wake compute.
- Preserve 434's named-host image-consumption deferral and unresolved earlier cleanup. This task certifies removal; it cannot convert that separate evidence into a pass.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Integrated development rollout, exact resource retirement and acceptance only. No broad implementation, performance campaign, customer incident replay, new preview/staging service or 492/489 reset. Inventory a shared/unowned object and stop its deletion rather than expanding scope.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Revalidate 511's pinned provider/TLS/deletion findings immediately before execution, including current ownership and active certificate coverage. Inspect current deployment/delete commands and secret-store ownership without printing values. Dated source research is not proof of live provider state.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Freeze candidate and review exact preservation/retirement inventory

**Deliverable / implementation:** Confirm fresh deterministic evidence, matched generated configs and old sourceRef consumers. Record provider IDs privately with ownership, action and retained dependencies. Preserve exact source first; plan shared TLS and Worker/DNS/secret deletion. Verify production is excluded.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** A reviewed destructive set and verified source/retained-service prerequisites are required before apply; unknown ownership or failed preservation blocks the affected action. Fix a red boundary before the next milestone.

### Milestone 2 — Roll out and retire exact owned resources

**Deliverable / implementation:** Use the supported development release path and staged TLS/resource sequence. Observe replacement certificate Active before old pack removal. Remove old Worker/direct ingress/route/DNS/secret bindings and inspect state after any ambiguous result.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Record actual Worker/image/template/catalog/config versions and exact provider deletion/absence receipts; never infer absence from one failed browser request. Fix a red boundary before the next milestone.

### Milestone 3 — Accept retained behavior and clean fixtures

**Deliverable / implementation:** Run disposable synthetic Project creation, source read/edit/checkpoint/download, optional native App login/interaction/image and confirmed Live release review. Check stale preview REST/host/upgrade requests have no runtime effect; verify Auth/API/dashboard/Live health and previous-release continuity. Complete fixture cleanup and final repository/provider residue inventory.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** No preview residue, source loss, retained-service outage, unexplained skipped proof or unresolved task-owned resource can be hidden under a completion checkbox. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Source cannot be confirmed durable before dependency retirement | Block that action, expose exact cause/owner; never delete or overwrite source. |
| Certificate replacement is not Active | Keep existing coverage; inspect rather than remove/retry blindly. |
| Deploy/delete response lost | Inspect exact version/resource/state before deciding next action. |
| Some preview resource is still reachable or configured | Gate remains incomplete; route to exact owner, no inactive-resource exception. |
| Required provider access is unavailable | Report blocked/remaining proof honestly; local green is not hosted retirement. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
# Then the exact retained focused cloud/native/Live selectors from 512 under the documented development test target.
~~~

Before each costly run record candidate, question, narrower proof gap, owned fixtures and cleanup. Reuse exact matching evidence without repeating full suites after every edit. Verify actual selectors and discovery. Record local/native/hosted/host-consumption results separately and no global resource sweeps.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] One identified development candidate contains all removal children and required fresh deterministic evidence.
- [ ] Exact affected Project source is preserved and no unrelated data/production resource is changed.
- [ ] Preview Worker/routes/DNS/secret/bindings and old shared preview certificate coverage are fully retired with provider receipts.
- [ ] Auth/API/dashboard and Live routing/TLS/previous release remain functional and independently owned.
- [ ] Stale preview requests cannot issue credentials, forward app traffic, wake compute or reach another Project.
- [ ] Actual native App/auth/image, source/checkpoint/download and confirmed Live review work on matching artifacts.
- [ ] Repository/config/catalog/docs residue inventory is clean, fixtures are settled, and distinct unrun 434 obligations remain explicit.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Retained evidence from retired preview-only instructions

Task 512 deletes obsolete feature instructions, not provider state. The historical
namespace cutover observed certificate `26696690-7312-45a1-8615-73f0dcec3fd2` Active
for `vibeeasy.dev` and `*.preview.vibeeasy.dev` (Google/TXT/90 days). Its reviewed
cutover replaced broad first-level wildcard routing with dedicated proxied AAAA
`100::` and `*.preview.vibeeasy.dev/*`, preserving exact Auth/API/dashboard domains.
This historical identity is inspection context, never current deletion authority;
511's staged plan and fresh exact ownership inventory remain authoritative.
That run's two-Project HTTP/HMR proof passed; its dashboard check failed at a stale
expectation, emitted cleanup, and remaining dashboard acceptance was explicitly
deferred to the later integrated owner. The aggregate command failed, not passed.
Historical native/image failures, named-host deferral and private-DO cleanup remain
in 428/434 and the pre-415 ownership record; none is erased or relabeled by 512.
