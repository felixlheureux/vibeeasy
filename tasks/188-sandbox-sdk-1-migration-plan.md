# Task 188 — Sandbox SDK 1.0 migration and reset-recovery plan

**Type:** Parent Plan / Acceptance Specification — execute the children, not this file.
**Priority:** P0 — immediate workstream. Task 189 is next; this sequence takes priority over Task 187. Do not reopen Task 141.

## Outcome and execution order

Move VibeEasy from `@cloudflare/sandbox@0.13.0-next.751.1` to the verified Sandbox 1.0 runtime architecture, preserve existing product behavior, and prove safe recovery after connection/object interruption. This is not a package-version-only change.

1. [189 — Release, image and native lifecycle foundation](189-sandbox-1-release-image-lifecycle.md).
2. [190 — Bounded execution, files and process lifecycle](190-sandbox-1-execution-files-processes.md).
3. [191 — Git credential egress and preview transports](191-sandbox-1-egress-preview-transport.md).
4. [192 — Workspace integration and legacy removal](192-sandbox-1-workspace-integration-cleanup.md).
5. [193 — Cutover and interruption-recovery acceptance](193-sandbox-1-cutover-recovery-acceptance.md).

Use one coordinated migration branch based on current main. Each child has a bounded outcome and its own checks; none authorizes deploying a half-migrated runtime. Keep the existing deployed path usable until the final integration is ready. Temporary dependency aliases/staging assembly are permitted only as explicitly tracked migration scaffolding, removed in 192. Do not create a permanent dual-runtime fallback, feature-flag matrix, second provider framework, or second product persistence model.

The user's upgrade instruction supersedes the earlier proposal to prohibit an SDK upgrade in the new recovery task. It does not authorize resetting Test1, production changes, or discarding development data.

## Verified starting point and target-selection warning

Repository reviewed at `d131cfc555c82227a8bd20dc90c7d7e190095210`:

- `apps/platform/package.json`: exact Sandbox preview pin `0.13.0-next.751.1`.
- Lockfile previously inspected: transitive `@cloudflare/containers@0.3.7` and `capnweb@0.8.0`.
- Dockerfile: `node:24.21.0-bookworm-slim`, pnpm `12.5.1`, Git/curl/procps/tini/CA certificates, starter cache, semantic tooling, and `/container-server/sandbox` copied from the matching preview image and run as `/sandbox` under tini.
- `container.ts`: subclasses package `Sandbox`, exports `ContainerProxy`, supplies a repository-scoped outbound Git handler.
- Existing preview already uses argv/process handles. Do not apply a 0.12 string-command migration mechanically.

At authoring, the npm package page and upstream `packages/sandbox/package.json` identify **1.0.0**, with only the root package export and `aws4fetch`/Zod dependencies. Cloudflare's canonical migration docs dated September 30 describe a different architecture from the older `/1-0-preview/` docs. GitHub's `/releases/latest` still returned **0.12.10**. Record this discrepancy; do not silently choose the GitHub badge, floating `next`, or a preview documentation deployment as the source of truth.

**Reviewed target: exact 1.0.0 package and matching 1.0.0 sandbox-shim image.** Task 189 must verify the actual npm tarball, exports, image manifest/digest and Wrangler runtime support before committing that target. Package/image artifacts were not downloaded or executed during task authoring. If publication is incomplete, report the precise blocker; do not substitute another API generation without updating this plan.

Do not downgrade through 0.12.10 automatically. Official examples start from 0.12; VibeEasy is on a later, incompatible preview. Compare the actual installed preview with the target tarball.

## Authoritative research map

Recheck canonical sources, exact package types, and upstream examples during implementation:

- Package: https://www.npmjs.com/package/@cloudflare/sandbox
- Source: https://github.com/cloudflare/sandbox-sdk/blob/main/packages/sandbox/package.json
- Migration: https://developers.cloudflare.com/sandbox/sdk/migrate/
- Architectural changes: https://developers.cloudflare.com/sandbox/sdk/migrate/changes-in-1-0/
- One-way cutover: https://developers.cloudflare.com/sandbox/sdk/migrate/plan-the-move/
- Class/image/config: https://developers.cloudflare.com/sandbox/sdk/migrate/replace-the-sandbox-class/
- Commands: https://developers.cloudflare.com/sandbox/sdk/migrate/commands/
- Files: https://developers.cloudflare.com/sandbox/sdk/migrate/files/
- Background processes: https://developers.cloudflare.com/sandbox/sdk/migrate/background-processes/
- Outbound rules: https://developers.cloudflare.com/sandbox/sdk/migrate/outbound-traffic/
- Preview transport: https://developers.cloudflare.com/sandbox/sdk/migrate/preview-urls/
- Native Container API: https://developers.cloudflare.com/containers/api/durable-object-container/
- DO error handling: https://developers.cloudflare.com/durable-objects/best-practices/error-handling/

