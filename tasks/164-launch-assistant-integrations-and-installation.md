# Task 164 — Launch assistant integrations and installation

**Priority:** P0 — launch requirement
**Type:** Parent Plan / Release Gate — do not assign as one implementation task.


## Assignment and completion contract

Parent plan / audit index; not an executable implementation task.

Independent launch prerequisite, outside automatic queue admission. Current official support is ChatGPT and Claude under [427](427-supported-assistants-connect-guidance.md).

Executable children use [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md): stable ACs, explicit scope/owners/failure proof, required gates, and the exact task-filename commit subject followed by push and remote verification. This index does not create a second implementation or acceptance authority.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups. Parent closure requires all owned child outcomes and integrated gates, with exact limitations preserved. A planning-only update commits/pushes its own descriptive change; it never checks implementation criteria as passed.

Maintain a concise continuation record: completed children/criteria, exact blocker/question and resolution owner, evidence/candidate, owned resources, remaining work and safe next action. Preserve failed/unrun results and all previously scoped human deferrals.

## Goal

Launch VibeEasy with verified ChatGPT and Claude integrations whose ordinary installation flow minimizes manual technical setup.

## Why now / dependency

Task 157 established the guide; completed [400](400-refresh-assistant-connection-guide-and-direct-links.md) and [427](427-supported-assistants-connect-guidance.md) supersede its original setup instructions and support matrix. Inspect those current owners rather than restoring the old developer-mode journey. The remaining launch outcome is verified host-native installation and actual interoperability. ChatGPT and Claude are officially supported; the Gemini onboarding proposal is removed. Preserve completed Tasks 157–158, 400 and 427; this is new follow-up work.

## Task-size gate

Two active host research/review/credential tracks plus shared UI work cannot fit one executable task. Execute the template-based children below separately. Host review/publication is an external release dependency, not a reason to leave an implementation agent waiting indefinitely or to call submitted work published.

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
3. [ ] [168 — Launch assistant onboarding](168-launch-assistant-onboarding.md), after 165 and 166 establish actual installation paths.

Each provider child produces one reviewable preparation/evidence outcome. Split newly discovered protocol/auth changes into narrow follow-ups before implementation; do not expand a child into publication, an auth redesign, and UI work together.

## Release acceptance

- [ ] ChatGPT production plugin is approved/published and its actual listing/install → OAuth → create/select Project → source edit → optional local native verification → checkpoint → confirmed Live release journey passes without developer mode/manual endpoint configuration.
- [ ] Claude production installation path passes the same development journey on the declared supported account/surface; directory approval/publication is complete if that path requires it.
- [ ] Both supported hosts appear in default onboarding with honest eligibility and the simplest verified host-supported setup. Manual setup is disclosed where unavoidable.
- [ ] A fresh chat resumes the same Project through its brief/source. Reuse Task 35 for broader product, cross-assistant, mobile, and production-deployment acceptance; do not claim these from package validation.
- [ ] No localhost connection URL, fabricated Connected state, or unverified one-click claim appears in production onboarding.

## Failure routing / stop condition

Capture host rejection, unsupported eligibility, unknown submission outcome, or interoperability failure with redacted evidence. Inspect existing submission status before retrying. Route a defect to its existing owner through the smallest executable follow-up, rerun that host journey, and keep the gate open. An unsupported host is a launch blocker requiring a human product decision; never silently substitute another assistant or mark the requirement complete.

Stop when both supported-host launch journeys and the shared onboarding are proven. External approvals still pending mean the release gate is pending, even if preparation tasks are complete.

## Research starting points

As of 2026-10-01, official OpenAI [publication](https://developers.openai.com/plugins/deploy/submission) supports a plugin package containing an MCP connection and review before publication. Its [testing guide](https://developers.openai.com/plugins/deploy/connect-chatgpt) describes developer-mode setup and public HTTPS/tunnels. This does not establish VibeEasy approval or interoperability. Claude distribution must be researched independently; do not assume OpenAI's mechanism applies to them.

## Documentation impact / completion report

This plan records future work; active architecture remains unchanged. Report per host: official mechanism, supported account/surface, artifact, submission/review/publication state, observed journey, limitations, tests, docs impact, and unresolved launch blockers. Secrets, tokens, and customer source stay out of evidence.
