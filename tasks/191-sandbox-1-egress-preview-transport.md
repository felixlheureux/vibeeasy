# Task 191 — Native Git egress and preview transports

**Priority:** P0.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md). **Depends on:** [189](189-sandbox-1-release-image-lifecycle.md), [190](190-sandbox-1-execution-files-processes.md). **Next:** [192](192-sandbox-1-workspace-integration-cleanup.md).

**Status:** Completed as a local, nondeployable native transport checkpoint. Task 192 is next; Task 193 owns deployed-provider acceptance.

## Goal / sizing

Move the container's network boundary off the removed Sandbox proxy APIs while retaining repository-scoped credential injection, private service ports and authenticated preview/HMR behavior. Three coupled milestones: outbound Git policy, incoming preview/internal ports, network regression proof. No new public proxy or network-policy framework.

Breaking internal code/config changes are authorized under parent 188. Do not implement the complete old ContainerProxy registry as a compatibility layer. The final runtime has one native path; intermediate failures stay explicit on the migration branch until 192 integrates it.

## Current owners and required context

Read the parent and previous child reports, current architecture/configuration/testing rules, then:

- `apps/platform/src/sandbox/container.ts`: `authenticatedGithubHandler`, scoped token injection, redirect refusal and narrow upload-pack retries.
- `workspace.ts`: `configureGitAccess` and preparation order; `git.ts`: actual credential-free remote URL and hydration/publication behavior.
- `sandbox/proxy.ts`, `preview-app.ts`, `preview-security.test.ts`, `preview-routing-infrastructure.test.ts`, `apps/platform/src/index.ts`.
- `ide/preview-token.ts`, dashboard `features/projects/preview.ts`/`components/preview-open.tsx`, canonical preview host/URL contracts.
- `sandbox/code-intelligence.ts`: private semantic port fetches; `browser/service.ts` and `browser/cloudflare-runtime.ts`: Browser Run preview access.
- `container.test.ts`, `tests/cloud/preview-hmr.cloud.test.ts`, `workspace-git-recovery.cloud.test.ts`, `browser-loop.cloud.test.ts` and `code-intelligence.cloud.test.ts`.

Official target references, recheck against 189's pinned runtime:

- https://developers.cloudflare.com/sandbox/sdk/migrate/outbound-traffic/
- https://developers.cloudflare.com/sandbox/sdk/migrate/preview-urls/
- https://developers.cloudflare.com/containers/api/durable-object-container/

The official preview migration preserves old port-token hostnames. VibeEasy already owns a different canonical Project-host/bootstrap-cookie scheme. Do not import the sample token format, token storage or unauthenticated port router.

## Milestone 1 — Replace outbound handler registration

Replace static `Sandbox.outboundHandlers`/`setOutboundByHost`/`ContainerProxy` with a narrow native WorkerEntrypoint bound through trusted `ctx.exports` props and the target intercept APIs. Retain one canonical Git policy owner: authorized Project → stored repository identity → exact repository path + numeric repository ID. Generated application code must not choose policy, token scope or handler name.

Preserve security behavior explicitly:

- Worker-side GitHub App installation token retrieval scoped to the authorized repository. No token in container env, Git configuration, arguments, source, persisted process metadata or public response.
- Exact GitHub host/path matching, including path boundary, encoding and redirect tests. Refuse arbitrary host, sibling repository and missing/malformed policy. Validate scheme/host/port/method before credential injection.
- Convert the existing credential-free internal Git transport to verified upstream HTTPS; do not send scoped credentials to a redirect target. Preserve needed Git request bodies/headers and bounded transport diagnostics.
- The existing upload-pack read retry is not a blanket retry for receive-pack/push. Never replay a publication after a lost response just because it used HTTP POST; checkpoint recovery must inspect remote SHA.
- Interception setup must finish before hydration or user commands that rely on it. Missing/failed setup fails closed without destroying a prepared user's workspace.
- On DO restart around a surviving container, reinstall current trusted props/rules. No stale policy for a different Project or fallback to uncredentialed cross-repository access.

Choose the smallest matching intercept scope that preserves current behavior. The current Git remote uses HTTP to a trusted Worker injection path; do not turn on catch-all HTTPS interception unnecessarily. If a target path requires HTTPS interception, configure the injected CA correctly for Git/curl/Node/package install and pass required environment through every exec. Never use `sslVerify=false`, `NODE_TLS_REJECT_UNAUTHORIZED=0`, or equivalent TLS bypass.

