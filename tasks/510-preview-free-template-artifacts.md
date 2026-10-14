# Task 510 — Publish template artifacts without dashboard preview integration

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 509. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Make every supported bundled template free of dashboard-preview integration.

## Why now / dependency

Deleting platform ingress leaves working-app-bridge plugins and embedded copies in immutable template JSON unless authoring, packaging and catalog identities are reconciled together. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/app-standard.md; docs/configuration.md; docs/architecture.md; docs/testing.md; docs/project-vocabulary.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- templates/{app,basic,game}/working-app-bridge.ts and vite.config.ts — development-only dashboard postMessage plugins.
- templates/website/astro.config.mjs and relevant layouts — inspect rather than assume every template has a bridge.
- apps/platform/src/projects/templates/{registry,registry.test}.ts and bundled JSON artifacts — exact bytes/hash/source reference, including app-v1-retained.
- apps/platform/src/projects/creation-catalog.ts; packages/db/src/schema/templates.ts; current template seed/publication migrations.
- apps/platform/src/sandbox/{workspace,processes}.ts — VIBEEASY_DASHBOARD_ORIGIN injection after last bridge consumer.

**Known-good pattern:** Reuse deterministic immutable artifact generation and source-ref/hash verification, current template registry tests and authoritative catalog publication. Preserve customer source as data.

## Engineering-quality gate and proof obligations

- Artifact truth → descriptor bytes/hash/initial Git identity and catalog reference → exact regenerated bundle, not authoring-only edits.
- Lifecycle → inventory all old selected sourceRef consumers before removal; runtime restore must never silently substitute a new template for an old exact selection.
- Trust → preview-only dashboard injection disappears; app auth, public build origin and secret exclusion remain.
- Testing → meaningful template behavior and production build remain; preview-message assertions are retired with the deleted feature.
- Version identities are not a feature flag or legacy fallback; final registry contains only supported preview-free payloads.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete all platform-owned dashboard bridge modules, imports, virtual modules, message markers and environment injection. Preserve framework-owned HMR for local development.
- Use 507's fixed runtime origin and remove the now-obsolete hosted-preview auth-origin/proxy branch from App authoring and its actual artifact together. Retain local auth and real server/client behavior; no requirement that agent checks use the dashboard.
- Recompute immutable source references/checksums/initial identity through existing reproducible machinery. Never change bytes under an existing content hash or pretend a retained descriptor was unchanged.
- Final platform registry/catalog must not ship app-v1-retained or other preview-bearing fallback payloads/readers. Publication must be coordinated with 513's exact consumer inventory; do not auto-rewrite live customer files or source backups.
- Existing saved customer source/revision bytes are user data, not a platform compatibility implementation to purge. For an affected Project still relying solely on a retired bootstrap descriptor, preserve its exact selected bytes through the existing durable-source path before retiring that reference. If preservation is impossible, report the concrete blocked retirement; do not drop the Project, forge a checkpoint or keep a silent legacy reader.
- No project-wide or environment-wide reset is authorized here. Earlier reset permission remains scoped to 492/489; immutable publication/data handling must not borrow it implicitly.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Template authoring/immutable payloads, catalog publication metadata and last bridge injection callers. No redesign of templates, customer source rewrite, unrelated dependency upgrade or removal of local HMR. If catalog/source preservation needs independent implementation, split a narrow task before coding rather than adding a generic importer.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Verify current repository artifact-generation and PostgreSQL publication semantics; upstream research is needed only if the pinned bundler integration changes. Use Vite/Astro official APIs for plugin removal, not a speculative framework upgrade.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Remove bridge authoring and package exact replacements

**Deliverable / implementation:** Audit App/Basic/Game/Website and acceptance payloads. Delete preview plugins and dashboard injection; simplify App origin admission to fixed local development and separate HTTPS-only Live, then regenerate deterministic descriptors and verify decoded bytes. Keep preview-independent source/public-URL/DB conventions.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run affected template behavior/build and registry integrity tests; prove no bundled preview bridge or credential material remains. Fix a red boundary before the next milestone.

### Milestone 2 — Reconcile catalog publication and old-reference disposition

**Deliverable / implementation:** Prepare one exact new catalog/seed migration using existing owners, with current old-ref consumer inventory and the 513 preservation prerequisite. Remove retained descriptor branches from the final registry; document source identity transitions without aliases.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Verify fresh creation selects exact new bytes, invalid/missing references fail closed and saved-source restore uses its exact stored bytes; exercise real DB constraints where catalog semantics change. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Old bootstrap reference still has a real consumer | Preserve exact source before cutover; do not silently repoint or delete data. |
| Hash/descriptor/initial Git identity mismatch | Fail integrity/publication; no authoring-directory fallback. |
| Template has no bridge | Leave unrelated source unchanged and record it in inventory. |
| Saved customer source contains old generated bridge text | Preserve revision bytes; no runtime compatibility path or destructive history purge. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit src/projects/templates/registry.test.ts
corepack pnpm test:starter:live-d1
~~~

Use the actual App/Basic/Game/Website script selectors discovered from their package.json files. The root starter command is supporting production/template proof, not a substitute for all changed template fixtures. 513 owns matched publication/source preservation; no runtime rollout from this child.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] All supported authoring and bundled template bytes are free of hosted-preview bridge code/injection.
- [ ] Exact artifact identity/hash/catalog mappings are consistent and reproducible.
- [ ] No preview-bearing retained artifact fallback remains in the final registry.
- [ ] Fresh creation, exact saved-source restore and local authenticated app behavior retain meaningful proof.
- [ ] Existing Project source is preserved or retirement remains explicitly blocked; checks/docs and 513 publication handoff are complete.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.