Old preview docs are historical input only. The target has no SDK-owned daemon, `getSandbox`, `ISandbox`, `ContainerProxy`, or old `/errors` export. Native `this.ctx.container` owns process/port/lifecycle calls; the package supplies `Files` and optional storage helpers. Do not rebuild the entire removed SDK locally.

## Migration coverage matrix — every row needs an owner and proof

| Existing owner/surface | Required migration | Owner |
| --- | --- | --- |
| Package, lockfile, Dockerfile, parity guard | Exact package/shim pair; supported toolchain; remove daemon bootstrap without dropping tools or process reaping | 189, finalized 192 |
| `sandbox/container.ts`, `runtime.ts`, Worker exports/types | VibeEasy DO and fresh same-identity stub resolution; native lifecycle, idle policy and restart initialization | 189 |
| `processes.ts`, `git.ts`, process handles | Explicit cwd/env, bounded concurrent output drains, process-tree deadlines, observed exit/readiness, generation-aware background processes | 190 |
| `files.ts`, `directory-list-script.ts`, `workspace.ts` | Response/byte file API, ENOENT distinction, atomic replace, path guards, truthful bounded listing | 190 |
| `errors.ts`, `ide-runtime.ts`, deadlines | Translate actual target errors at provider boundary; never treat generic disconnect as not-started; fresh observational reconciliation | 189–190, integration 192 |
| `container.ts` Git handler, `configureGitAccess` | Native outbound interception, repository-scoped credentials outside container, no fail-open or cross-Project policy reuse | 191 |
| `proxy.ts`, `preview-app.ts`, `index.ts` | Native TCP-port HTTP/WebSocket forwarding, existing host/cookie/capability isolation and HMR | 191 |
| `code-intelligence.ts`, image semantic scripts | Sidecar process identity, readiness/generation barriers and private port routing | 190–192 |
| `local-d1*`, development DB snapshot/recovery | Same explicit persistence root, quiesced source+DB pair, exact-SHA restore, migration/restart order | 192 |
| `WorkspaceComputeControl`, privileged destroy/operator fixture | Same-identity physical-compute control, typed reason/correlation, no automatic destructive recovery | 189/192 |
| Generated Wrangler config, `infra/modules/cloudflare-platform`, deployment scripts | Durable-object scheduling, named image/application, instance policy relocation, no mixed-generation rollout | 189/192/193 |
| Unit/runtime/integration/cloud/browser/AX/LLM harness | Preserve assertions; replace old dependency mocks with narrow native-port proof, not broad passing stubs | Each child, aggregate 193 |
| Active architecture/config/testing/local-development docs | One current implementation; historical tasks untouched | 192–193 |

Search all callers, fixtures and generated configuration. A row is complete only with concrete file changes and a named check, or a documented not-used finding. No terminal, mounts, interpreter, DirectoryBackup, or full-filesystem snapshot features are added merely because 1.0 offers them.

## Target architecture and preserved invariants

```text
MCP / REST / dashboard
  -> existing application services and ProjectCoordinator lease
  -> existing WorkspaceRuntime / code / browser provider boundaries
  -> narrow VibeEasy-owned container operations
  -> same logical Project's native Durable Object
  -> ctx.container + Files + version-matched sandbox-shim
```

Keep public tools, schemas, scopes, Project IDs, preview URLs, and selected-Project behavior unchanged. No new approval protocol. `workspace.ensure` still prepares runtime and returns preview; `browser.open` still prepares preview itself. Read/status/log inspection must not unexpectedly start compute.

GitHub `vibeeasy/dev` remains durable source truth. Supported development D1 state remains the existing immutable R2 snapshot plus PostgreSQL metadata paired to the exact source checkpoint. The new Container snapshot APIs do not replace that model.

Keep quotas, absolute operation deadlines and lease/fencing. An aborted wait is not rollback. A fresh stub permits observation, not blind replay of a previously admitted command. Do not release coordination while an unfenced mutation can still run.