If certificate setup is required, make it idempotent per physical generation and preserve the system trust bundle; no accumulating old interception certificates. Record actual native intercept precedence and what HTTP, HTTPS, raw TCP and unhandled ports do under the chosen `enableInternet` setting. Do not claim HTTP interception controls all egress. Package registry access must still work, but no broader bypass is introduced just to make installs pass.

The new native `user` setting must not be treated as a privilege sandbox: current documentation says processes under durable-object scheduling retain capabilities regardless of UID. The real trust boundary is the Project container plus Worker-side authorization/policy. Do not rely on file ownership to protect secrets or policy from generated code.

## Milestone 2 — Replace preview and private-port forwarding

Replace SDK `fetch`/`wsConnect` port machinery with native `getTcpPort(...).fetch(...)` behind a VibeEasy-owned internal method. Retain the existing public route order, canonical preview host parsing, authenticated bootstrap and reserved-cookie defenses.

### Public preview

- Authorization occurs before native container access. Wrong host/Project, malformed/expired capability and unauthorized cookie cannot route to another Project.
- Strip incoming platform auth, control cookies and user-supplied internal routing headers. Set only trusted forwarding headers. Remove internal port/control selectors before they reach application code.
- Do not accept an arbitrary visitor-selected port. Route public preview to the canonical development port; semantic/process/control ports remain private.
- Keep the current transient preview URL behavior in the dashboard. Do not cache capabilities, expose them in logs or invent an SDK-native token layer alongside existing tokens.
- Preserve application methods, bodies, path/query, streaming status/headers and individual allowed Set-Cookie fields. Failed POST/PUT/DELETE and WebSocket handshakes are not automatically replayed. Bound and justify any retry of ordinary read transport operations; application GET is not proof of every side effect being absent.
- Passive preview HTTP/WS must not start stopped compute. Explicit `workspace.ensure` and `browser.open` remain the owners of readiness.
- Preserve intentional Host/X-Forwarded-Host semantics or update the current Vite allowed-host/HMR configuration consistently. No `allowedHosts: true` workaround or wildcard token-host DNS migration.

### WebSockets and HMR

Native passthrough lifetime differs from the removed SDK. Verify whether the actual runtime requires a DO-owned bridge to keep an active preview connection alive. Implement bounded bidirectional closure/error cleanup and preserve upgrade/subprotocol behavior without duplicating frames or accepting a session before authorization.

A bridge must not become a global keepalive or restart loop. Close both ends when one fails; on DO replacement let the browser reconnect through the normal authorized path. Preserve user-visible HMR, not merely status 101. No retries of an already upgraded stream.

### Internal semantic access

Migrate `code-intelligence.ts`'s private port call separately from public preview routing. Its generation token, bounded JSON, timeout and stale-source checks remain intact. Public requests cannot spoof the internal semantic port header. Internal calls must not accidentally receive dashboard cookies or preview capability credentials.

Browser Run remains an external browser client of the canonical authenticated preview. Do not replace it with an unauthenticated direct container URL.

## Milestone 3 — Prove boundary parity

Extend existing network/security tests, not superficial dependency mocks. Prove trusted policy derivation; wrong-repository denial; redirect denial before token forwarding; token never enters container-visible values; receive-pack is not retried; intercept reinstallation after DO-only restart; uninitialized policy cannot launch Git; explicit network/CAs/cwd/env behavior.

Preview tests must cover HTTP body/query/header/cookie preservation, auth/control-header stripping, wrong-Project and private-port rejection, stopped-container behavior without wakeup, WebSocket failure cleanup and actual HMR under the new runtime. Keep current capability leakage, popup, route/account cancellation and Browser Run checks.

Use actual native runtime networking for intercept and WebSocket behavior. A local HTTP stub proves wrapper logic, not Cloudflare egress or DO socket lifetime. Run the image/network smoke plus focused Workers tests; final public provider journeys run in 193 after integration. Do not claim package install or read-only Git clone proves scoped push/checkpoint correctness.

## Expected change set

Native ProjectSandbox/egress entrypoint from 189; `sandbox/container.ts`, `workspace.ts` Git configuration seam, `proxy.ts`, `preview-app.ts`, `code-intelligence.ts`, Worker exports/bindings and their focused tests. Adjust canonical startup environment only if interception needs it. Do not change Auth/OAuth implementation, public domains or production deployment.

Use source/API inspection to delete obsolete `ContainerProxy`, outbound handler registration tables, old port-routing headers and tests that only assert the removed SDK's shape. Preserve the security properties those tests previously represented.

## Acceptance criteria

