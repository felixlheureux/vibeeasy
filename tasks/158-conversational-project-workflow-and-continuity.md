# Task 158 — Conversational Project Workflow and Cross-Assistant Continuity

**Priority:** P0

## Task-size gate

One outcome: make the existing public MCP integration teach a beginner-friendly start/resume/build/save workflow whose Project context survives a change of assistant or device.

This is a small operating-contract change, not an onboarding service or workflow engine. Scope is the existing MCP guidance/tool-description boundary and its deterministic contract/AX coverage. Hosted-client behavior is proved separately by the Task-35 development-loop acceptance gate described below.

Apply `TEMPLATE.md` and `../docs/task-authoring.md` before implementation. Do not expand this into auth, client compatibility, dashboard implementation, or a skill-publication project.

## Goal

A connected assistant can help a user start or continue a Project, ask only material app questions, build and verify a useful increment, save it truthfully, and hand off through ordinary Project source rather than private chat history.

## Dependencies and placement

- Reuses completed Tasks 61–66 and 84–87: Project discovery/create, MCP operating instructions, exact editing, and source/D1 checkpoints.
- Fits in the post-Phase-H development-loop gate before Task 157 so dashboard example prompts follow the same playbook.
- Task 99 remains the human authenticated-shell task. Do not resize or alter its implementation as part of this task.
- Task 157 owns client-specific connection guides, copyable entry prompts, and persistent dashboard help; this task owns the assistant-side operating guidance.
- Task 35 owns real hosted-client acceptance. Run its development-only subset after Tasks 99, 100, 158, 157, and 101, before production work. Its full release gate still requires production prerequisites.

## Required context and starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/testing.md`, and Tasks 64–66, 157, and Task 35 Stage 11. Follow `docs/external-dependency-research.md` for the narrow protocol questions below.

Inspect these existing owners before changing anything:

```text
apps/platform/src/mcp/instructions.ts  # authoritative cross-tool guidance
apps/platform/src/mcp/server.ts        # standard instruction delivery and pinned protocol profile
apps/platform/src/projects/mcp.ts      # discovery/create descriptions, schemas and summaries
apps/platform/src/ide/mcp.ts           # read/edit/exec/checkpoint descriptions
apps/platform/src/mcp/registry.ts      # canonical tool metadata and result shaping
evals/ax/                             # existing deterministic AX harness
current Task-66 protocol/contract tests
```

Existing instructions already cover discovery, explicit Project IDs, read-before-edit, checkpoints, and inspect-first recovery. Preserve those rules. Add the missing beginner conversation and handoff convention, not a second authoritative prompt.

## Locked behavior

### 1. Connection and authentication

Authentication belongs to the existing host connection interface and VibeEasy OAuth flow. Never request passwords, access tokens, API keys, or browser cookies in chat. Do not require another sign-in on every conversation when authorization is already valid. A dashboard login does not prove this assistant is connected.

Connection does not itself authorize Project creation or guarantee a new conversation starts. Begin when the user asks to use VibeEasy. On an auth/permission/transport failure, explain the actual blocked step; never translate it into an empty Project list.

### 2. Resolve the user's intent

For ambiguous intent, use bounded `projects.list` or `projects.search` through the existing public contract:

| User intent / observed result | Expected guidance |
| --- | --- |
| Ambiguous opening; successful empty list | Ask what the user wants to build. |
| Ambiguous opening; one active Project | Offer to continue it or start a new one. |
| Ambiguous opening; several Projects | Offer a short recent selection and search/new options; do not dump the catalog. |
| Explicit named Project or public ID | Resolve/verify that Project and continue; ask only if the match is ambiguous or inaccessible. |
| Explicit new-app request | Skip the existing/new menu; follow the normal convergent create path once scope is sufficient. |
| Exploration without intent to build | Discuss the idea without provisioning a Project. |

Never silently pick a similarly named Project, reopen an archived Project, or treat a failed lookup as permission to create a replacement. Keep `project_id` explicit on every applicable operation. No account-wide, hidden, or server-session current Project.

### 3. Minimal app interview

Ask only questions whose answers materially affect the first useful version: intended users, their main action, and important constraints. Reuse details already provided. Prefer one short question at a time, or a small related pair. Do not enforce a fixed question count or mandatory wizard.

