# Task 411 — Preserve Failed Deployment Build Output in Private Cloudflare Logs

**Status:** Queued — 2026-10-12
**Priority:** P0 — fix build-error evidence loss before further release-failure debugging.
**Scope:** ONE executable, reviewable deployment-build diagnostic fix. No new log storage, dashboard log viewer, public API, retry policy or customer Project mutation.
**Incident:** Failed Build application on `dep_01m4rmhp92fzqajdmxdhygr83p` (Project `prj_01m4rkszdhekws4paxd9wfmtfr`), October 12, 2026. Production-style development build passed; isolated checkpoint release build failed. Underlying release error is **unknown**, and previously discarded output **cannot be recovered** by this change. Do not retry that Project's release in this task.

## Task-size gate — must pass before implementation

[x] One outcome: for a **new** isolated release-build failure, the operator finds the actual bounded command-error text, stage and release ID in **private Cloudflare Workers Logs**.
[x] Two coupled implementation seams: `apps/platform/build-tooling/runner.mjs` + `apps/platform/src/sandbox/deployment-build-runner.ts`; focused existing tests and small operator docs. Two milestones.
[x] One failure model: command exit/stage failure whose child stdout/stderr was drained but discarded.
[x] No broad observability redesign, event exporter, DB/R2 log store, API/UI change, new provider or Workflow mutation.
[ ] Stop/split if implementation requires 4+ independent owners rather than a narrow existing-build-path fix.

## Engineering-quality gate

### A. Current authoritative path / concrete cause

`apps/platform/src/deployments/builder.ts` chooses exact ready **manual checkpoint + R2 backup** → deployment-scoped `DeploymentBuildRunner.build` restores immutable source into fresh Container → `execNative(["node", "/opt/build-tooling/runner.mjs"])` → `runner.mjs` materializes exact Git tree and runs **frozen pnpm install, production compile, collect** as unprivileged user.

Inside `runner.mjs`, `command()` drains/counts child stdout and stderr for the existing `maxOutputBytes` kill policy **without keeping useful text**; top-level catch prints only `build_<source|materialize|install|compile|collect>_rejected`. `deployment-build-runner.ts` accepts only 128 bytes of runner stderr for that category, then `buildFailure` returns a safe semantic error. `DeploymentService.runPhase` records generic `deployment.failed`, and `DeploymentObservationErrorSchema` + Dashboard/agent show only that safe code. Hence existing Cloudflare/Sentry cannot retrieve the real compile message, even though the operator owns the infrastructure.

`apps/platform/scripts/wrangler-config.ts` already enables **development** `api-dev` observability logs at head-sampling rate 1; `DeploymentBuildRunner` is a DO in the Platform Worker. No new Cloudflare infrastructure/config is needed.

### B. Existing patterns to reuse

Current streaming child readers/process-group kill/deadline and `getQuotaPolicy(env).workspace.maxOutputBytes`, `boundedBytes` DO IPC bounds, `buildFailure`/`DeploymentPhaseFailure` for outcome, and `redactDiagnosticString` in `apps/platform/src/errors.ts` for targeted known credentials. Completed Tasks 147–149/152/111–113 already establish **private operator diagnostics vs public-safe errors**. This task is a feature-specific **bounded, redacted derivative** of build output; it must **not** place raw output in generic `Telemetry`/Sentry.

### C. Concurrency/state/retry and process lifetime

Emit **one structured operator-only log for a settled failed build attempt**, keyed by canonical `dep_...` release ID (format trusted `identity.deploymentId`), stage and observed exit code (or absent when unknown). Include bounded stdout/stderr tails and explicit `truncated`. No success log. Collection must not break existing drain, child-process group cleanup, enforced combined output budget or deadline. A malformed/missing diagnostic frame or logging failure never replaces the primary exception, authorizes a retry, changes `never/safe/unknown`, destroys source, alters durable receipt/Workflow or active Live pointer. No duplicate event on reconciliation, no logging to compensate for a lost acknowledgement by repeating a build.

### D. Trust and privacy