- [x] One native outbound path replaces the old proxy, with Project-derived repository policy and secrets kept outside the container.
- [x] Clone/fetch and push retain their distinct retry/unknown-outcome rules.
- [x] Interception/CA behavior is verified for the chosen transport and reinitialized safely after restart.
- [x] Native HTTP/WS routing preserves VibeEasy's preview auth, canonical host and cookie boundaries.
- [x] Private ports cannot be reached through public headers/routes; semantic calls retain their own generation/bounds contract.
- [x] Passive preview does not wake compute; explicit readiness remains in ensure/browser.open.
- [x] Relevant local/native network and security tests pass; real-cloud gaps remain assigned to 193.
- [x] No old proxy framework, TLS bypass, second preview-token scheme or unbounded forwarding is introduced.

## Stop / report

Report target API/source, old→new network call map, policy/secret boundary, intercept and CA choices, preview headers/WS lifetime, private-port isolation, tests and unverified provider cases. Stop before broader workspace/checkpoint/schema integration. Do not loosen a boundary to meet a demo deadline.


## Completion evidence — 2026-10-02

Implemented on the coordinated `migrate-sandbox-1` branch. No merge, deployment, database reset, DNS change, cloud resource deletion or Test1 reset. Task 141 and completed predecessor evidence remain untouched.

### Research and authoritative path

