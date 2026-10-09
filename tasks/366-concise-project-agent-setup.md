# Task 366 — Concise Project-Specific Agent Setup

**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** 361's composition review, 365's safe destination/handoff, current post-359 UI.
**Successor:** [367](367-project-stage-aware-workspace-experience.md).

## Task-size gate / goal

One reusable interaction outcome: an existing Project has compact choose/connect/send instructions using the canonical guide and prompt owners. Three milestones inside current getting-started/handoff presentation. No provider account integration, OAuth rewrite, connection detection or new onboarding framework. Stage-aware display is 367; this task supplies a real usable panel and replaces duplicated destination instructions.

## Required context / exact starting map

Read first-project experience sections 6–7, design-system, frontend privacy/Guide rules and debugging. Inspect actual current:

```text
apps/control-panel/src/features/getting-started/getting-started.tsx
  AssistantConnection, SetupDetails and prior OnboardingStep composition
apps/control-panel/src/features/getting-started/guides.ts
  assistantGuides, promptRecipes, guideHelp; review dates and source links
apps/control-panel/src/features/getting-started/project-prompt.ts
  buildProjectPrompt
apps/control-panel/src/features/getting-started/copy-block.tsx
apps/control-panel/src/features/getting-started/guide.tsx; guide.test.tsx
apps/control-panel/src/features/project-creation/project-handoff.tsx
apps/control-panel/src/lib/env.ts       # assistantConnectionUrl owner
365's account/Project-scoped memory-only handoff owner
```

The old `GettingStarted` composes a four-step pre-creation manual. Do not recreate that sequence inside the new Project. Reuse the guide data and real controls; leave comprehensive troubleshooting accessible from Guide. Keep current launch installation Tasks 164–168 independent.

361 opened the actual Guide disclosure with keyboard and selected-provider content on mobile/light/dark. Preserve its restrictions, manual copy fallback and advanced disclosure; provider-specific source currency was not certified by that review. The current Project prompt is name-only, so exact public identity remains a real change in this task. Four tall choices followed by a long connection box belong in progressive Guide detail, not duplicated as the primary Project setup composition.

## Engineering-quality gate

**A/B:** `guides.ts` owns provider instruction data, `assistantConnectionUrl` owns the public endpoint, `buildProjectPrompt` owns generated copy and `CopyBlock` owns copy/fallback. Extract a small feature-local panel from those owners, not another registry or backend. Canonical Project ID/name come from authorized data.

**C:** provider selection and disclosure are local UI state. Copy/link opening is not connection state; Already connected means skip explanation only. Use 365's scoped transient idea without cloning it into Query/mutation storage. Account/Project teardown clears local state and delayed copy feedback. Setup must work after document reload without the optional idea.

**D:** never accept passwords, tokens, signed preview URLs or provider credentials. Only the public MCP connection URL is copied. External official destinations use safe links and correct rel/target behavior; free-text idea is untrusted prompt content, not an instruction to bypass selection/authorization. No auto-send or hidden API call.

**E:** recheck current official setup sources for providers whose instructions are shown or altered, especially their actual account/platform restrictions and supported entry links. For ChatGPT use official OpenAI docs; for others their official sites. Record provider, source, reviewed date and what was actually tested. Do not use a current blog/tutorial to certify hosted compatibility. Verify pinned clipboard/link/component behavior locally; no dependencies added for convenience.

**F:** reuse existing public endpoint/config, idea bound and theme/spacing/variants. No connection polling, new timeout, provider API key/environment variable or persisted checklist. At most three visible action groups is a presentation decision, not a schema quota.

**G:** exact Project prompt -> parse/fixture assertion and actual copy; provider data -> shared consumers and official-source evidence; no false verified state -> interaction/no-network proof; clipboard failure -> readable/selectable text and safe feedback; user experience -> real reviewed panel.

## Locked panel contract

Heading: Start building with your agent. One short explanation clarifies that the Project exists and the assistant builds it next. The guide must be legible as an ordinary workspace panel, not a long manual or a celebratory full-screen landing page.

1. **Choose your assistant.** Compact single-selection choices using real maintained entries. Native radio/fieldset or the existing supported selection primitive; clear current state and keyboard access. Do not display tall provider cards plus a second repeated list. No fake profile, connection badge, provider subscription selector or unsupported availability promise.
2. **Connect VibeEasy.** Only the selected provider's shortest accurate steps, the canonical public connection URL, copy control and explicit external action. Required restrictions remain visible at the relevant point; advanced mechanics/troubleshooting are disclosure/Guide. An Already connected action collapses setup explanations and moves to the prompt without asserting verified authorization or marking development started.
3. **Send your Project prompt.** One bounded readable/copyable block with the actual canonical Project identity, escaped name and optional current-flow idea. The prompt instructs the agent to inspect/select the existing Project and starter, not create another or overwrite blindly. Include the public Project ID to disambiguate renames/duplicate names; no internal DB/provider IDs. Generic Guide examples can remain name-based when they genuinely have no Project context.

