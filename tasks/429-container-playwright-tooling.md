# Task 429 — Ship Usable Playwright and Chromium in the Development Image

**Status:** Complete locally — 2026-10-13. No hosted rollout; Task434 owns it. **Priority:** P0. **Parent:** [428](428-container-browser-verification-plan.md). **After:** completed 416 and any already-admitted work. **Next:** [430](430-workspace-verification-images.md).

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

- [x] Actual native image executes standard Playwright with matched Chromium without downloading on invocation.
- [x] Module resolution works from a Project command; browser artifacts/tooling stay outside source, D1 and production images.
- [x] Interaction and screenshot capture are proved against a real local fixture, with one worker and no public CDP service.
- [x] Normal failure/cancel cleanup and unknown outcomes preserve existing source/lease/retirement safety.
- [x] Resource/launch assumptions are recorded from the exact runtime; no privilege, timeout or instance-size workaround.
- [x] Focused native proof, affected checks and fresh deterministic gate pass; hosted proof remains explicitly assigned to434.

## Stop / non-goals / completion report

Stop at usable native tooling and cleanup. No MCP cutover, authentication redesign, broad performance tuning or customer Project operation. Report the TEMPLATE completion fields, exact research/pins/launch mode, native commands/results, child-process settlement, retained residues and unverified cloud facts.

## Implementation and evidence — 2026-10-13

**Implemented:** Development-only `npm ci` image tooling, exact upstream
Playwright/core 1.63.0, full Chromium revision1243 /153.0.8010.12 with its
upstream FFmpeg1011 companion. `--no-shell chromium` omits other browsers and
the separate headless shell. Absolute ESM import:
`/opt/vibeeasy-playwright/node_modules/playwright/index.mjs`; browser install:
`/opt/vibeeasy-playwright/browsers`; per-run profile and PNG root:
`/workspace/.vibeeasy/verification`. Task430 can consume that fixed root.

**Engineering evidence:**

- Authoritative path reused: existing Project receiver admission/native
  `runCommand`/foreground supervisor and `executionEnvironment`; no new command,
  browser-session, launch-wrapper or provider service.
- Invariants/atomicity/concurrency: existing Project coordination/source fences,
  bounded output and original command deadline remain authoritative. A single
  foreground script owns one context/profile, closes in `finally`, and removes
  exact owned files. A new run uses a distinct directory. PostgreSQL and source
  backup semantics are unchanged; no new durable state.
- Config/constant ownership: image npm lock owns library/browser revision;
  `PROJECT_SANDBOX_POLICY.startupEnv` owns browser resolution environment;
  `native-io.ts` owns ESM/verification paths and reuses port5173. No new quota,
  timeout, instance size or environment override.
- Developer/trust proof: a Project-local ESM script performs an actual local-page
  click/assertion/PNG capture offline. Exact PID/birth/group receipts include the
  browser's detached process group; follow-up inspection verifies those identities
  stopped, no browser descendants, no profile, unchanged unsaved source, and no
  D1 creation. Synthetic output stays inside the bounded native result, never
  product telemetry. No Platform/provider credential is added to execution.
- Shortcuts avoided: no `npx latest`, per-Project download, global-import
  assumption, patched upstream browser APIs, external CDP, browser daemon,
  privileged-image workaround, command replay or source reset.

