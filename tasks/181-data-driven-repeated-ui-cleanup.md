# Task 181 — Normalize repeated frontend UI into typed data-driven compositions

**Priority:** P1 — execute only after Task 180 is complete and the branch is green.

## Task-size gate — must pass before implementation

This is a focused frontend cleanup task, not a UI rewrite.

Expected shape:

```text
- one outcome: apply the new data-driven repeated-UI rule to existing obvious cases;
- one architectural domain: React presentation structure;
- no backend/auth/session/protocol behavior changes;
- no new generic renderer/template system;
- no component redesign merely to increase abstraction;
- roughly a handful of targeted files after re-auditing the post-180 branch.
```

If the post-180 audit finds several independent feature redesigns rather than straightforward homogeneous repetition, fix only the clear cases in this task and record the rest as follow-ups.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative rule

Read the **post-Task-180** version of:

```text
docs/control-panel-frontend.md
  → shadcn and design-system ownership
  → Data-driven repeated UI
```

The rule is intentionally narrow:

```text
same repeated composition + differences primarily in data
→ typed readonly data structure + one shared rendering composition

materially different behavior/layout/state/accessibility
→ explicit JSX
```

Do not reinterpret it as "all repeated JSX must use map()" or "all UI must be template-driven."

## B. Re-read the branch after Task 180

Task 180 is in flight while this task is being authored. Do **not** implement against the pre-180 file map blindly.

Before editing:

```bash
git status
git log -n 10 --oneline
```

Then inspect current frontend source under:

```text
apps/control-panel/src/**
packages/ui/src/**
apps/auth/src/presentation.tsx
```

Preserve Task-180 changes exactly unless this task's narrow structural refactor applies to the final landed code.

## C. Known candidates at authoring time

These are **audit starting points**, not mandatory stale line-level instructions.

### 1. Social/auth provider controls

At authoring time:

```text
packages/ui/src/social-login.tsx
```

declares Apple and Google submit buttons individually even though they share the same:

```text
Button variant
submit semantics
name/value behavior
formNoValidate behavior
icon + label composition
availability/status treatment
```

This is a strong candidate for:

```ts
const authProviders = [...] as const satisfies readonly AuthProviderDefinition[];
```

plus one mapped button composition.

Prefer deriving the provider literal type from the canonical data rather than maintaining both:

```text
"Apple" | "Google"
and
two separately declared buttons
```

if the post-180 implementation still has equivalent duplication.

### 2. Dashboard navigation

At authoring time:

```text
apps/control-panel/src/app/dashboard-layout.tsx
```

contains repeated Sidebar menu/item/button/link compositions.

Audit whether the post-180 navigation has homogeneous items that differ only by:

```text
label
icon
route
active predicate
aria-current
optional variant/treatment
```

Only convert genuinely homogeneous groups. Keep unique "Start a Project" quick-create treatment explicit if modeling it as data would require special-case booleans/classes that make the result harder to read.

### 3. Other repeated product choices/actions

Audit current feature components for small repeated blocks such as:

```text
provider choices
assistant/integration choices
tabs
status filters
repeated same-shape actions
same-shape cards
same-shape setup choices
```

Do not refactor data that is already correctly modeled, such as existing typed guide/catalog arrays, merely to touch it.

## D. Trust/state boundary

This task changes presentation structure only.

It must not change:

```text
form validation ownership
TanStack Form state
Router semantics
Query keys/cache behavior
auth transport/session behavior
MCP/OAuth behavior
backend contracts
accessibility semantics
security checks
copy/product meaning
```

A mapped collection must preserve the same semantic HTML, disabled/loading state, event behavior, aria attributes and stable identity as the explicit JSX it replaces.

---

## Goal

Replace existing obvious homogeneous repeated frontend markup with small typed data-driven compositions where that reduces duplication and sources of truth without hiding behavior.

## Why now / dependency

The frontend guideline now explicitly prefers typed data-driven rendering for homogeneous repeated UI.

Task 180 is currently changing the authentication UI and must finish first. This task exists afterward so the final landed auth/dashboard code is audited once, rather than modifying in-flight files or immediately reintroducing duplication.

This is a maintainability cleanup only. It should make future additions such as another auth provider or navigation item require changing meaningful data instead of copying structural JSX.

## Required context

Read:

```text
docs/control-panel-frontend.md
apps/control-panel/AGENTS.md
docs/testing.md

post-180:
packages/ui/src/**
apps/control-panel/src/app/**
apps/control-panel/src/components/**
apps/control-panel/src/features/**
apps/auth/src/presentation.tsx
```

Do not rely on Task 181's authoring-time examples if Task 180 has already reorganized them.

---

## Locked decisions / invariants

1. Use **typed readonly data + map()** only for genuinely homogeneous repeated UI.

2. Prefer `as const`, `satisfies`, or an equivalent TypeScript pattern so the data structure remains type-safe and literal identities are preserved.

3. Derive literal unions from the canonical definition when doing so removes a duplicate source of truth.

4. Use semantic stable keys. Do not use array indexes when an item has a stable semantic ID.

5. Keep icons as component references/data when appropriate; do not encode arbitrary rendered JSX fragments into configuration merely to make a map possible.

6. Keep unique actions/layouts explicit when they materially differ.

7. Do not create:
   ```text
   GenericRenderer
   UI schema engine
   generic template framework
   JSON-defined UI
   controller/view-model framework
   new package solely for this cleanup
   ```

8. Do not abstract for line-count reduction alone.

9. If the data structure needs many fields such as:
   ```text
   specialCase
   customRender
   hideFoo
   extraWrapper
   customOnClick
   customClassName for most items
   ```
   stop and prefer explicit composition or a real feature component.