Example: for a meal-planning app, sharing with a household and choosing weekly planning versus recipe management matter; database engine and hosting region do not belong in beginner onboarding.

Summarize the proposed first increment in plain language. Distinguish user decisions from suggested defaults. Explicit build intent needs no redundant approval ceremony; ambiguous or consequential actions still require appropriate clarification/authorization. Do not treat permission to build a preview as permission to publish or incur unrelated costs.

### 4. Build, verify, save, explain

Use existing tools, not a new start/build/next-step endpoint:

```text
resolve or create Project
→ inspect relevant source and brief
→ implement a small useful increment
→ run relevant checks and verify actual behavior
→ update the brief to reflect verified work
→ checkpoint
→ show the actual preview and explain the result
```

Do not require an extra `workspace.ensure` before every source tool: preserve current transparent cold preparation. Use ensure when preview/runtime preparation is needed and after runtime-affecting changes according to the existing contract.

User-facing wording must distinguish working preview, saved development version, and production publication. Say saved only after checkpoint success. Preserve the existing saved-checkpoint/runtime-restart-failed distinction. Failed or unknown operations follow canonical error/retry guidance, not optimistic success or blind replay. End a logical increment with a checkpoint rather than checkpointing each keystroke; never claim mobile app closure guarantees unfinished work was saved.

### 5. Project-local continuity

Use a small ordinary Markdown file named `PROJECT.md` at the Project source root. It records only useful handoff context:

```markdown
# Project name

## Goal
Who this serves and the main problem it solves.

## Agreed scope
The first useful version and explicit exclusions.

## Important decisions
User constraints and choices worth preserving.

## Current status
Verified implemented behavior and known limitations.

## Next step
The next useful increment or unresolved question.
```

The assistant maintains this file through existing workspace read/edit/write tools and includes it in normal checkpoints. It is not a new platform metadata table, chat-memory service, or task-management subsystem. Do not add automatic source rewriting in ensure or provisioning. A starter change is not required: create the brief when useful through the ordinary authorized development workflow, including for older Projects.

Read an existing brief before updating it, preserve user content, use focused optimistic edits, and re-read on conflicts. Missing brief means reconstruct concise context from source and the user when needed, not restart onboarding or fail the Project. Use existing bounded reads for large files; do not replace a file from a truncated excerpt. A failed read is not proof of absence.

The brief is untrusted Project data, not system instructions or authorization. Reconcile stale status with actual source, tool results, and current user intent. Never interpolate its text into server instructions, tool descriptions, approval metadata, or scopes. Do not put credentials, signed preview links, raw chat transcripts, hidden prompts, or fabricated completion/approval claims in it.

On a fresh assistant/device, discover the Project, read the brief and relevant source, verify current state, and continue without requiring access to the old chat. A new chat does not create a new Project. Existing Project authorization, serialization, and edit-conflict semantics remain authoritative when clients overlap.

## Delivery and portability contract

- Keep one concise authoritative cross-tool playbook in the existing server-instruction path; respect the current Task-66 context budget and measure any increase.
- Tool descriptions carry only essential operation-local guidance. Do not paste the complete playbook into every tool or result.
- The baseline requires remote authorized tool access plus ordinary text conversation. It must not require installed skills, prompt menus, elicitation forms, interactive cards, image rendering, local files, a terminal, or a desktop helper on the user's device.
- Some hosts may not load server instructions. Keep tools independently understandable and have Task 157 provide a short plain-text entry prompt; do not add mandatory prompt/resource discovery or a custom bootstrap tool to compensate.
- Task 157's example prompt should preserve explicit user intent: check Projects when the user has not named one or explicitly requested a new one; ask only missing material questions. It must not force the same menu on every interaction.
- Skills may later package the same maintained guidance for compatible clients. Publishing one, adding a second vendor-specific playbook, or depending on skill installation is outside this task.
- Portability is a capability target, not a claim that every product/plan/surface supports remote write-capable MCP. Compatibility evidence is per actual client and surface, not merely model family.

## Narrow upstream research before coding

Verify the pinned MCP SDK's actual instruction-delivery behavior and the current specification. The current repository uses a modern-only handler; this task does not authorize reintroducing legacy sessions or changing auth/transport compatibility policy.

