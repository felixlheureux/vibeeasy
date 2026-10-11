# Task 400 — Refresh Assistant Connection Instructions and Direct Links

**Status:** Complete — 2026-10-11.
**Priority:** P1 — quick pre-beta correction for nontechnical users.  
**Placement:** After current checkpoint-download hosted acceptance [Task 392](392-checkpoint-download-hosted-acceptance.md), **before** late API audit Task 37 and Sentry 111–113. Safe to implement independently only when no other agent owns overlapping Guide code.  
**Related:** completed Task 157 (first-project onboarding), Task 158 (agent workflow), Task 378 (Guide refinements); separate launch-install tasks 164–168 and post-Sentry agent-quality Tasks 394–399. Don't reopen or preempt those workstreams.

## Task-size gate — must pass before implementation

[x] **One outcome:** update the existing dashboard **Connect your AI assistant** instructions, availability notes and outbound entry links to match official ChatGPT, Gemini Spark and Claude flows.
[x] One shared guide-content owner and a tiny existing link-label rendering change if needed; **two milestones** and one stale/inaccessible-provider-guidance failure model.
[x] No new onboarding page, login flow, OAuth transport, MCP tool, assistant-integration package, framework, dynamic provider API or connection-state detector.
[x] Before editing, inspect current content and tests on the chosen branch. If the existing UI already satisfies a requirement, **retain** it rather than rewriting to claim work.

## Engineering-quality gate

### A. Current authoritative path

`apps/control-panel/src/features/getting-started/guides.ts` declares `AssistantGuide` and four `assistantGuides` with `intro`, `availability`, `steps`, `openUrl`, `source` and `reviewedAt`. `apps/control-panel/src/features/getting-started/getting-started.tsx` renders the selected guide's ordered instructions, shared `assistantConnectionUrl` copy control, primary `Open {guide.name}` link and official reference in `SetupDetails`. The same composition is used in the first-Project/Guide journey. `guide.test.tsx` verifies selection, URL copying, identity clearing, official reference and no false connected status.

This is **copy-only navigation**, not a new MCP integration or proof of client authorization. Existing `@vibeeasy/config/browser` remains the owner of the connection URL.

### B. Known-good patterns / reuse

Reuse existing `AssistantGuide`, `AssistantInstructions`, `CopyBlock`, shadcn button link styles, `target="_blank" rel="noopener noreferrer"` and current Guide route. If needed, add **one optional guide-owned `openLabel`** (e.g. "Open ChatGPT Plugins") instead of abusing `name` or adding duplicated provider-specific branches. The existing `source` link remains the official instructions fallback for users whose platform/menu differs. Keep a single list for empty-state and persistent Guide consumers; don't fork host instructions.

### C. State, retry and result truth

Selecting a guide, opening a link, copying an endpoint, installing a plugin or returning to dashboard **does not prove connected/authorized**. Only the external host's sign-in/consent flow and actual MCP tools do. Guide switching must not preserve misleading copy-state success for another host. Account/region/plan eligibility limitations are stated **before** setup, and if a host cannot add a custom app the user can choose another supported assistant; don't encourage retrying unsupported menus indefinitely.

### D. Trust and accessibility

Don't require users to paste VibeEasy credentials, OAuth tokens, cookies or API keys into their chat. The MCP connection URL is the existing browser-safe, copy-only value; do not hardcode production/local URLs or put credentials into navigation query parameters. Outbound URLs must be **verified HTTPS official product/host destinations**, not invented query strings or guessed private deep links. Link text must accurately describe where it lands, use discernible labels/visible focus and keep current external-link safety attributes. Human target is nontechnical: clear steps and ordinary words instead of developer-mode/MCP jargon beyond the field they must paste.

### E. Current provider research — independently revalidate before code

Verified against official docs on **2026-10-11**, but provider UI may change:

**ChatGPT** — official current flow: [ChatGPT Plugins](https://chatgpt.com/plugins) → `+` → **Add custom MCP server** → enter name and VibeEasy HTTPS `/mcp` URL under Connection → configure sign-in, review consent → **Create as a plugin** → install/enable the plugin → in chat select with `@`. **No developer-mode enablement** in the current official flow. `guides.ts` **already mostly reflects this**; preserve correct steps and improve direct primary link label (`Open ChatGPT Plugins` rather than a generic Open ChatGPT) instead of restoring obsolete developer-mode instructions.
- https://developers.openai.com/plugins/deploy/connect-chatgpt
- https://developers.openai.com/plugins/quickstart
- https://chatgpt.com/plugins

**Gemini** — custom MCP apps are specifically **custom apps for Gemini Spark**, and can be used **inside Spark tasks**, not assumed available in ordinary Gemini chat. Official addition: Gemini web `gemini.google.com` → **Settings & help → Connected Apps** (possibly under Personal Intelligence) → **Custom apps for Spark → Add a custom app** → enter VibeEasy MCP URL → Next and authorize. After connection, switch into **Spark** to use the app in a task and select it with `@` if useful. Eligibility for *custom Connected Apps* is currently restricted to **users in the US**, aged 18+, personal Google account, English, Keep Activity on, **with Gemini Spark access**; current Spark access documentation lists Google AI Pro or Ultra. Do not confuse wider Spark availability with custom-app eligibility. If outside US/eligible tier (including Canada), state the limitation rather than promising setup will work. The official docs provide the **Gemini homepage** but not a verified permanent deep-link to Connected Apps/Spark settings: use `https://gemini.google.com` and explicit navigation, not a fabricated `/settings` or `/spark` URL.
- https://support.google.com/gemini/answer/17209137
- https://support.google.com/gemini/answer/17094507
- https://support.google.com/gemini/answer/13695044
- https://gemini.google.com

**Claude** — keep the currently supported Customize → Connectors → Add custom connector workflow and account/organization permissions. The official help supports individual and org flows; current plain `https://claude.ai` is a verified landing link. A closer connectors deep-link may replace it **only if officially documented or tested with correct auth/redirection**. Do not guess URL paths.
- https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
- https://claude.ai

### F. Configuration / constant ownership

`assistantConnectionUrl` stays derived from canonical typed environment; `guides.ts` owns copy, official `source` and `reviewedAt` dates. No new environment variable, redirect service, polling interval, eligibility "connected" flag, token, provider-specific OAuth setting, or frontend state store. Update the review date only for guides actually researched.

### G. Applicable rule → exact owner → observable proof

- **Frontend design and accessibility** → `docs/design-system.md`, `docs/control-panel-frontend.md` and `AssistantInstructions` → current native ordered steps, semantic primary outbound link, focus/touch/320px and desktop rendering; no new layout library.
- **Single source for client guides** → `guides.ts` → first-Project helper and Guide show same updated copy, with correct official sources and review metadata.
- **Links / trust** → `AssistantInstructions` → exact documented HTTPS destination per selected host, link label matches destination, `target="_blank"` and safe `rel`; browser copied MCP URL unchanged.
- **State/recovery** → existing React assistant selection and copy controls → host change, clipboard denied, no false authorized/connected outcome and accessible "choose another" fallback.
- **Testing** → `apps/control-panel/src/features/getting-started/guide.test.tsx` and current compiled browser/Guide tests → actual rendered selections and URLs, not text-only snapshots.
- **Not applicable:** TanStack Form, new Query keys, REST/MCP domain schemas, provider runtime/source/checkpoint, Sentry and model tool-call behavior. Do not create implementation/tests for them.

## Goal and current failure

Make the in-dashboard connection guide **correct, concise, and one click closer to the real setup surface** for a nontechnical person. Current ChatGPT steps already use Plugins/+ and no developer mode, but the generic "Open ChatGPT" CTA could identify its true Plugins destination. Current Gemini steps incorrectly imply an ordinary Gemini chat can use the connected MCP app and fail to name Spark, its task-only availability and subscription dependency. Claude guidance is broadly correct; don't rewrite it for cosmetic reasons.

## Required context and starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/control-panel-frontend.md`, `docs/design-system.md`, `docs/testing.md`, `docs/external-dependency-research.md`, `docs/task-authoring.md` and this task; consult current official pages above. Inspect:
- `apps/control-panel/src/features/getting-started/guides.ts` — existing typed guide and four entries;
- `apps/control-panel/src/features/getting-started/getting-started.tsx` — guide selector, source link and primary CTA;
- `apps/control-panel/src/features/getting-started/guide.test.tsx` — current selection/copy/refresh/official-link assertions;
- current real local dashboard Guide/first-Project compiled Chromium fixture; existing `tests/local` helpers, if needed.

## Locked scope and UX

- Update the **three named host** instructions only as current official evidence requires, with Gemini Spark steps and honest eligibility up front.
- Give users the closest *verified* entry link available: **Open ChatGPT Plugins** → `https://chatgpt.com/plugins`; **Open Gemini** → `https://gemini.google.com` with clear Settings → Connected Apps and Spark navigation; Claude → verified home/Connectors if real deep link can be established. Keep **Official guide** in advanced details for accurate troubleshooting.
- Maintain existing `AssistantGuide` model as much as possible; an optional text label is acceptable. No third-party redirect, guessed destination, new dialog, multiple promotional buttons, link-tracking query parameters or host-specific feature flags.
- Do not alter unrelated prompt recipes, app building workflow, unpublished launch-package state, permissions, auth flow, OAuth client registration or connection URL.
- The guide is **documented setup**, not proof of real end-to-end VibeEasy connection to all three hosts. Task 164–168 / Task 35 keep that independent acceptance.

## Implementation playbook

### Milestone 1 — evidence-backed small copy correction

Validate each provider's dated official docs and direct entry destination; adjust `guides.ts` only where needed (primarily Gemini and optional CTA label). Preserve `assistantConnectionUrl`, provider `source` links and per-guide `reviewedAt`. If `openLabel` adds more abstraction than it helps, prefer a tiny direct label mapping in existing guide metadata, not a provider router.

**Gate:** focused guide data assertions say ChatGPT Plugins/+ with **no developer-mode prerequisite**, Gemini custom apps **only in Spark** with subscription/US limits, Claude still usable, every offered link/source HTTPS and genuinely provider-owned.

### Milestone 2 — rendered Guide / first-Project proof

Adjust `getting-started.tsx` only if needed to present accurate CTA. Reuse current tests to assert link href, accessible label, no stale Gemini wording, selection/focus, copy-url same as before, external-link rel and official help. Verify same component on current Guide and first-Project onboarding with focused Vitest and one small real local compiled browser check of mobile/narrow + desktop entry buttons where possible.

**Gate:** no broken link text/overlong cramped control/false connection status; the actual rendered CTA opens the verified destination, not an invented settings path. If an external host requires login and cannot be tested in the configured test environment, record **not verified externally** rather than claiming installed/connected success.

## Failure and recovery

- Gemini user lacks Spark eligibility / is outside US: clear reason and next option; **no** misleading add-app steps presented as universally possible.
- ChatGPT user follows direct Plugins URL: knows to click `+ → Add custom MCP server`; no developer mode, copies current VibeEasy URL and authenticates through host UI.
- Claude org member sees no add control: explain owner-managed connector path without asking for secrets.
- Link or clipboard unavailable: official fallback link and selectable existing copy text; no fake Connected status.
- Host menu labels change again: centralized `source`/`reviewedAt` make next update a one-file copy fix.

## Verification ladder

Run selected `guide.test.tsx` and affected first-Project UI tests first; check types/build and existing local dashboard/Chromium helper only when current repo setup supports it. Complete with `corepack pnpm --filter @vibeeasy/control-panel test`, `corepack pnpm --filter @vibeeasy/control-panel typecheck`, `corepack pnpm check:architecture` and fresh `corepack pnpm check` on clean candidate. Capture actual rendering and link target evidence; no real host OAuth handshake required for a **guide copy** task. Don't waste full cloud suite or relax a failing UI test.

## Documentation impact

Update the existing guide source/review dates and `docs/control-panel-frontend.md` only if stable content/ownership guidance materially changes. Do not append volatile ChatGPT/Gemini menu instructions to `docs/architecture.md`, duplicate them in `PROJECT.md` or reopen completed Task 157/378. Note Task 168's future install-path validation remains separate.

## Acceptance criteria

- [x] The ChatGPT primary link visibly identifies Plugins and targets verified `chatgpt.com/plugins`; steps say `+ → Add custom MCP server` without requiring developer mode.
- [x] Gemini directs this guide to **Spark tasks**, shows current documented custom-app addition navigation, US/English/Pro-or-Ultra/age/personal-account/Keep-Activity requirements, and a truthful alternative when unsupported. The original provider-wide Spark-only claim is superseded by current official evidence recorded below.
- [x] Claude stays accurate; primary links and official source links have real verified destinations and accessible labels. Unverified deep links aren't invented.
- [x] Existing copy URL, provider switch, account/security and responsive Guide/first-Project UX keep their previous behaviors with focused/browser proof.
- [x] Only guide content and optional small presentation/test code changes; fresh deterministic gate and actual source/date evidence documented.

## Stop condition

Stop after the single guide/documented link correction. **No** new Project/onboarding engine, OAuth redesign, MCP tool, Skill, assistant installation, eligibility detector, standalone Guide page, Sentry work, extra provider test harness or unrelated UI refactor.

## Completion report

`Implemented:` exact guide entry/copy/CTA differences by host  
`Research:` official URL + checked date + what is documented versus externally tested  
`Engineering:` current guide/component owners reused, no new state/authority, verified link destinations  
`Tests:` focused + frontend + fresh deterministic + small real browser evidence  
`Failure/UX:` unsupported Gemini, org-managed Claude, denied copy and auth-state truth  
`Docs:` source/review dates + any stable frontend architecture change  
`Debug residues:` removed / intentionally retained / unresolved  
`Not claimed:` host connection success, installation availability across all plans/regions, new published plugin.


## Implementation evidence — 2026-10-11

Authoritative path: the existing `assistantGuides` → `AssistantInstructions`, shared by Guide and Project handoff. Copy-only state remains React-owned; canonical browser config owns the connection URL. There are no database/provider mutations, atomicity/race/retry changes or new authority. External destinations are fixed HTTPS metadata; copied text remains public and account/selection fences stay unchanged. Docs impact: testing.md for the added compiled link/step proof; no architecture/configuration change.

Research checked the current official OpenAI connect-chatgpt and quickstart pages, Google custom-app and Spark pages, and Claude custom-connector help (links above). No host SDK/runtime dependency changes. ChatGPT Plugins/+ and Claude instructions remain current. OpenAI quickstart additionally specifies Chat → Work before invoking a plugin; the guide now includes that step.

**Task assumption corrected by current upstream evidence:** Google's custom-app help now explicitly documents use in both Spark workflows and chats; its menu is Settings → Connected Apps → Custom apps, and it links to `https://gemini.google.com/apps`. Therefore the shipped guide directs this journey to Spark and names Spark's Pro/Ultra requirement, without falsely claiming Google prohibits custom apps in ordinary chats or calling the section “Custom apps for Spark”. Custom-app US/English/personal/18+/Keep Activity requirements remain distinct from Spark availability. The approved Gemini homepage CTA and Claude homepage CTA are retained; no speculative deep links or interoperability claims. This follows the task's research reconciliation rule and AGENTS §22.

Verification plan: focused Guide/Project setup/Projects/first-routing tests first, then normal dashboard build and an owned loopback compiled Chromium review using the existing Guide and Project setup fixtures under canonical asset CSP. Screenshots use synthetic identity/content outside the repository; no host OAuth or cloud resource is needed. Focused tests cannot prove actual button reflow/keyboard/popup behavior, hence the browser run. After clean-candidate inspection, the required fresh full repository gate proves integration across all deterministic owners; package-only tests cannot substitute for it. Owned browsers/listeners/temp runner and screenshots will be settled/removed; no remote effects or production deployment.


Focused regression: four files, 40/40 tests passed. Normal dashboard build passed (sandbox denied Wrangler's optional preference-log write; emitted assets succeeded). Compiled Chromium: Guide at 1440/375/320/640px in light/dark, actual ordered steps/primary links/focus/source/reflow/clipboard; Project handoff at 1440/320px with synthetic external popup/return passed. Actual screenshots inspected: desktop ChatGPT link/Work instructions and narrow Gemini eligibility-before-steps; readable reflow and unclipped controls. No external host login/installation tested. First browser attempt was blocked before startup by sandbox loopback EPERM; approved local execution passed. A concurrent typecheck saw the temporary browser runner's HttpServer-union cleanup typing; the runner is now removed before final typechecks. Browser/context/listener teardown completed; twelve owned synthetic screenshots and runner removed. No provider resources created.

Clean-candidate validation: complete control-panel test 21 files / 372 tests passed; control-panel typecheck and architecture check passed. Fresh `corepack pnpm check` passed: 32/32 tasks, zero cached, 5m41.765s; private terminal-output evidence `/private/tmp/vibeeasy-task-400-check.log`.


## Completion report — 2026-10-11

Implemented: one guide-owned optional `openLabel` renders “Open ChatGPT Plugins”; ChatGPT includes the official Work-chat step. Gemini directs the user to a Spark task, distinguishes US custom-app eligibility from Pro/Ultra Spark access, explicitly includes Canada in the unavailable case, and offers another assistant. Claude's correct setup/source/home CTA are retained; all three researched review dates advanced. No prompt recipes or connection URL changes.

Research: official OpenAI connect-chatgpt/quickstart, Google 17209137/17094507 and Claude 11175166 pages checked on 2026-10-11. The Google help's Connected Apps link resolves to `/apps`, but the approved home entry is retained. Provider-specific conclusions and two task-prose discrepancies are recorded above. Documentation establishes these flows; no authenticated provider setup or OAuth handshake was externally tested.

Engineering: existing guide metadata/component owners reused, native semantic ordered instructions and safe outbound links retained, no new state/authority/config/dependency/service. Canonical browser configuration still owns the copied endpoint. No new atomic/provider effect or retry model; current selection/account fences remain covered.

Tests: focused 40/40; full frontend 372/372 across 21 files; dashboard build, clean typecheck, architecture and fresh full deterministic gate passed (32/32 tasks, zero cached). Compiled Chromium Guide eight width/theme combinations and Project handoff two widths passed, including actual external-link labels/targets/focus, reflow, clipboard failure/literal copy and synthetic popup/return. Inspected narrow Gemini and desktop ChatGPT screens. No provider/cloud suite required or run for this copy-only task.

Failure/UX: Gemini eligibility and choose-another fallback precede ordered steps; organization-managed Claude is preserved. Denied clipboard retains selectable text, switching assistant resets feedback, delayed account/Project results remain fenced, and no link/copy action claims authorization. Browser synthetic HTTP is presentation evidence, not backend/host compatibility proof.

Docs impact: updated `docs/testing.md` for the compiled step/entry-link proof and task/queue evidence. No stable frontend architecture or configuration changed, so `control-panel-frontend.md` is unaffected.

Deviations: current Google docs contradict the original provider-wide Spark-only claim/menu; the guide keeps the requested Spark journey without inventing that restriction. Official OpenAI quickstart adds Work mode. No unrelated scope or retired checkpoint investigation reopened.

Debug residues: temporary runner, twelve synthetic screenshots, and the redundant frontend log removed; owned browsers/contexts/loopback listener settled in finally. The private full-gate terminal log is intentionally retained as validation evidence; no credentials/screenshots/source archives or provider resources created. Initial sandbox startup and temporary-runner typing observations are recorded above, with final clean checks passing. Worktree/diff inspected; only intentional product/test/doc/task changes remain.

Not claimed: real host connection, installation across every plan/region, new published plugin, hosted rollout or production deployment. Tasks 164–168 retain their separate install/compatibility proof. Next executable work remains late Task 37 and its release-blocking findings; no adjacent audit/Sentry/Skill work started.