Runtime source files, process records and semantic state are generation-local. DO memory restart and physical-container replacement are different events; a new DO instance must not treat a surviving container as empty or a stale process ID as proof of a live process.

## Critical target traps

- Native `exec` has no inherited cwd and does not inherit image/start environment except PATH. Pass canonical Project cwd and explicit safe environment on every relevant call, including Vite, Wrangler/D1 and semantic tooling.
- `output()` buffers all output and is single-consumption. Use bounded drains before expensive buffering for untrusted output; do not call `output()` after consuming streams.
- Killing one native process does not necessarily kill descendants. A client-side timeout alone cannot enforce remote completion. Preserve process-group supervision and test forks/ignored SIGTERM/retained pipes.
- A late signal after exit may raise an error in the DO. Own the AbortController/timer/listener lifetime; do not pass a permanently armed timeout signal blindly.
- `Files.writeFile` is not the old atomic replacement. Explicit parent creation and temporary-file/rename semantics are required where VibeEasy expects them; preserve containment and interrupted-write behavior.
- Native process tracking/readiness is not the old SDK process registry. Do not fabricate process IDs or infer prior non-execution from an empty listing.
- Reinstall inactivity/interception state when a DO restarts around a still-running container, without erasing source or restarting healthy processes.
- Do not copy destructive cleanup from an upstream sample into automatic recovery of a prepared user workspace.

## Deployment and data safety

The documented switch to `scheduling_policy: "durable_object"` is **one-way for that container class**. An old Worker rollback cannot restore 0.x container startup after the switch. Mixed-version gradual deployment is not a supported rollback strategy. Use separate staging first and a v1-compatible forward-fix/rollback artifact after conversion.

Staging requires a distinct Worker name **and distinct container application names**; `--name` alone does not isolate containers. Never reuse shared development/production binding coordinates accidentally. Preserve class/binding identity for the planned in-place cutover; no rewriting old DO migrations or dropping storage. A side-by-side production migration is not the default and needs its own reviewed retention/removal plan.

Before shared development cutover: quiesce writes, verify every affected Project's latest required source+D1 checkpoint, record unsupported/unsaved state and obtain explicit disposition, and confirm no in-flight commands/checkpoints. Block cutover if Test1 or another retained Project has unverified data. The fact that the product is pre-release is not permission to discard work.

Retain legacy container applications until recovery and data disposition are verified. No account-wide cleanup, DB reset, DNS change, production rollout, or automatic Test1 reset. Expect interrupted requests/silent WebSockets during conversion; do not promise seamless transfer of live processes or unsaved files.

## Incident carried forward, not explained away

User-supplied incident summary; the linked `/tmp/vibeeasy-test1-incident-evidence.json` is on the investigator's machine and was not fetched during authoring.

Project: `prj_01m3zdfk7jfkvvf1kd5z2mgabn` (Test1). UTC on 2026-10-02:

| Time | Reported observation |
| --- | --- |
| 23:47:34.530 | DO storage reset, provider reference `sdvbe7387u71mm91svo0ln3l`, request `84d84634f57994eb500e9c5fea9bb563` |
| 23:48:34.279 | Last native daemon record in investigated window |
| 23:50:27.266 | Several Sandbox RPCs canceled together |
| 23:51:57.583 | Ensure reconnect failure, error `6eba13f1-4a19-44d6-a067-0d5bd494bee6` |
| 23:57:17.525 | Later explicit destroy; caller unknown |
| 23:59:00 | Logical instance inactive |

Fresh Project list/semantic/source/command tests passed. A separate MCP semantic suite stopped at OAuth page rendering before Project creation. No recorded daemon OOM is not proof that no crash occurred. The later destroy cannot explain the earlier reset.

Current ensure captures one Sandbox object for preparation and inspect-first reconciliation. Stale transport reuse is a testable hypothesis, not an established Test1 cause. The new runtime removes the old daemon layer, but native DO failures still require safe recovery. Task 193 must separate migration success, demonstrated recovery behavior, and unresolved historical causality. Do not mark the incident fixed merely because a fresh Project passes.

## Completion contract

Every child reports researched versions/source, changed ownership, focused tests, full deterministic gate, actual provider evidence, remaining gaps, and cleanup. Parent completion requires all children and the full product regression matrix. Task 141 remains completed and unchanged; Task 184 remains independently suspended. No SDK upgrade or cloud change was performed by creating this plan.