**Research:** Checked official [Docker guidance](https://playwright.dev/docs/docker),
[browser installation](https://playwright.dev/docs/browsers),
[release notes](https://playwright.dev/docs/release-notes),
[1.63 browser manifest](https://github.com/microsoft/playwright/blob/v1.63.0/packages/playwright-core/browsers.json),
[pinned process launcher](https://github.com/microsoft/playwright/blob/v1.63.0/packages/utils/processLauncher.ts),
[Chromium switches](https://github.com/microsoft/playwright/blob/v1.63.0/packages/playwright-core/src/server/chromium/chromiumSwitches.ts),
[persistent context API](https://playwright.dev/docs/api/class-browsertype#browser-type-launch-persistent-context),
[Cloudflare environments](https://developers.cloudflare.com/sandbox/concepts/)
and [limits](https://developers.cloudflare.com/containers/platform/limits/).
The repository already pins upstream1.63.0; current1.64 examples do not require
an upgrade. Installed1.63 source supports Debian12 x64 and confirms detached
browser groups plus default signal/exit cleanup. The full Chromium channel works
with the image's `--no-shell` install. Root launch has Chromium sandbox disabled;
default `--disable-dev-shm-usage` avoids requiring host IPC. Existing Tini remains.
Node24.21.0/Bookworm, Sandbox shim1.0.0/digest and standard-2 are unchanged.

**Tests / first-failure evidence:**

- Linux amd64 image build passed; immutable image ID:
  `sha256:1b375e264ba342015434aa28d2c80655decc33927de8f7636ac7603b3145fc71`.
- Initial selected `playwright.runtime.test.ts`:3/3 passed,56.65s;
  seven owned native creations removed, zero residue.
- Final combined selection: all four Playwright cases, cancellation fixture and
  two I/O cases passed. Existing I/O original-deadline case failed with
  `Native outcome unknown after deadline` at `io.runtime.test.ts:166`, under
  concurrent fresh repository-gate scheduling. Aggregate7 passed/1 failed/14
  intentionally unselected;125.59s. All17 owned creations removed. No timeout,
  test or product change made. The unchanged isolated deadline case then passed
  (1/1,16 intentionally unselected;9.57s), with all3 owned creations removed.
  This supports scheduling contention; it does not erase the earlier failure or
  establish a general latency guarantee.
- Affected unit checks59/59, config policy3/3, Platform typecheck, architecture,
  docs and scoped Biome checks passed. Initial sandboxed Wrangler type generation
  emitted an unwritable external-log warning but completed; direct `tsc` passed.
  The affected59/59 unit checks passed again after final scratch/log cleanup.
- Existing production build/migration image offline `docker run --rm` checks
  passed: no Playwright/browser cache/verification directory. Their Dockerfiles
  remain unchanged and do not copy/install the new tooling.
- First fresh `corepack pnpm check --summarize`:32/32 passed, zero cached,
  6m38.356s. Final review added the new native test to the existing Platform
  TypeScript include list; affected `tsc` passed. Second fresh final-candidate
  gate:32/32 passed, zero cached,6m11.74s. Standard retained summary:
  `.turbo/runs/3KdsL139R9ig1Ct0UfrsXk8z2sx.json`.
- A finite real interaction/PNG run in the exact development image under Docker
  default privileges, `--network none`, no host IPC or added capabilities passed.
  Chromium reported153.0.8010.12 and64MiB `/dev/shm`. Its container was removed by
  `--rm`. This independently proves local launch needs no SYS_ADMIN workaround.

**Failure/recovery evidence:** Assertion failure closes context/profile with a
known nonzero command result. Missing binary fails actionably, leaves no profile
or installed fallback. Original-deadline cancellation closes the admitted browser
but still returns `timed_out:true`, `execution_outcome:unknown`; no replay.
These are native receiver proofs, not a general guarantee that arbitrary scripts
or SIGKILL cannot leave detached writers. Existing inspect-first/source fences
remain necessary.

**Provider/cloud/AX evidence:** Local workerd/Docker only, internet disabled,
amd64 on an arm64 host. The existing pinned native harness requests SYS_ADMIN,
FUSE and apparmor:unconfined; no privilege was added for Chromium. This does not
prove hosted microVM isolation, scheduling, application authentication, image
delivery or external dashboard preview. The separate default-privilege Docker
launch passed with64MiB shared memory. Task434 owns hosted proofs/rollout.

**Docs impact:** Updated local-development invocation/lifecycle, agent-interface
availability boundary, configuration image/path ownership and testing discovery/
proof limits. Existing remote-browser tool contracts remain unchanged.

**Deviations from task:** None in implementation scope. Skill catalogs still
describe stable Sandbox as pre1.0; current pinned1.0 source/repository boundary
was preserved rather than following those stale API examples.

**Follow-ups intentionally not done:**430–434 and436–440; no MCP browser removal,
image DTO, App-origin/source upgrade, human preview lifecycle or deployment.

**Debug residues:** Removed all owned native fixtures, temporary gate logs,
launch script and out-of-tree compiler probe. Rebuilt `:local` image, shared
Docker Desktop and ordinary Turbo acceptance summaries are intentionally retained
as developer prerequisites/evidence. Tracked/untracked diff reviewed; no temporary
product probes, overrides, screenshots or fixture processes remain. Unresolved
owned cleanup: none. Earlier failure is preserved above, not erased or counted as
a pass. Final read-only Docker audit found no container or temporary tag for the
new image; unrelated historical image IDs/tags were preserved. Final docs/diff
checks passed after recording completion.