Build output is **untrusted customer text**; it can include paths, source excerpts and secrets. The human has explicitly selected a **private Cloudflare operator-log diagnostic**, not public release details or Sentry payloads. Retain a **small byte-bounded tail of both streams** (choose/prove a named local constant, e.g. 16 KiB combined maximum; don't use a post-hoc unbounded string). Remove terminal controls/log framing, apply existing targeted credential redaction **before logging**, bound encoded JSON size and do not emit full source/env/request bodies, cookies, bearer tokens, DB URLs or provider credentials. Note that pattern redaction cannot prove arbitrary customer-printed secrets absent: Cloudflare account-authorized access and retention are part of this restricted boundary. Do not copy build output into `Telemetry.emit`, `Telemetry.capture`, `platformDefectCapture`/Sentry, REST/MCP, dashboard, R2 or PostgreSQL. Verify the chosen log path has no automatic extra exporter.

### E. Official Cloudflare guarantee vs actual code

- [Cloudflare Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) indexes structured `console.error` records for account operators. Current docs: a single record ≤256 KB; retention depends on plan (up to 7 days). It is **not permanent log storage**.
- [Durable Object observability](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/) surfaces DO logs under its declaring Worker when observability is enabled.
- [Real-time logs](https://developers.cloudflare.com/workers/observability/logs/real-time-logs/) / `wrangler tail` are not retrospective storage and may sample/drop events.
- Current repository generation config already sets `api-dev` logs enabled/sampling=1. Verify the actual matching deployed Worker revision and pinned workerd/Wrangler if doing provider smoke; online docs do not prove an event was captured for this release.

### F. Config/constant ownership

Existing `QuotaPolicy.workspace.maxOutputBytes` is the **command kill policy**; keep unchanged. A private diagnostic tail cap is a local named constant in the owning build-tooling module, with one matching bounded IPC-frame size in the DO reader. It is **not** a product quota or operator-configurable environment variable. Do not change global log sampling, test timeouts, deployment clocks, build asset quotas, retry durations or Sentry quotas to make this pass.

### G. Rule → owner → observable proof

- `runner.mjs command()`: preserve only bounded stdout/stderr tail while draining/counting all original bytes; nonzero pnpm/Vite/Astro command includes recognizable **actual error lines**, not just stage name.
- `runner.mjs` → `DeploymentBuildRunner`: a **small strictly parsed runner stderr diagnostic frame** delivers stage, exit, text, byte/truncation metadata without contaminating **stdout**, which must remain the successful artifact JSON protocol. Missing/malformed/overlarge diagnostic safely falls back to existing category.
- `DeploymentBuildRunner.build` failure: one structured private `console.error({event:"deployment.build_failed",deployment_id:"dep_...",stage,exit_code,stdout_tail,stderr_tail,truncated})` with redaction and bounds. Non-command stage failure reports only what is genuinely known. No generic telemetry payload or rethrow-log duplicate.
- `DeploymentService`, `DeploymentPhaseFailure`, `DeploymentObservationErrorSchema` and `DeploymentDetail`: no public wire/storage/retry/UX changes.
- `tests/deployment-build-tooling.test.ts` + narrow `DeploymentBuildRunner` native/workerd test and existing build-composition/public-observation regression: prove output fidelity, privacy, lifecycle and no-effect guarantees.

## Goal / why now

An operator currently cannot answer **why a release failed**, even in their own Cloudflare account: the command output was discarded upstream of observability. A passing development workspace build proves neither frozen production dependency installation nor exact checkpoint build and artifact collection. Restore **actionable private evidence for subsequent failures** without turning build errors into public customer data.

## Required context / starting map

Read `AGENTS.md` (deployment/native/log trust and privacy), `docs/README.md`, `docs/code-architecture.md`, `docs/architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `docs/beta-defect-runbook.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md` and completed Tasks 147–149, 152, 111–113. Inspect current:
- `apps/platform/build-tooling/runner.mjs` — `command()`/`buildStage`/outer catch.
- `apps/platform/src/sandbox/deployment-build-runner.ts` — runner stderr, result, cleanup and receipt.
- `apps/platform/src/deployments/{builder,build-composition,build-artifact,phase-failure,service,observation}.ts` — exact build/semantic state.
- `apps/platform/src/{errors,observability,sentry}.ts` and `apps/platform/scripts/wrangler-config.ts`.
- `tests/deployment-build-tooling.test.ts`, `apps/platform/src/deployments/build-composition.test.ts` and actual native/workerd build runner fixtures.

## Locked implementation decisions

**Expected:** record one small redacted operator diagnostic only when a build fails, using the existing build Container stderr/RPC seam and Cloudflare Logs. Keep public `deployment.failed` and its retry hint, immutable source provenance, and deployment receipt/state machine as-is. Recognize no output can be reconstructed for the incident ID above.

**Excluded:** user-facing logs, error schema expansion, dashboard viewer, R2 log objects, new DB tables, general `workspace.exec` output logging, new Sentry/OTel exporter, full raw process capture, forced build retry, experimental Cloudflare configuration or customer release operations.

## Implementation playbook

### Milestone 1 — bounded command-error text from runner

In `command()` keep draining child streams and enforcing the **same combined output limit** while retaining an explicitly byte-limited rolling terminal portion of stdout/stderr; preserve newlines/useful UTF-8 and flag truncation. On nonzero exit/overrun/timeout pass the failure reason, stage, observed exit, bounded tails to a single **runner stderr** diagnostic frame. Keep successful `stdout` artifact JSON completely unchanged; a failed diagnostic frame must not convert failure to success. No unlimited buffering, new shell command, or changed process-group wait/kill.

**Gate:** synthetic real child writes distinct failure markers to both stdout and stderr → both reach the bounded private frame; huge output remains capped/killed by original policy; clean success emits the same artifact protocol.

### Milestone 2 — operator-only Cloudflare event and tests

Validate/limit diagnostic frame in `DeploymentBuildRunner`, redact known credentials/terminal control sequences, emit a **single** indexed structured private failure event with real canonical release ID and stage. Use a safe fallback for missing/corrupt frame or earlier restore errors; log exceptions never alter original cleanup/semantic error. Existing public release inspection/UI/Sentry remain generic.

**Gate:** focused native/workerd test verifies one failure event with actual synthetic `Cannot resolve module` or `ERR_PNPM_*` text and stage, truncation/credential masking, no event on success, no duplicate on inspect/reconcile, and unchanged public `deployment.failed` / retry. Check current generated dev Wrangler observability. If safe, one **development-only test-owned** failed build plus Cloudflare Observability lookup by `deployment_id` can prove actual hosted ingestion; record **not run** if account access/prerequisites missing, never claim it passed.

## Failure/recovery cases and verification ladder

Nonzero install, nonzero compile, Astro collect failure, no child output, huge output/ANSI/secret-looking text, malformed frame, logger throws, container cleanup uncertain, RPC response lost, and current active Live unaffected. For materialize/source errors with no child log, emit only genuine stage/category—not a fabricated npm error. No retry solely to collect more logs.

Use **focused** `tests/deployment-build-tooling.test.ts`, selected native/workerd build runner test and public deployment/build-composition tests first. Then affected Platform typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, and a **fresh** `corepack pnpm check` on the cleaned final candidate. A real-cloud smoke uses only isolated owned fixture + matching development SHA, explicit preflight and exact cleanup; do not rerun an affected human release without separate authorization. Preserve first failure evidence, owned resource receipts and debug residue. Do not accept cached/zero-selected suites as proof.

## Documentation impact / acceptance criteria

Add **one concise operator instruction** to `docs/beta-defect-runbook.md` or owning `docs/debugging.md`: open development `api-dev` Workers Observability / DeploymentBuildRunner logs, filter event `deployment.build_failed` and canonical `dep_...` during available retention. Do not direct beta users to Cloudflare or promise retroactive recovery.

- [ ] New failed build has **actual bounded stdout/stderr failure lines**, stage, canonical release ID, available exit code and truncation in **private** Cloudflare log, not merely `build_compile_rejected`.
- [ ] Only one failure event per attempt, no full-output accumulation or unrelated provider/exporter/Sentry/public leak, recognized credential redaction and strict byte caps.
- [ ] Existing artifact stdout, process lifetime/output kill, checkpoint Git SHA/source, cleanup, Workflow/receipt and safe/never/unknown retry semantics unchanged.
- [ ] Public `deployments.inspect`/MCP/REST/Dashboard remains strict generic `deployment.failed`; the historical incident stays untouched.
- [ ] Focused child/native/public-error tests and clean deterministic gate pass; actual hosted Cloudflare collection labeled tested or unverified and resources reconciled.

## Stop condition / completion report

Stop at **private operator evidence for new failed builds**. Do not build a customer log product, change deployment semantics or repair the unknown incident without new facts. Report changed files/owners, redacted synthetic error example, measured byte bounds and truncation, stage/correlation, unchanged public/retry evidence, focused/full/provider results, docs update and exact cleanup/debug residue.