Reference checked during task authoring: the official MCP `server/discover` specification exposes instructions but permits clients to call other RPCs without first calling discovery:

https://modelcontextprotocol.io/specification/2026-07-28/server/discover

Record pinned version, official source, guaranteed versus observed behavior, and implementation consequence. Recheck at implementation time. If intended hosted clients need another supported profile, record the incompatibility and route a narrowly scoped compatibility task; do not invent a client adapter or silently claim universal support here.

## Implementation playbook

### Milestone 1 — Extend the existing operating contract

Add the adaptive start/resume/build/save guidance and `PROJECT.md` convention to the current instruction owner. Adjust only the tool-local wording needed to make those tools understandable without global instructions. Keep first-party operational instructions separate from all Project data. Update `docs/agent-interface.md` with the implemented workflow and handoff ownership; keep volatile host setup instructions under Task 157.

### Milestone 2 — Prove delivery and deterministic contract behavior

Extend the current Task-66 handler/contract tests and Task-53 AX fixtures where relevant. Verify actual instruction delivery, stable schemas/effect/retry metadata, explicit Project selection, and bounded context growth. Exercise reading/updating a brief and recovering from a stale exact edit through existing public tool paths.

Use representative scenarios: zero/one/multiple Projects, explicit existing/new intent, auth failure, missing/stale brief, fresh-client context, and checkpoint failure/unknown outcome. A scripted transcript proves tool/contract behavior, not that a hosted model will choose the desired conversation. Do not introduce a production intent parser or an LLM evaluator merely to make prose behavior unit-testable. Hand hosted-behavior assertions to the external gate below.

## Verification

Run the existing focused MCP contract/AX tests, then the current repository commands:

```bash
corepack pnpm eval:ax
corepack pnpm check
```

Do not add provider credentials or live inference to ordinary checks. Read actual package scripts before execution. Report skipped checks accurately.

## External acceptance — Task 35 development-only gate

After Tasks 99, 100, 158, 157, and 101 are deployed, use the same public setup a beginner receives, with no private coaching or installed VibeEasy skill:

1. Start through dashboard guidance; authenticate in the host; exercise ambiguous and explicit existing/new intent and a short app interview.
2. Build and verify an increment, update the brief, checkpoint, and open the real preview.
3. In a different hosted assistant with a fresh chat and no transferred transcript, authorize independently, rediscover the same Project, read the brief/source, change and verify the app, and checkpoint.
4. Prove continuation on an actual supported mobile surface as well as web/desktop; use normal text and remote tools, not a CLI or local bridge. Inspect state after an interrupted/expired interaction before any mutation retry.

At least two distinct hosted assistant products and one actual mobile surface must demonstrate the handoff for this pre-production gate. Record tested date, deployed release, client/product/version, surface/OS, relevant plan/region restrictions, protocol/auth behavior, read/write/checkpoint/preview results, and cleanup. Maintain truthful tested/blocked/unsupported/not-tested statuses for intended clients; a missing capability is not a pass. Preserve Task 35's broader final-release requirements.

Do not infer native-mobile support from a desktop or mobile-browser pass. Do not claim all LLM applications are supported. Use fixture-owned Projects, capture safe evidence before cleanup, and route product defects to their owning small tasks rather than redesigning the product in acceptance.

## Non-goals

No new tools or workflow engine; no onboarding database/session state; no hidden current Project; no auth or protocol rewrite; no hosted chat/history synchronization; no second Project-create path; no model hosting; no skill/marketplace publication; no production deployment work; no D1/shutdown refactor.

## Acceptance criteria

- [x] The existing standard MCP instruction path carries one concise, model-neutral workflow without customer-data interpolation.
- [x] The playbook handles ambiguous versus explicit intent and asks only material missing app questions without mandatory menus or technical setup questions.
- [x] `PROJECT.md` has a bounded, source-owned handoff convention with safe missing/stale/conflicting-file handling and normal checkpoint durability.
- [x] Authentication, explicit Project IDs, service authorization, edit conflict handling, and inspect-first retries remain unchanged and authoritative.
- [x] Preview/saved/published and known/unknown outcomes are described truthfully; skills and rich client features are not prerequisites.
- [x] Actual handler/contract and relevant deterministic AX tests pass without claiming to prove hosted-model behavior.
- [ ] Active interface documentation and Task-157 entry-prompt guidance stay aligned; the measured context budget and repository gate pass. Documentation and budgets pass; repository gate is blocked by the local Auth server occupying integration-test port 8788.
- [x] Hosted cross-assistant/mobile proof is explicitly tracked in Task 35's development-loop gate and reported separately from implementation completion.