Copy success says Copied—paste it into your assistant, not Connected or Building. Opening an external app neither transfers prompt automatically nor proves authorization. No hidden postMessage, clipboard auto-read or external URL query containing the idea. Provide readable text/select-and-copy fallback on unavailable/denied clipboard. Do not install a clipboard library or use arbitrary timers to infer success.

No mandatory selection for someone using Other or Already connected merely to copy a valid prompt. Support mobile with one-column flow, bounded code/text wrapping and reachable actions. No equal-weight duplicate Copy prompt/Create/Open Project actions. Keep Guide and troubleshooting links subordinate but visible. Setup remains accessible later through the owning workspace/Guide without a completion service.

## Scope and open choices

Expected: feature-local ProjectAgentSetup (name may follow current conventions), small AssistantConnection/CopyBlock adaptations, prompt builder and relevant tests/current guide consumers. Reuse existing components instead of copying markup. Public component props should be narrow: authorized Project identity, optional transient idea and explicit presentation callbacks. Do not pass QueryClient, provider tokens, the whole app state or raw browser environment.

If moving shared data exposes stale instructions, correct only the affected documented guidance with primary evidence. Do not implement launch-provider onboarding packages or broaden advertised interoperability. Handle a future unknown provider entry through the defined generic path, not an unbounded remote registry.

## Milestone 1 — Canonical Project prompt and provider content

Extend the existing prompt builder to support exact public Project identity while preserving existing generic recipe users. Document free-text idea as user-provided context; no hidden tool instructions or guarantee about executing untrusted text. Review current official instructions and trim displayed copy through progressive disclosure without dropping prerequisites. Keep one provider array/source per entry and recorded review date.

**Validate:** prompt names the actual existing Project/ID; no create instruction, internal ID or capability secret; absent idea yields useful identity-only prompt; unchanged generic Guide recipes retain their intended semantics.

## Milestone 2 — Compose one compact interaction

Build the three action groups from existing controls. Reuse copy fallback and provider disclosure; don't introduce a second global flow state. Wire Already connected as local explanation visibility only. Replace duplicated long destination-handoff guide with this panel, leaving stage selection to 367. Preserve account/Project scoping and keyboard focus across selection without moving focus on unrelated refresh.

**Validate:** selected provider changes the correct instructions, copy/open produce no backend mutation, Already connected never reports verified connection, and every path reaches a usable prompt without another create action.

## Milestone 3 — Real interaction, privacy and visual proof

Review actual Project setup on desktop/mobile and both themes with the same synthetic names and states as 361. Test clipboard denial/unavailable API, long names/multiline idea, provider not available on the current client, external link return and account/Project change during pending feedback. Assert no private text in storage/history/URLs/reporting or API request; no preview/ensure/provider probe on mount.

Update Guide entry points to link to create-first or an existing Project appropriately; remove only now-unused four-step destination markup, not legitimate documentation content. Extend the local reference using the actual panel with synthetic data. Update current setup/experience docs when implemented and remove debug traces/assets before final checks.

## Failures / verification

Clipboard failure -> explicit manual-copy fallback, not silent Copied. Unavailable provider setup -> accurate restriction plus another supported/generic path, not fake one-click success. Selection change -> no private idea leak to a provider URL. Missing Project read -> existing loading/error at caller, no fabricated ID. User skips explanations -> panel remains honest and reopenable. Unsupported current provider API -> do not implement speculative connector calls.

Selected guide/prompt/copy/panel tests and explicit local browser are the inner loop. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

No real provider account sign-in/LLM spend or hosted setup certification is required for guidance/UI. Such tests remain their explicit owners; report instruction research separately from observed interoperability.

## Acceptance criteria

- [x] one concise actual-component choose/connect/prompt panel replaces duplicated destination instructions;
- [x] existing canonical guide/config/copy/prompt owners are reused with current primary-source guidance;
- [x] prompt selects the exact existing public Project and optional private context never leaves approved transient boundaries;
- [x] copy/open/Already connected never fabricate connection, development, creation or runtime success;
- [x] keyboard/mobile/clipboard/restriction/long-content states were actually reviewed and tested;
- [x] no new service, provider polling, credential input or global state framework; docs/final gates/residues complete.

## Stop / completion report

Stop at the reusable panel; do not implement provider installation or stage tracking.

```text
Canonical components/data reused and dead duplication removed:
Provider official sources/review dates versus tested interoperability:
Project prompt/public identity/idea privacy:
Actual visual/copy/keyboard/failure review:
No API/provisioning/false-connection evidence:
Focused and complete checks, docs:
Debug residues removed / retained with owner / unresolved:
```

## Execution notes — 2026-10-09

Docs impact: first-project-experience.md + control-panel-frontend.md + design-system.md; same feature/state/transport ownership, new presentation and exact prompt copy.

