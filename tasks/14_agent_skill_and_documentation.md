# Task 14: Agent Skill, Repository Documentation & OpenAPI Engine

**Target Milestone:** Checkpoint 2  
**Architecture References:** Sections 38, 67, 74, 75, 76  
**Prerequisites:** Task 10, Task 11, Task 13  

---

## 1. Objective

Create the authoritative Agent Skill (`agent/skill/SKILL.md` and rules), comprehensive developer and architecture documentation in `docs/` and root markdown files (`AGENTS.md`, `README.md`, `CONTRIBUTING.md`), and the OpenAPI v3 specification with automated code generation via pinned `oapi-codegen`.

---

## 2. Technical Requirements & Invariants

### 2.1 Agent Skill (`agent/skill/SKILL.md`)
Treat the Agent Skill as product code. It teaches external coding agents how to interact with VibeEasy:
1. **Tool Invocation:** How to invoke `apps.*`, `artifacts.*`, `sandbox.deploy`, `operations.get`, and `logs.search` via MCP stdio.
2. **Artifact Packaging:** Rules for building customer applications, generating `manifest.json`, and packaging `.tar.gz` archives.
3. **Migration Guidelines:** Rules for generating non-destructive Drizzle schema migrations.
4. **Self-Healing Loop:** How to inspect failed operations, query runtime logs using `logs.search`, fix broken code, and re-execute deployment idempotently.

### 2.2 AGENTS.md Repository Rules
Must incorporate the exact rules defined in Architecture Sections 75 & 76:
- Domain services never return Echo HTTP errors.
- Expected failures use `apperror.Error`; unexpected failures use `fmt.Errorf("context: %w", err)`.
- Never expose raw database or provider errors.
- Async operation failures belong on the operation object.
- Never log credentials, tokens, secrets, or payment data.
- `./dev.sh` is the default local launcher.
- Normal local development must not require AWS or Cloudflare credentials.
- `make check` approximates CI.

### 2.3 Documentation Structure
```text
README.md
AGENTS.md
CONTRIBUTING.md
docs/
├── architecture.md
├── backend.md
├── local-development.md
├── errors.md
├── operations.md
└── app-standard.md
```

### 2.4 OpenAPI Specification & Generation
1. API contract defined in `api/openapi.yaml`.
2. Generate server interfaces and types using pinned `oapi-codegen`.
3. Transport Boundary Invariant: Generated types stop at HTTP handlers and never replace runtime request validation via `validator/v10`.

---

## 3. Package Structure

```text
api/
├── openapi.yaml
└── oapi-codegen.cfg.yaml
agent/
└── skill/
    ├── SKILL.md
    └── rules/
        ├── migrations.md
        ├── artifacts.md
        └── debugging.md
docs/
├── architecture.md
├── backend.md
├── local-development.md
├── errors.md
├── operations.md
└── app-standard.md
```

---

## 4. Implementation Subtasks

- [x] **14.1 Implement `agent/skill/SKILL.md`:**
  - Frontmatter: name `vibeeasy-agent`, description of platform capabilities.
  - Step-by-step instructions for:
    - Creating and inspecting apps.
    - Packaging artifacts with versioned `manifest.json`.
    - Deploying to sandbox with required `idempotency_key`.
    - Polling `operations.get` until terminal status.
    - Inspecting step errors and searching logs on failure.
  - Specialized rule files in `agent/skill/rules/`.

- [x] **14.2 Write Root Repository Files (`AGENTS.md`, `README.md`, `CONTRIBUTING.md`):**
  - Populate `AGENTS.md` with error rules, DX rules, and architectural invariants.
  - Populate `README.md` with architecture overview and quickstart (`make setup`, `./dev.sh`).
  - Populate `CONTRIBUTING.md` with PR guidelines, linting, and testing workflows.

- [x] **14.3 Author Comprehensive Architecture Guides (`docs/`):**
  - Write `docs/architecture.md`, `docs/backend.md`, `docs/local-development.md`, `docs/errors.md`, `docs/operations.md`, `docs/app-standard.md`.

- [x] **14.4 Implement OpenAPI Spec & Code Generation:**
  - Write `api/openapi.yaml` covering all endpoints, parameters, schemas, and Stripe error envelopes.
  - Configure `oapi-codegen` to generate Echo v5 server interfaces.
  - Add `make openapi-gen` and `make openapi-check` targets to root `Makefile`.

---

## 5. Verification & Acceptance Criteria

1. **Agent Skill Completeness:**
   - Verify an agent following `SKILL.md` can successfully format an artifact, invoke `sandbox.deploy`, and parse `operations.get`.
2. **OpenAPI Generation:**
   - Running `make openapi-gen` generates Go server code cleanly without warnings.
   - `make check` confirms generated code matches `api/openapi.yaml`.
3. **Documentation Integrity:**
   - All links in `docs/` resolve correctly.
