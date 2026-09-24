# Task 53 — Deterministic AX Harness Foundation

**Priority:** P0 — implement after Task 39

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: provide a reusable, deterministic Agent Experience (AX) evaluation harness with scripted/reference client and 8–12 baseline scenarios.

Expected size:
```text
- 2 tightly coupled boundaries: harness driver + deterministic scenario corpus
- 2 implementation milestones
- one evaluation failure model
- one reviewable PR-sized diff
```

Real hosted-client interoperability is validated later during Task 35 under eligible hosted accounts/environments; Task 53 operates strictly without an LLM or external API keys.

## Goal

Build a reproducible, deterministic evaluation harness that tests whether client agents can discover, call, recover from, and complete coding workflows using VibeEasy's public MCP interface.

It operates without an LLM using:
- scripted/reference clients
- deterministic tool-call sequences
- synthetic fixture projects
- public MCP contract execution
- schema/result/retry assertions
- metrics: tool calls, retries, conflicts, payload size, unsafe retries

Do not add:
- OpenAI SDK, Anthropic SDK, Gemini SDK
- local inference engine or model router
- API-key requirements or paid-model CI
Normal `corepack pnpm check` remains fully deterministic and independent of external LLM availability.

When complete:
```text
- deterministic harness drives MCP tools via public client protocol
- 8–12 baseline scenarios test core workflows:
  * read → edit
  * stale edit → read → retry
  * ambiguous edit recovery
  * edit → exec/test
  * edit → checkpoint
  * whole-file fallback
  * avoid unnecessary write
  * two related edits in project
- structured metric records: tool calls, payload context bytes, conflict recovery, task success
- zero external API keys required; runs deterministically during local validation
```

## Why now / dependency

Task 39 delivers the `workspace.edit` primitive. Before adding Browser/Code/Deployment capabilities, we need an objective harness to evaluate interface efficiency and conflict recovery without paid API dependencies.

## Implementation Milestones

### Milestone 1 — Evaluation Harness Framework
- Create harness in `evals/ax/` or `scripts/ax/`:
  - Fixture app workspace setup and reset.
  - Mock/scripted agent driver sending standard MCP requests.
  - Metric collector recording: tool selections, argument validity, payload bytes, conflict count, recovery success.

### Milestone 2 — Initial Scenario Corpus & Verification
- Implement 8–12 baseline scenarios using stable current primitives.
- Deterministic test verifying the harness and scenario runner.
- Document runner commands in `docs/local-development.md`.

# Acceptance Criteria

- [ ] Deterministic AX harness runs without external model credentials;
- [ ] 8–12 baseline scenarios pass deterministically;
- [ ] Metrics (tool calls, context bytes, conflict recovery) are accurately captured;
- [ ] `corepack pnpm check` is green.