Authoritative path: authorized Project Query → account/Project-keyed ProjectAgentSetup; shared guides/config/prompt/CopyBlock. No durable mutation, race or retry semantics added. User context is untrusted memory-only text. Clipboard completion is fenced by mounted ownership and keyed replacement.

Research: reviewed all existing official guide links on 2026-10-09. OpenAI's current connect/test documentation uses Plugins → Add custom MCP server, so the older developer-mode menu step was removed. Claude documents Free/Pro/Max/Team/Enterprise with Free one-connector and organization administration restrictions. Gemini still documents web-only creation, personal US/18+/English/Keep Activity restrictions. Other uses the existing MCP transport specification; these are documented instructions, not observed hosted VibeEasy interoperability. Pinned React 19/Base UI 1.8 APIs and existing native copy/link behavior reused; no dependencies added.

First failure: focused panel fixture accidentally used literal backslash-n in JSX, and lacked explicit jest-dom matchers; corrected the fixture/import, no product change. Full control-panel tests then exposed three old provider-button assertions after native radio conversion. Hypothesis: test selectors/keyboard action describe the retired control; update to radio checked state/Space without dropping assertions. Focused Guide/creation/panel proof already passed.

Costly-run checkpoint: final package/full deterministic gates answer whether the cleaned candidate preserves all repository owners; focused tests cannot cover unaffected package/type/build/static owners. Local browser review answers actual native radio/focus/reflow/copy behavior in desktop/mobile light/dark and compiled consumer; jsdom cannot prove rendering. Targets are local synthetic fixtures only, no hosted account or provider resources; owned browsers/Vite servers use finally teardown and temporary captures are inspected then removed. No deployment/reset/LLM spend.

Browser first failures were in the presentation harness: esbuild injected a `__name` helper into a nested clipboard fake serialized into Chromium; replaced it with actual native clipboard permissions and an unavailable-API fallback. The broader current design reference then reached a stale pre-365 receipt fixture (unexpected passive workspace GET after creation); updated its authorized GET identity and cold workspace response, asserting direct canonical destination/Project-heading focus and confirmation rather than the retired receipt. No product timeout, retry or auth changes. Each failure returned to its owning fixture boundary.

Rendered review: inspected actual-component captures at 1440px and 375px in both themes using the same long synthetic name, quotes/Unicode and multiline context. Compact single-row/wrapping radios replace tall choices; separators establish three groups, only one provider expands, short viewport actions use document scroll and prompt wraps without horizontal clipping. No new palette or generated-application presentation. The full explicit reference/compiled browser matrix passed at 1440/375/320/640px in light/dark, including Project destination, keyboard skip/reopen/focus, native copy/fallback and inherited Form/iframe/Live/account regressions. Captures and temporary entry script are removed after inspection; no provider resources.

## Completion evidence

- Reused guides.ts, canonical assistantConnectionUrl, buildProjectPrompt and CopyBlock; extracted shared native AssistantChoices/AssistantInstructions and composed ProjectAgentSetup. Removed the destination's duplicated prompt/Guide markup and the tall choice-button grid. Exact public ID, escaped name and optional private context come from the existing authorized Query/scoped handoff; generic Guide recipes still work.
- Official source fields/review dates are in guides.ts (2026-10-09): [OpenAI](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [Gemini](https://support.google.com/gemini/answer/17209137), [MCP transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports). Only local guide/copy/link behavior was tested; hosted provider account sign-in, publication and LLM interoperability were not executed and remain independent task owners.
- Selected Guide/creation proof: 32/32; panel identity/escaping/no-fetch/manual fallback/replacement proof: 3/3; affected Projects/Guide tests: 14/14. Full control-panel suite: 16 files, 233 tests. Typecheck and normal build passed.
- Explicit design-reference Chromium command passed at 1440/375/320/640px in both themes, actual panel plus compiled Project overview/creation/Guide/shell/Form/iframe/Live regression and production-reference exclusion. Separately added popup/return assertions passed focused with a synthetic external response; no real provider was contacted. Inspected four actual panel captures (desktop/mobile light/dark). Existing scoped creation tests cover refresh identity-only, private idea clearing, account replacement and lost-response/route recovery.
- Fresh `corepack pnpm check --force`: 32/32 tasks successful, zero cached, 1,893 Vitest tests, 3m6.5s. Includes affected package tests/type/build, real local PostgreSQL, Worker runtimes and deterministic static gates. Explicit docs:check and check:architecture also passed; no acceptance waived. Existing build chunk-size notice remains informational.
- Docs impact: updated first-project-experience.md, control-panel-frontend.md, design-system.md and testing.md to describe current setup and its explicit browser boundaries. Parent remains open for 367–368.
- Debug residues: temporary screenshot/review scripts and captures removed; owned browser contexts/Vite listeners closed in finally; no hosted resources, credentials, instrumentation, bypasses or unresolved cleanup. Bounded redacted first-failure evidence is preserved above; temporary command logs removed after recording results. Final tracked/untracked audit contains only intended product/test/docs/task changes.

Next executable: 367. No provider installation or stage tracking implemented.