10. Preserve the shadcn/Vega design and existing component ownership.

11. Preserve all accessibility behavior and keyboard semantics.

12. Task 180 is completed history by the time this runs; do not reopen its architecture or cleanup scope.

---

## Scope

### Expected to change

Only after the post-180 audit identifies real candidates:

```text
packages/ui/src/<repeated UI candidate>.tsx
apps/control-panel/src/app/<candidate>.tsx
apps/control-panel/src/components/<candidate>.tsx
apps/control-panel/src/features/<candidate>.tsx
small colocated tests if behavior coverage needs adjustment
```

### May change if required

```text
small local type definitions
shared export files when a canonical data definition genuinely has two consumers
focused tests proving unchanged behavior
```

### Do not change

```text
auth/session/backend transport
MCP/OAuth
database/schema/migrations
Project/workspace APIs
query/cache semantics
routes/URLs
brand/layout redesign
dependency versions
Task 175 runner reliability
```

---

# Audit method

Search the current frontend source for repeated sibling compositions.

A candidate is good when all or nearly all of these are true:

```text
[ ] same React component hierarchy
[ ] same event/submit semantics
[ ] same accessibility semantics
[ ] same style/variant behavior
[ ] differences are mostly labels/icons/IDs/routes/static metadata
[ ] adding one more item would otherwise copy an existing block
[ ] one typed definition is easier to understand than the duplicated JSX
```

Leave it explicit when any of these dominate:

```text
[ ] item-specific async state
[ ] materially different handlers
[ ] different semantic element types
[ ] different validation behavior
[ ] unique layout
[ ] many conditional fields needed to describe exceptions
[ ] the mapped representation requires JSX blobs to remain understandable
```

Do not count repeated primitive use across unrelated components as a candidate.

---

# Implementation playbook

## Milestone 1 — Audit and choose only clear candidates

Record in the completion report:

```text
Converted:
- file / repeated concept / why data-driven is clearer

Reviewed but intentionally left explicit:
- file / repeated concept / why behavior/composition differs
```

Do not force a minimum number of refactors.

**Gate:** every selected candidate passes the homogeneity test above.

## Milestone 2 — Refactor selected candidates

For each selected collection:

1. Define the smallest meaningful typed data structure near its owner.
2. Give each item a stable semantic ID.
3. Store only meaningful differences.
4. Render one shared composition with `.map()`.
5. Derive types from the data where useful.
6. Preserve exact rendered semantics and state behavior.
7. Remove now-duplicate unions/constants/markup.
8. Do not move data to a broader/shared owner without a real second consumer.

### Example target shape

Good:

```tsx
const providers = [
  { id: "apple", label: "Apple", icon: AppleIcon },
  { id: "google", label: "Google", icon: GoogleIcon },
] as const;

type ProviderId = (typeof providers)[number]["id"];

{providers.map(({ id, label, icon: Icon }) => (
  <Button key={id} value={id}>
    <Icon aria-hidden="true" />
    {label}
  </Button>
))}
```

Bad:

```tsx
const items = [
  {
    customRender: () => <CompletelyDifferentThing />,
    specialCase: true,
    customClassName: "...",
    onClick: complexFeatureAction,
  },
];
```

The second form hides behavior instead of modeling homogeneous data.

## Milestone 3 — Verify unchanged behavior

No broad snapshot churn.

Run focused tests for affected components plus:

```bash
corepack pnpm --filter @vibeeasy/ui typecheck
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
git diff --check
```

If Auth SSR presentation is touched:

```bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test:unit
```

Run the full repository gate only if this task is the next queue item under current repository conventions or if affected shared UI rules require it. Do not obscure Task-175's known parallel-runner issue.

---

# Proof obligations

For every converted collection prove by code review/tests that:

```text
- rendered item count/order is unchanged;
- stable keys use semantic identity;
- labels/icons/values/routes are unchanged;
- accessibility attributes/semantics are unchanged;
- disabled/loading behavior is unchanged;
- form submit semantics are unchanged where applicable;
- no second hard-coded union/list remains for the same item catalog;
- no generic rendering abstraction was introduced.
```

For provider controls specifically, if still present after Task 180:

```text
- provider ID/value accepted by the form/server remains exactly the supported value;
- icon remains aria-hidden when decorative;
- pending/unavailable provider feedback remains correct;
- provider catalog becomes the single presentation source of truth.
```

---

# Acceptance criteria

- [ ] post-Task-180 frontend source was re-audited before editing;
- [ ] only genuinely homogeneous repeated UI was converted;
- [ ] obvious provider-button duplication is data-driven if an equivalent repeated provider UI still exists;
- [ ] other clear same-shape collections found by the audit are normalized where doing so improves clarity;
- [ ] unique/special UI remains explicit rather than being forced through config flags;
- [ ] typed readonly definitions have stable semantic IDs/keys;
- [ ] duplicate literal unions/catalogs are removed where the canonical data can safely derive them;
- [ ] no generic renderer/schema/template framework was added;
- [ ] no auth/backend/router/query behavior changed;
- [ ] accessibility and rendered behavior are preserved;
- [ ] focused typecheck/tests/build/architecture/docs checks pass;
- [ ] completion report lists both converted candidates and intentionally explicit cases.

---

# Stop condition

Stop when the clear existing homogeneous repetition has one readable typed data owner and no selected refactor requires a generic rendering framework.

Do not continue into cosmetic redesign, broad component extraction, backend cleanup, Task-180 changes or Task-175 test-runner work.

---

# Completion report

Report exactly:

```text
Post-180 branch reviewed:
Converted:
Reviewed but left explicit:
Type/source-of-truth improvements:
Behavior/accessibility preserved:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