Checked current [outbound migration](https://developers.cloudflare.com/sandbox/sdk/migrate/outbound-traffic/), [preview migration](https://developers.cloudflare.com/sandbox/sdk/migrate/preview-urls/), [native Container API](https://developers.cloudflare.com/containers/api/durable-object-container/), [WebSocket bridge/lifetime guidance](https://developers.cloudflare.com/sandbox/previews/#keep-websocket-connections-open), [Workers RPC](https://developers.cloudflare.com/workers/runtime-apis/rpc/) and [GitHub scoped installation tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app). Inspected pinned Sandbox 1.0.0, generated workerd 1.20260921.1 native signatures, Wrangler 4.136.2 and existing Octokit `repositoryIds: [repositoryId]`/contents-write token construction. The installed 1.0 target supersedes the older `@next` examples in the available skills; package/image pins did not change.

Authoritative paths remain authenticated IDE service/ProjectCoordinator → WorkspaceManager → authorized stored repository metadata → native ProjectSandbox → GitEgress; and canonical host/signature/cookie authorization → preview adapter/proxy → ProjectSandbox fetch → fixed native port. Semantic services retain their separate provider method and bounded result schemas. No new REST/MCP schema, registry, provider abstraction or public token mechanism was added. PostgreSQL/GitHub remain business/source truth; the DO persists only immutable internal repository policy for restart recovery. The existing Project coordination lease remains source mutation authority.

Documented native behavior: an exact HTTP hostname intercept can be registered before startup, lasts until physical shutdown, and replaces its earlier matching registration; a surviving container needs reinstall after DO restart. Only `github.com` HTTP is intercepted. No catch-all/HTTPS intercept competes for precedence. `enableInternet: true` deliberately permits registry HTTPS, raw TCP and unhandled ports; this is credential mediation, not an all-egress firewall. No injected CA, modified trust bundle, UID-based secret policy or TLS bypass is needed.

Observed native behavior materially changed implementation: a WebSocket-bearing Response fails serialization through a named RPC method (`DataCloneError`). The permanent preview path therefore uses the built-in DO fetch entrypoint, which successfully carries the upgraded connection. Ordinary semantic HTTP remains RPC. Actual workerd/Docker proof verifies this choice; it is not inferred from Request/Response RPC types alone.

### Old → new call map and failure model

| Old network seam | Native owner |
| --- | --- |
| `setOutboundByHost` handler selection | `configureGitAccess` validates/pins stored identity; trusted `ctx.exports.GitEgress({ props })` registers `interceptOutboundHttp("github.com", ...)` |
| SDK port-header fetch and `wsConnect` | Native ProjectSandbox `fetch` forwards HTTP/WS once to `getTcpPort(5173).fetch` |
| Semantic fetch with internal port headers | `fetchSemantic` forwards to fixed port 5174; generation/schema/path/byte checks remain |
| SDK WebSocket lifetime | DO-owned accepted pair with direct bidirectional relay and idempotent cleanup |

Policy is installed before physical startup and reapplied on restart and every workspace admission, including warm prepared workspaces. Missing policy returns 403; conflicting identity is rejected transactionally. Installation failure rejects admission and preserves the container/source, allowing the next admission to reinstall without destruction. Immutable policy plus the existing Project lease prevents another repository policy from replacing the owning Project's policy. No credential is stored in DO policy, process environment, Git remote/config, argv, source or public result.

The handler validates HTTP scheme, exact GitHub host/default port, method, exact `.git/info/refs` service query or upload/receive endpoint, and repository name plus numeric ID before token lookup. It substitutes Worker-held repository-scoped Basic auth and performs verified HTTPS with manual redirects. Sibling paths, encoded separators/endpoints, extra service selectors, malformed policy, non-Git paths, different hosts/ports and HTTPS injection requests fail closed. Redirects are cancelled/refused before following them.

Bodyless upload-pack advertisements retain the bounded 404 publication backoff. Upload-pack POST is now single-attempt so an arbitrary body can stream without being retained for retry; receive-pack POST also streams exactly once. Neither transport failure nor an HTTP POST is proof a publication did not happen. Existing Git checkpoint logic freshly inspects remote SHA after unknown publication; its focused regression tests remain green.

Preview capabilities stay transient and Project-bound. Auth/control cookies, Authorization, forwarding spoofing, Cloudflare identity and visitor port headers are removed before native forwarding. Host remains `localhost:5173` with trusted original X-Forwarded-Host/Proto; no new Vite allowed-host workaround or hostname scheme. Methods, streaming bodies/status/headers, full query and individual allowed Set-Cookie fields survive. Public HTTP including GET and WebSocket upgrades are attempted once. Passive requests inspect the existing dev role and never start stopped compute; ensure/browser.open retain explicit readiness ownership.

The bridge preserves the negotiated subprotocol and text/binary frames, uses the canonical QuotaPolicy workspace allocations (32 connections/attempts and 1 MiB frames by default), closes both ends and removes listeners on close/error/send/accept failure, and releases admission exactly once. No frame queue, global alarm, monitor or reconnect loop was introduced. Active sockets extend lifetime only while connected. After DO replacement the browser uses normal authorized reconnection; deployed replacement/reconnect acceptance remains 193. Semantic results are byte-bounded during consumption and a stalled stream is cancelled within the resolved semantic budget; timers are cleared on settlement.

### Validation and remaining integration

- Focused Vitest: **99 passed** across container policy, native lifecycle/policy reconstruction, preview security/host routing, bridge cleanup, semantic adapter, Git recovery and command-bound tests. These include rejected origins/encodings before token minting, streamed lost-response push without replay, private-port spoofing, POST/query/cookie preservation, stalled semantic response cancellation and bridge failures.
- Complete `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox`: **18 passed** across three actual Docker/workerd suites. Existing 15 I/O/lifecycle/semantic image tests remain green. Three native network journeys prove missing-policy denial, scoped rejection after DO eviction without losing source, registry HTTPS, cold authorized preview without wakeup, body/query/header/cookie preservation, separate semantic access, normal starter-lock installation, real Vite 6.4.3 connection/subprotocol, HMR update from edited source, active connection beyond the two-second native inactivity fixture, and closure when Vite stops. The transport fixture intentionally omits the D1 Vite plugin; complete application/D1 acceptance is 193. Unique image tags/main/proxy containers are cleaned by the existing ownership-checked fixture.
- Config package typecheck and all **20 config tests passed**; preview allocations are owned by QuotaPolicy, without new environment fields.
- Worker types generation passed with the pinned Wrangler. Architecture, docs, test conventions, configuration/secrets scan and Sandbox package/shim parity checks passed. Scoped Biome and `git diff --check` passed.
- `corepack pnpm check` was attempted, then rerun with the Wrangler log-directory restriction removed. It stops at Platform typecheck with **11 remaining Task-192 integration errors**: old factory imports in coordinator/snapshot service/IDE runtime; old ISandbox imports in workspace and D1 import/export/local-D1; resulting IDE process callback typing; two obsolete compute-control test signatures. No new native networking file has a type error. Later ordinary test/build stages did not run, so the full gate is **not green**.
- WorkspaceManager's broader old-I/O tests were also inventoried: **5 passed, 11 failed** from the still-unmigrated file/process/D1/dependency interfaces. The Git policy fake/assertions now use the native seam, including warm admission. No failing assertions were weakened; full source/D1 integration and test migration remain 192.

Docs impact: updated active architecture, code-architecture, configuration and testing contracts for native egress, fixed private ports, fetch-vs-RPC WebSocket transport, lifetime/bounds and explicit native test prerequisites. Updated task queue/parent sequencing.

Provider tests: actual local Container/shim/workerd and npm registry executed; live GitHub scoped clone/push/checkpoint, deployed preview/browser/dashboard journeys, interruption reconnect and Cloudflare cutover were not executed. They remain explicitly assigned to 193 after 192 integrates the product path. Local HMR is not proof of cloud socket lifetime, scoped publication or Test1's historical cause. Stop here before broader workspace/checkpoint/schema integration.
