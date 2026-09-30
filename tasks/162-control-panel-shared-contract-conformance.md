# Task 162 — Control Panel Shared-Contract Conformance

**Priority:** P0 — after Task 161, before Task 160 and Task 100

## Goal and scope

Complete the existing sign-in request's schema/type ownership across the form and independently reachable server boundaries, without another implementation or validation policy.

One request family, two milestones, one accepted-input/serialization failure model. Apply [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md). **Task 159 is completed and Task 161 is in progress: change neither task nor its scope.** Run this only after 161; retain work and evidence it already supplies. Task 160 still owns identity-response/cache lifetime, normalized general HTTP errors and browser-safe configuration. Task 100 owns Projects UI.

## Current starting map

Read [shared-contract rules](../docs/code-architecture.md#8-canonical-public-schemas-live-in-contracts), [frontend form rules](../docs/control-panel-frontend.md#form-contract), [testing](../docs/testing.md#control-panel-tests), scoped/root AGENTS and current Task-161 implementation.

Inspect `packages/contracts/src/{auth,index}.ts`, its package exports/tests, `apps/control-panel/src/features/auth/components/session-view.tsx`, `apps/control-panel/src/worker.ts`, `apps/platform/src/http/session-facade.ts`, existing auth/browser tests and `scripts/check-architecture.ts`.

At review SHA `41c8eed`, `ControlPanelSignInSchema` is shared and the real TanStack Form and dashboard Worker already consume it. Preserve that. No named inferred sign-in input type is exported; the independently reachable Platform `/session/sign-in` still forwards request text to Auth without consuming that shared definition. First verify whether it intentionally exposes broader Better Auth input options. Task 161 may close additional gaps before this starts; implement only what remains, or report verified conformance without manufacturing a refactor.

## Applicable ownership and non-goals

- Contracts owns the semantic request, reusable identical field rules, inferred input/output types and safe public validation metadata. Form owns feedback/state; Auth owns credential verification, admission and sessions. Parsing valid structure does not authorize anything.
- Import public package exports. No handwritten duplicate request interface, frontend/backend schema copies, regex/limit copies, DB/SDK-derived public DTOs or browser imports of backend code.
- Preserve current Luma components and Task-161 form/transport behavior. No styling, native-submit redesign, startup/profile changes, new auth endpoint/protocol or third-party authentication-schema clone.
- No repo-wide schema migration, identity response redesign, new Query/cache rules, validation framework/codegen, resolver dependency, localization framework or blanket stricter unknown-field policy.
- Shared Zod validators remain pure/browser-safe. Server trust boundaries parse independently; internal functions need not revalidate the same already-parsed value.

## Milestone 1 — One semantic request across current consumers

Record a small map: public endpoint/transport → schema export → inferred raw/parsed type → actual validator → serializer → Auth. State whether the Platform facade is the same operation or a deliberate broader one; do not equate them from similar names.

Export the useful inferred sign-in input type through the existing contracts package and use it where explicit boundary annotations/defaults are needed; do not add unused aliases or annotate every local variable. `z.infer` is parsed output; use `z.input`/`z.output` where transforms/defaults make that distinction material. Keep input acceptance and password bytes unchanged.

Close any remaining independently reachable VibeEasy validation gap using the same schema. Decode and bound the actual request, then use parsed data before forwarding/side effects. Preserve content-type/size limits, safe failure status/redirect conventions, origin/CSRF protections, host-only HttpOnly cookies and Auth's credential checks. No raw request bodies/passwords in errors or logs.

**Compatibility gate:** do not narrow a broader facade to the dashboard's two fields or silently strip supported options. If its public operation differs, compose a correctly named operation schema from shared identical fields while retaining supported semantics. SDK-owned protocol validation stays with the SDK. Verify existing callers/tests and pinned Better Auth acceptance (including email syntax); flag any intentional breaking policy change rather than imposing it as cleanup. Do not use a permissive pass-through to avoid deciding the contract.

Keep frontend Form validators and server input validation on the shared owner; serialize parsed output when transformations apply, without adding transformations solely for a test. Missing/invalid input cannot be forwarded as valid. Remove only obsolete validation/type copies in this request path. General transport/error refactoring remains Task 160.

**Gate:** focused boundary tests prove matching semantic acceptance and preserve the existing secure valid sign-in path.

## Milestone 2 — Small executable conformance proof

Reuse a representative valid/invalid fixture table for the shared schema and real server handlers. Cover missing/wrong-type/empty fields, representative accepted/rejected email formats, unchanged password bytes, malformed transport input and intentional extra-field behavior. A direct request bypassing React/the BFF must still be rejected at its owning boundary before an Auth call when its contract is invalid. Valid structure with incorrect credentials must still fail through Auth.

Reuse Task 161's Form/browser tests: invalid form input sends no POST, corrected click/Enter submits once, and pending/failure handling preserves the security contract. Do not duplicate its whole browser suite. Preserve its distinction between HTTP fixtures and real browser→BFF→Platform→Auth/database proof. A recording Auth test boundary proves forwarding, not successful real authentication.

Add only meaningful type/import guards to the existing tooling: schema-derived exported type remains aligned, contracts remain browser-safe and no owned request/schema clones are reintroduced. Give any new architectural rule valid/invalid examples, including TSX/aliases where relevant. Do not build a semantic duplicate detector, screenshot harness or import-string test pretending to prove runtime validation. Existing valid UI-only schemas must remain allowed.

Record deployment compatibility for a local client using an older deployed development backend and old browser tabs. Sharing source does not synchronize deployed versions. Preserve additive/compatible behavior; use local integrated proof for intentional coordinated changes before the explicit cloud smoke. Do not weaken client parsing or add a second schema to hide skew.

## Verification

Inspect current scripts, run affected contract/handler/Form tests and typechecks, then the existing architecture/docs/config checks and `corepack pnpm check`. Reuse the existing explicit auth browser smoke for changed topology/credential behavior; no new provider environment or public test-only endpoint. Ordinary checks remain independent of external SaaS. Missing external proof is recorded as blocked, not passed.

Official starting points: [Zod parsing/inference](https://zod.dev/basics), [Form validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation), [Form submission](https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling), [Better Auth email/password](https://better-auth.com/docs/authentication/email-password). Check the pinned APIs; no incidental dependency upgrades.

## Acceptance and stop

- [ ] The sign-in request uses one canonical schema with useful schema-derived public types; consumers do not redeclare the same contract.
- [ ] All relevant independently reachable server inputs validate their own contract; broader supported facade options and SDK ownership are preserved deliberately.
- [ ] Valid/invalid and serialization tests prove actual behavior, while real Auth still rejects incorrect credentials and owns authorization/session behavior.
- [ ] Existing Form/preset/native-POST/security work is preserved; no second form/client/validation framework is introduced.
- [ ] Focused conformance guards and tests pass; compatibility and exact real-backend versus fixture evidence are recorded honestly.
- [ ] Tasks 159 and 161 remain unchanged; only remaining sign-in conformance gaps are implemented, and Task 160 retains its scope.

Stop after this request family is aligned. Report exact schema/type/consumer owners, any intentional contract differences, removed copies, trust/serialization/compatibility proof and actual commands/results. If 161 already satisfies a criterion, cite that code/test evidence instead of redoing it. Route unrelated findings to their existing owning task, not this one.