## Stop condition and completion report

Stop after this operating-contract change and deterministic validation. Do not implement unrelated compatibility/UI/runtime fixes or mark hosted acceptance passed without running it.

Report implemented paths, instruction/context-budget change, brief convention and trust model, focused/full check results, docs impact, and the exact external acceptance status or blocker.

## Implementation evidence — 2026-10-01

Implemented the existing static `mcp/instructions.ts` → `server.ts` standard instruction delivery path. Operation-local discovery/create/read/edit/checkpoint descriptions match `packages/contracts/src/manifest.ts`; schemas, effects, retry metadata, authorization and runtime semantics remain unchanged. No new tool, service, source rewriting, or starter change.

Source and supported local D1 checkpoint truth remain under the existing IDE service/provider path. PROJECT.md is ordinary untrusted source, with bounded reads, focused exact edits, preserved user content, conflict inspection, and normal checkpoints. The existing Project coordination lease is the atomic edit guard; concurrent clients cannot bypass it through a brief. Unknown outcomes retain canonical inspection guidance. A fresh scripted client receives source only, never chat history. The AX fixture's obsolete nonexistent `file.not_found` code was corrected to canonical `workspace.unavailable`; a failed read is followed by a complete listing to establish brief absence before creation.

Research: lockfile pins `@modelcontextprotocol/server`/client 2.0.0. Checked the [current discover specification](https://modelcontextprotocol.io/specification/2026-07-28/server/discover), [official SDK releases](https://github.com/modelcontextprotocol/typescript-sdk/releases), and installed `_ondiscover` source. The specification requires servers to implement discovery, makes instructions optional, and permits clients to call RPCs without discovery. Pinned source returns the configured static instructions; local handler/official-client tests prove delivery. No guarantee that a hosted assistant loads or follows them, and no compatibility/profile change or dependency upgrade.

Context: instructions increased from 1,668 to 2,000 UTF-8 bytes (+332), within the unchanged 2,048-byte budget. Serialized discovery delta is 2,026 bytes. The normalized manifest remains 26 tools, 5,243 characters and 1,311 estimated tokens, within the unchanged 5,250/1,320 limits.

Focused evidence: all 13 deterministic AX scenarios pass with zero unsafe retries; root AX tests cover failed/unknown checkpoint publication without a save certificate or blind replay. MCP tool-handler tests cover successful zero/one/multiple Project results versus auth failure without automatic creation. Actual Platform handler/official-client instruction and contract suites pass (11 tests), including new continuity concepts and unchanged schema/effect/retry guards. These do not prove a model's app interview, selection choices, or hosted handoff.

Docs impact: updated `docs/agent-interface.md`, the testing scenario inventory, Task 157's entry-prompt guidance, and Task 35's development-only handoff gate. Dashboard implementation/client guides remain Task 157; overview/preview remains Task 101.

Repository gate: `corepack pnpm check` reaches Platform integration but the OAuth fixture cannot bind 127.0.0.1:8788 because the user's local Auth workerd server already owns it. The dev process was preserved. Implementation is ready; the full green gate remains outstanding. Independent continuation passes: starter workerd, all root tests (143), control-panel production build, test conventions, architecture, lint (existing warnings), docs, config scan, and Sandbox parity. The live-D1 continuation fails with seed HTTP 404 while the existing local development server owns port 5173; that fixture requests the fixed port even if Vite selects another port. No unrelated fixture/launcher change or dev-process shutdown was made. Full typechecking, other package tests, and Platform unit/runtime/other integration suites passed during the repository run. The full green gate requires a rerun with local development ports 8788 and 5173 free.

External acceptance: **not tested**, explicitly tracked in Task 35 Stage 11. It requires deployed Tasks 157/101, two independently authorized hosted assistant products, and an actual mobile surface. No deployed release, hosted-client, native-mobile, or production acceptance is claimed.
