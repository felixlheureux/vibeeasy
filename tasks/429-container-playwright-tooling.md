# Task 429 — Ship Usable Playwright and Chromium in the Development Image

**Status:** Queued — 2026-10-12. **Priority:** P0; next executable. **Parent:** [428](428-container-browser-verification-plan.md). **After:** completed 416 and any already-admitted work. **Next:** [430](430-workspace-verification-images.md).

## Task-size gate

One outcome: an ordinary authorized workspace command can run pinned upstream Playwright against local Chromium without runtime installation. Three coupled owners: development image, its small invocation/module-resolution seam and existing native exec lifecycle. Two milestones, one finite-process recovery model. This task does not replace public browser tools or implement image delivery/authentication.

## Engineering-quality gate

**A/B — path and reuse:** apps/platform/Dockerfile → immutable /opt tooling → existing HeadlessIdeService exec → AdmittedIdeOperations.exec → Sandbox runtime/native supervisor. Reuse the image-owned semantic-tooling pattern, explicit executionEnvironment and tini. Inspect native-io.ts, native-process.ts, process-supervisor.mjs and project-sandbox.ts before implementation; no second command service.

**C — lifecycle:** one foreground run owns its browser/context/profile and closes them in finally. Existing cancellation/deadline/group settlement remains authoritative; Playwright's child process/session behavior must be proved, not inferred from a parent exit. Do not leave run-server, detached Chromium or a persistent profile behind. Lost output/cancellation can remain unknown and never triggers automatic replay.

**D — trust:** customer scripts, pages and output are untrusted inside their Project's existing compute boundary. Give them no Platform/provider credentials or cross-Project access. Do not expose CDP externally, enable privileged containers/SYS_ADMIN, replace egress policy or assume Chromium's own sandbox is enabled when running as root. Record the actual launch isolation supported by the native microVM and preserve it; broader arbitrary-web browsing is not this feature.

**E — upstream:** verify the selected upstream Playwright release, exact browser revision, Debian amd64 support and launch flags against official Docker/browser docs and pinned source. Repo currently uses Debian Bookworm, Node24, Sandbox1.0.0, standard-2 and tini; remote @cloudflare/playwright is a different runtime package. Docker --ipc=host advice is not evidence that a Cloudflare runtime flag exists.

**F — constants:** image package/browser pins have one build owner; native paths/port reuse native-io.ts; startup environment goes through executionEnvironment/PROJECT_SANDBOX_POLICY. Keep current command/operation budgets and standard-2 size. Use one worker; do not invent an environment knob for every path.

**G — proof:** actual image + native exec → script resolves Playwright, launches Chromium, loads a local fixture, asserts an interaction and captures a raster; supervisor → normal/cancel cleanup; image layers → tooling absent from Project source/checkpoint and production images. No UI/Form or new public DTO in this task.

## Goal / required context

Read AGENTS.md, docs/README.md, code-architecture.md, configuration.md, testing.md, debugging.md, external-dependency-research.md, parent428 and TEMPLATE.md. Inspect current Dockerfile, image-tooling, native execution and apps/platform/tests/runtime/native owners. Existing source preparation still happens under normal workspace admission; runtime startup remains the managed dev-server owner's responsibility.

## Locked scope and research

Install only Chromium and required libraries, plus a matched upstream Playwright package. Keep the dependency/image lock reproducible; no npx latest or downloads on agent execution. Make imports reliable from /workspace/project scripts: a documented absolute module entry or a tiny image-owned invocation helper is acceptable. Global npm installation alone does not prove ESM resolution. Preserve ordinary Playwright APIs; no custom interaction DSL/session protocol.

Use one fixed ephemeral verification root outside /workspace/project and local D1, coordinated with Task430 (suggested /workspace/.vibeeasy/verification). Store per-run profile/output subdirectories there. This is not durable state; physical replacement may remove it. Do not silently mix previous-run evidence with current results.

Official sources: [Docker](https://playwright.dev/docs/docker), [browsers](https://playwright.dev/docs/browsers), [Cloudflare environment](https://developers.cloudflare.com/sandbox/concepts/), [limits](https://developers.cloudflare.com/containers/platform/limits/). Record version/flags/shared-memory behavior and their consequences. No independent benchmark or provider-comparison suite.

## Implementation playbook

### Milestone 1 — pinned image and callable tooling

Add the matched library/browser/system dependencies outside source; wire only required image-owned entrypoint/environment. Add a concise runnable invocation example using standard Playwright, local port5173, explicit assertions, pre-navigation error listeners and finally cleanup. No browser packages in build/migration images. Verify frozen build inputs and script import/launch without a network install.

### Milestone 2 — native execution and cleanup proof

Extend the smallest existing native Sandbox fixture with a local synthetic page/action and raster output, through real authorized execution where applicable. Prove actual exit/cancellation leaves no owned browser/profile activity able to outlive the completed command or collide with checkpoint/retirement. Reuse source-preserving settlement and unknown-outcome behavior; do not claim empty process observations prove non-execution. If native Chromium is incompatible, preserve evidence and block downstream cutover without escalating privileges or looping expensive builds.

## Failure/recovery and verification

Unavailable binary/library → actionable command failure, no runtime install fallback. Startup/assertion failure → bounded stdout/stderr and exact owned cleanup. Timeout/lost response → existing unknown/inspect-first; no successful-test claim. Warm or fresh image uses the same pinned bits; no source reset.

Run selected image/native fixture with a nonempty selector, focused affected runtime checks, affected typecheck, architecture/docs checks, then fresh corepack pnpm check. Native execution is implementation acceptance, not a cloud benchmark. Record the question/target/cleanup before image builds per debugging.md; Task434 owns hosted proof.

## Documentation impact / acceptance criteria

Update local-development/agent-interface where the installed command/path is actually available; mark the replacement rollout pending until 432–434. Record the binary/module/profile paths for Task430/432.

- [ ] Actual native image executes standard Playwright with matched Chromium without downloading on invocation.
- [ ] Module resolution works from a Project command; browser artifacts/tooling stay outside source, D1 and production images.
- [ ] Interaction and screenshot capture are proved against a real local fixture, with one worker and no public CDP service.
- [ ] Normal failure/cancel cleanup and unknown outcomes preserve existing source/lease/retirement safety.
- [ ] Resource/launch assumptions are recorded from the exact runtime; no privilege, timeout or instance-size workaround.
- [ ] Focused native proof, affected checks and fresh deterministic gate pass; hosted proof remains explicitly assigned to434.

## Stop / non-goals / completion report

Stop at usable native tooling and cleanup. No MCP cutover, authentication redesign, broad performance tuning or customer Project operation. Report the TEMPLATE completion fields, exact research/pins/launch mode, native commands/results, child-process settlement, retained residues and unverified cloud facts.
