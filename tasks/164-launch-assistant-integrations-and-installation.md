# Task 164 — Launch assistant integrations and installation

**Priority:** P0 — launch requirement
**Type:** Parent Plan / Release Gate — do not assign as one implementation task.

## Goal

Launch VibeEasy with verified ChatGPT, Gemini, and Claude integrations whose ordinary installation flow minimizes manual technical setup.

## Why now / dependency

The completed Task 157 guide currently sends ChatGPT users through developer mode, manual connection naming, URL copying, OAuth, and tool selection. That is unsuitable as the primary consumer launch journey. Direct human decision: ChatGPT, Gemini, and Claude are all supported at launch. Preserve completed Tasks 157–158; this is new follow-up work.

## Task-size gate

Three independent host research/review/credential tracks plus shared UI work cannot fit one executable task. Execute the template-based children below separately. Host review/publication is an external release dependency, not a reason to leave an implementation agent waiting indefinitely or to call submitted work published.

## Locked decisions / invariants

- Support means observed VibeEasy interoperability through a named host surface, not a guide based only on documentation.
- Prefer a published directory integration or official installation link that eliminates manual endpoint entry and developer settings where the host supports it.
- Users retain installation, sign-in, consent, and host-required approvals. Do not promise zero-click authorization or bypass account/workspace policy.
- Manual MCP setup belongs under Advanced setup when a verified simpler path exists. Where a host requires manual setup, disclose that truthfully and record the launch UX constraint.
- Use the existing remote MCP and Better Auth OAuth boundaries; all clients reuse canonical Project/workspace services and the Task-158 conversation contract. No client-specific business semantics or embedded paid inference.
- Production connections use canonical public HTTPS coordinates. Localhost/tunnels are development-only; never present them as normal hosted-client setup.
- Keep host availability, account/region restrictions, supported surfaces, official sources, review date, observed evidence, and release approval status explicit.

## Executable sequence

1. [ ] [165 — ChatGPT installable plugin package](165-chatgpt-installable-plugin-package.md).
2. [ ] [166 — Claude launch installation](166-claude-launch-installation.md).
3. [ ] [167 — Gemini launch installation](167-gemini-launch-installation.md).
4. [ ] [168 — Launch assistant onboarding](168-launch-assistant-onboarding.md), after the preceding tasks establish actual installation paths.

Each provider child produces one reviewable preparation/evidence outcome. Split newly discovered protocol/auth changes into narrow follow-ups before implementation; do not expand a child into publication, an auth redesign, and UI work together.

## Release acceptance

- [ ] ChatGPT production plugin is approved/published and its actual listing/install → OAuth → create/select Project → source edit → preview → checkpoint journey passes without developer mode/manual endpoint configuration.
- [ ] Claude production installation path passes the same development journey on the declared supported account/surface; directory approval/publication is complete if that path requires it.
- [ ] Gemini production installation path passes the same development journey on the declared supported account/surface; directory approval/publication is complete if that path requires it.
- [ ] All three appear in default onboarding with honest eligibility and the simplest verified host-supported setup. Manual setup is disclosed where unavoidable.
- [ ] A fresh chat resumes the same Project through its brief/source. Reuse Task 35 for broader product, cross-assistant, mobile, and production-deployment acceptance; do not claim these from package validation.
- [ ] No localhost connection URL, fabricated Connected state, or unverified one-click claim appears in production onboarding.

## Failure routing / stop condition

Capture host rejection, unsupported eligibility, unknown submission outcome, or interoperability failure with redacted evidence. Inspect existing submission status before retrying. Route a defect to its existing owner through the smallest executable follow-up, rerun that host journey, and keep the gate open. An unsupported host is a launch blocker requiring a human product decision; never silently substitute another assistant or mark the requirement complete.

Stop when all three launch journeys and the shared onboarding are proven. External approvals still pending mean the release gate is pending, even if preparation tasks are complete.

## Research starting points

As of 2026-10-01, official OpenAI [publication](https://developers.openai.com/plugins/deploy/submission) supports a plugin package containing an MCP connection and review before publication. Its [testing guide](https://developers.openai.com/plugins/deploy/connect-chatgpt) describes developer-mode setup and public HTTPS/tunnels. This does not establish VibeEasy approval or interoperability. Claude and Gemini distribution mechanisms must be researched independently; do not assume OpenAI's mechanism applies to them.

## Documentation impact / completion report

This plan records future work; active architecture remains unchanged. Report per host: official mechanism, supported account/surface, artifact, submission/review/publication state, observed journey, limitations, tests, docs impact, and unresolved launch blockers. Secrets, tokens, and customer source stay out of evidence.
