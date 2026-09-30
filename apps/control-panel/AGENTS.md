# Control-panel change contract

Read the root [AGENTS.md](../../AGENTS.md), [frontend architecture](../../docs/control-panel-frontend.md), [testing rules](../../docs/testing.md#control-panel-tests), and the selected task before editing. These links own the detail; do not maintain another architecture here.

Task 99's auth work is preserved. Finish Tasks 159 and 160 before Task 100; requirements are not evidence that the shell already conforms.

- Use the required core stack and `b1VlIttI` shadcn preset. Initialize/add primitives with the CLI in this package; commit configuration/source/lockfile. No competing hand-built primitives or blanket regeneration.
- `main.tsx` is bootstrap. Routes compose features. Feature API modules select shared schemas; `lib/api/client.ts` is the only browser transport owner.
- Import contracts/config through browser-safe package exports. No sibling backend/provider/DB/Node implementation in the browser graph; preserve shared TS strictness and separate runtime types.
- Centralize typed query keys; reuse feature Query options for screens/preload/invalidation. No scattered fetches, environment reads, polling values, or network casts.
- Query owns server state, Router owns shareable navigation, Form owns interactive forms, React owns local state, Zustand owns genuinely shared UI-only state.
- Preserve same-origin HttpOnly auth and Platform authorization. Isolate private cache by verified identity; clear/cancel/fence on account transitions. No token or private-cache persistence.
- Use safe canonical error mapping, route/app fallbacks, and one unexpected-error reporting seam. No blind mutation retry or claim that client cancellation undoes backend work.
- Use semantic theme tokens, accessible mobile interactions, truthful loading/empty/error states, and on-demand isolated preview links.
- Test user behaviour and the real backend boundary, not unchanged UI primitives or internal implementation strings. MSW is failure-fixture evidence, not proof of backend integration.
- Extend the existing checks for these rules. Do not weaken tests/lint or silently omit a required dependency. Record any justified exception and external test limitation.

Do not change the auth topology, D1/process lifecycle, or add a generic SDK/workflow/design-system package during frontend work.
