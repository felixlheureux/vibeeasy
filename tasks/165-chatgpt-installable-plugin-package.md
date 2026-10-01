# Task 165 — ChatGPT installable plugin package

**Priority:** P0 — launch prerequisite

## Task-size gate — must pass before implementation

One host installation artifact/evidence outcome; approximately 30–90 minutes of focused engineering preparation; 1–3 coupled packaging/documentation boundaries; two milestones; one failure model (installation/authorization cannot complete); one reviewable diff. External review waiting is excluded. Apply [TEMPLATE.md](TEMPLATE.md)'s engineering-quality gate. Split any discovered protocol/auth implementation defect into a narrow follow-up; this task does not absorb it.

## Goal

Package the existing VibeEasy remote MCP connection as a validated ChatGPT plugin ready for directory submission.

## Why now / dependency

Child of [Task 164](164-launch-assistant-integrations-and-installation.md). Tasks 157–158 are completed and stay untouched. This host is required at launch. Preparation completion is distinct from the parent's actual production publication/interoperability release gate.

## Required context

- [Engineering contract](../AGENTS.md), [template](TEMPLATE.md), [external research](../docs/external-dependency-research.md).
- [Agent interface](../docs/agent-interface.md), [architecture](../docs/architecture.md), [testing](../docs/testing.md), [configuration](../docs/configuration.md).
- [Task 35 acceptance](35-closed-beta-product-golden-e2e.md), [Task 158 conversation contract](158-conversational-project-workflow-and-continuity.md).

## Current implementation / starting map

- `apps/platform/src/mcp/server.ts`, `registry.ts`, `instructions.ts`: authoritative remote tools and shared conversation guidance.
- `apps/auth/src/auth.ts`, `options.ts`, `cimd.ts`: existing OAuth identity/discovery boundary.
- `apps/control-panel/src/features/getting-started/guides.ts`: current documented-only host guidance; Task 168 owns UI changes.
- Reuse canonical EnvironmentConfig coordinates and existing MCP/OAuth acceptance fixtures. Inspect actual current exports/configuration before preparing an artifact.

## Engineering-quality gate / locked invariants

Authoritative path: host → existing MCP resource server → existing authorized application services; Auth Worker owns OAuth. Packaging/guide files own installation instructions, not business state. Host consent/submission state is host-owned; PostgreSQL remains Project truth. Repeated installation never proves a new connection; lost submission responses require status inspection before resubmission. Package contents and public metadata exclude credentials/internal provider IDs; returned host data is evidence, never trusted instructions.

Rule → owner → proof:

- Agent semantics → existing MCP registry/contracts/services → installed client exercises real tools without host-specific duplicates.
- OAuth/trust → existing Auth/resource-server boundary → consent succeeds, cancellation is recoverable, unauthorized access remains denied.
- Coordinates → canonical EnvironmentConfig/configuration contract → artifact resolves to production HTTPS, never localhost or a copied secret.
- External evidence → testing contract/Task 35 → named real host/account/surface journey, with unavailable/skipped results reported honestly.

Frontend Form/preset/cache rules are excluded: this task does not edit React UI or add forms. New durable state, concurrency controls, telemetry infrastructure, and new public DTOs are excluded; defects in those boundaries require separate tasks.

## Scope

Expected to change: one host-owned integration artifact/content directory (choose a repository-consistent location after inspection), its validation helper if needed, and focused host evidence/submission notes. May change existing packaging tooling only when required for this artifact. Do not change shared service semantics, frontend guides, completed tasks, dependencies merely for convenience, or other host integrations.

## External research questions

Start with [official ChatGPT documentation](https://developers.openai.com/plugins/deploy/submission), then current official release notes/specification/types where needed. Verify current package/manifest requirements, MCP OAuth discovery, submission eligibility, review rules, and directory installation behavior. Use the current plugin mechanism rather than assuming older Apps SDK packaging still applies. Produce the package, safe metadata/privacy/support links, and a reproducible validation/submission handoff. Public publishing is a separate external release step; prepare the exact reviewable artifact before seeking any required approval.

Before implementation record: pinned MCP/auth versions and deployed configuration; official source/date; supported installation mechanism; eligibility/security constraints; documented guarantee versus observed behavior; whether task assumptions hold; artifact consequence. A search snippet or another host's documentation is insufficient.

## Engineering proof obligations

Prove artifact/config validity, production HTTPS targeting, real installation/authenticated tool invocation, recoverable denied/cancelled consent, and no secret leakage. An existing grant/repeated attempt must not prompt destructive reset or duplicate submission. Keep evidence bounded/redacted; test only owned Projects, preserve diagnostic evidence before cleanup, and use existing teardown. Document prerequisite or provider rejection without converting it into a pass.

## Implementation playbook

### Milestone 1 — verified installation artifact

Inspect current upstream mechanism and repository seams; prepare one host-native package or maintained installation guide where packaging is unavailable. Include account/surface limits and reproducible validation. Run the provider's official validator where available and inspect artifact contents for unsafe values.

### Milestone 2 — focused real-host proof and handoff

Use an eligible test account to install/connect, authorize, and create/select a test Project through existing tools. Exercise read/edit, preview and checkpoint using the existing acceptance path; reopen a fresh chat to resume from the brief. Record exact observed steps, failures and production release prerequisites. If broader product defects surface, capture them as separate follow-ups; do not rewrite the product here.

## Failure / recovery cases

Rejected artifact or unavailable listing → fix artifact or record external blocker. Unsupported account/policy → truthful eligibility outcome. Cancelled/denied/expired authorization → established sign-in/consent recovery without bypass. Lost submission response → inspect host status before retry. Unknown tool mutation outcome → canonical inspect-first behavior; never blindly rerun. Cleanup only owned fixtures, never a user's existing Project or grant.

## Tests / verification ladder

Run artifact validation and any focused tests needed for changed tooling first; then `corepack pnpm docs:check` and `corepack pnpm check` if code/tooling changes. Documentation/artifact-only work may omit the full repository check with that reason reported. Real ChatGPT proof is explicit, outside deterministic checks; missing credentials/account access is unavailable evidence, never a pass. No source-mirroring tests or mock-host claims.

## Documentation impact

Update host-owned artifact/install/evidence documentation. Update active architecture/config docs only if their implemented contract changes. Task 168 consumes this result; do not copy volatile menu paths into broad architecture docs.

## Acceptance criteria

- [ ] Artifact or guide follows the current official mechanism and records eligibility/source/review date.
- [ ] Existing MCP/OAuth/application semantics and canonical production coordinates are reused without secret leakage.
- [ ] Validation and focused checks pass; any applicable deterministic repository gate passes.
- [ ] Real host installation/auth/tool journey and relevant recovery cases are observed, or their external blocker is explicitly recorded with the parent launch gate left pending.
- [ ] Review/publication state and remaining launch prerequisites are distinguished from preparation completion.
- [ ] Docs/evidence are maintained once, with no unrelated or completed-task edits.

## Stop condition / non-goals

Stop when the preparation artifact, focused evidence, and release handoff are reviewable. Pending host approval belongs to Task 164. Do not implement another host, a second OAuth path, a generic integration framework, paid inference, or UI redesign. Unavailable provider access must remain explicit in the handoff.

## Completion report

Implemented:
Engineering evidence: authoritative path; state/retry/trust model; coordinate owner; applicable rules/proof.
Research: official sources and implementation consequences.
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence: account/surface, observed versus unavailable.
Publication state / launch blockers:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
