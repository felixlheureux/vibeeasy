# Task 505 — Completely remove hosted Project preview

**Status:** Suspended at final acceptance, 2026-10-14. **Priority:** P0. **Parent plan, not executable.**
**Human direction:** Remove hosted preview before the workspace reliability redesign; no legacy code or backward compatibility. **452 and 506–512 are implemented; 513's development retirement settled, its acceptance is suspended, and the human explicitly selected 453 next.**
**Queue:** narrowed 453 → 454–470 → existing 493/471 sequence; suspended 513 requires explicit resume. The authoritative full order is [README.md](README.md).

## Product decision and precise boundary

Remove the human dashboard development preview, external development URLs, human preview startup/navigation APIs, signed navigation capabilities/cookies, public HTTP/WebSocket/HMR proxy, embedding/message protocol, dedicated preview Worker, preview-only configuration and provider resources. Remove implementation, tests exclusive to that feature and obsolete instructions; hiding the UI, disabling a flag or leaving dormant infrastructure is not completion.

Keep the Project workspace, file/exec/process/log/source-download functions, optional local app startup, image-owned Playwright/Chromium and image reading, local App authentication, source/checkpoint/deployment semantics, production health checks and Live serving. Framework-owned local HMR remains useful; platform-hosted preview HMR does not. Semantic tooling remains optional. Do not remove all things containing the words Working, browser, preview or fetch by lexical replacement.

Humans review the confirmed deployed Live application. Until 483/485 implement the future source-save model, keep the actual current checkpoint/save/release meanings. Later autosave persists source without publishing. A dashboard visit, status refresh, local check or save-status read never implicitly deploys. Human feedback now requires release and concerns already-published behavior; no staging/review service is added in this work.

This decision supersedes preview-preservation requirements in 493/471 and the remaining 428/434/435 scope. It does not rewrite completed proof as never having happened or waive retained native image/auth/source obligations. The planning commit changes task contracts and indexes only. Active architecture and AGENTS.md still describe deployed/current code until the responsible implementation child changes code and docs together.

## Current-source audit

Baseline main 345cd1388c225e0b14052db4aa60553f2282ebbc, after 451. Read current main before implementation and preserve 452/concurrent work. No runtime test, rollout or provider deletion was performed during authoring.

| Existing owner | Removal consequence | Child |
| --- | --- | --- |
| Dashboard PreviewOpen/WorkingApp, private transient capability and frame messages | Keep workspace/setup/source summary and confirmed Live; delete viewer state and controls | 506 |
| CloudflareWorkspaceRuntime.workingAuth builds HTTPS origin through buildPreviewHost; App auth-origin admits preview proxy shape | Fixed local origin must work before preview coordinates disappear | 507 |
| IDE previewStart/previewUrl; workspace preview/preview_start fields; BFF worker matching preview routes | Delete operations/fields and external status probes, not optional compatibility output | 508 |
| Platform host dispatch, preview-app/proxy, native preview websockets/lifetime | Remove public ingress and native preview transport, preserve private/local callers | 509 |
| App/Basic/Game working-app-bridge plus immutable JSON; registry contains app-v1-retained | Remove authoring and bundled integration; exact source identity/caller disposition required | 510 |
| apps/preview and deploy-platform; CONFIG_CONTRACT preview variables/secret | Remove deployment unit and actual projections, not only package source | 511 |
| enable_preview_routing gates Auth/API/dashboard Custom Domains and application_namespaces TLS | Separate retained ownership before deleting flag; preserve stable domain identities | 511/513 |
| application_namespaces certificate covers apex, preview wildcard and Live wildcard | Verify new retained-domain pack Active before deleting old shared pack; no Live TLS outage | 511/513 |
| Cloud PreviewBrowser/DashboardPreview helpers mix preview with source/auth/recovery evidence | Delete exclusive tests, migrate retained assertions to native/Live owners | 512 |
| Worker/DNS/routes/secret and old template consumers exist outside Git | Exact development inventory/retirement and matched retained behavior proof | 513 |

## Ordered executable children

| Task | One outcome | Predecessor |
| --- | --- | --- |
| [506](506-dashboard-preview-removal.md) | Remove the dashboard preview and use Live for human review | 452 |
| [507](507-local-app-auth-without-preview.md) | Run authenticated local apps without a hosted preview origin | 506 |
| [508](508-preview-api-and-status-removal.md) | Remove preview APIs and public readiness contracts | 507 |
| [509](509-preview-ingress-and-native-transport-removal.md) | Remove hosted preview ingress and native proxy transport | 508 |
| [510](510-preview-free-template-artifacts.md) | Publish template artifacts without dashboard preview integration | 509 |
| [511](511-preview-configuration-and-infrastructure-removal.md) | Remove preview deployment and infrastructure declarations | 510 |
| [512](512-preview-test-and-guidance-retirement.md) | Retire preview fixtures and reconcile the supported workflow | 511 |
| [513](513-preview-removal-development-acceptance.md) | Retire deployed preview resources and accept the retained product | 512 |

The sequence follows the template's sizing rules: UI, local auth, public contract, native ingress, template publication, config/infrastructure, retained verification/guidance and integrated rollout are separate outcomes. Each child has at most three milestones. If its actual caller set becomes another independently reviewable outcome, split before coding; do not add a generic migration framework. No independent deployment of these intermediate commits.

## Source and template identity

No backward compatibility is required for removed preview APIs, metadata, hostnames or platform template readers. Old clients reload against the new supported surface; missing endpoints remain normal absent routes.

This is not permission to delete user files, Projects, saved revisions or production data. Existing customer source/saved snapshots may contain generated bridge text; those exact user-owned bytes are not an active platform compatibility implementation and must not be rewritten or purged. Retire platform-owned bundled preview artifacts only after exact consumer inventory. Preserve selected template bytes through the existing durable-source path for Projects that still require them; missing/corrupt source remains a real error, not a new-template fallback. Do not mutate a content hash, silently reassign a bootstrap reference, create a compatibility registry or rely on a future automatic reset. 492/489's earlier development reset authority stays with those tasks.

One-time owned resource/catalog cutover actions are allowed only within the defined preservation and development scope. No persistent importer, dual reader, alias or feature flag remains. An inability to preserve source or prove resource ownership blocks the affected destructive action; it is not solved by an empty success or a legacy implementation.

## Assertion preservation and final residue ledger

Before deletion, record old owner/assertion → retained owner or removed feature → evidence. Keep ordinary source/DB recovery, real App auth/CSRF, Project isolation, native command/image lifecycle, deployment activation and previous Live release continuity. Preview-only host/cookie/iframe/HMR behavior is removed; endpoint/ingress absence replaces the relevant reachability proof. Do not retain whole feature suites solely to keep counts constant, and do not delete a mixed suite's unrelated assertions.

Each child records owned source/config/docs/test deletions. 513 audits final repository plus deployed resources: no preview app/package; route/service/schema/field/issuer/verifier; public native proxy/socket/quota; frame/message bridge; bundled artifact fallback; environment/secret/deploy/test runner hook; obsolete active feature instructions; Worker/direct workers.dev ingress/DNS/route/binding; or obsolete preview certificate SAN. No disabled object, state-only removal, alias, deprecated parser or compatibility test counts as cleanup.

Do not remove generic credential redaction, account session handling, generated-App auth root, framework HMR, local verification image capabilities, semantic transport, source backups, production Dispatch/KV or shared TLS merely because previews used them. A remaining match is classified by actual ownership, not ignored en masse.

## Existing task reconciliation

- 452 is complete locally, with its hosted handoff retained in 470. 453 follows 513 and now owns workspace/local process observation diagnostics only; 449/470 drop removed preview failures while retaining no-wake/source/auth evidence.
- 493 and 494–504 consume a preview-free baseline. 497/498 retain local source/process truth, no preview eligibility; 502 maintains the new guide after execution/autosave changes.
- 471 and 472–492 retain local writers/dev processes; 486 extends the retained Working/source summary, never recreates the iframe.
- 428/434 retain native tooling, real local App auth, image delivery/host evidence and exact old cleanup. Human-preview acceptance is superseded, never marked passed. 435's implementation history is not reopened; its obsolete feature instructions are removed with 512 after implementation.
- 323/324/337 and 338/339–345 baseline the actual retained product. 340's PreviewBrowser-only optimization is canceled; its file contains only a cancellation record, with no executable preservation instructions. No optimization of a deleted helper. 342 may only reuse browsers among real surviving test-runner consumers; container Chromium is separate and no sharing code is added if no useful surviving candidate remains.
- 35/CLOSED_BETA and future installer/onboarding instructions must be reconciled to the implemented model by 512; do not reopen completed historical checks.

## Official research checked 2026-10-14

| Source | Planning consequence |
| --- | --- |
| [Cloudflare ACM certificate rotation](https://developers.cloudflare.com/ssl/reference/certificate-rotation/) | Hostname changes use a new pack; wait for Active before deleting the old one. Shared Live coverage must survive preview removal. |
| [OpenTofu lifecycle](https://opentofu.org/docs/language/meta-arguments/lifecycle/) | Creation/deletion ordering is not certificate readiness. Inspect pinned provider plan and real coverage; do not drop state instead of retiring resources. |
| [Better Auth options](https://www.better-auth.com/docs/reference/options) and [security](https://www.better-auth.com/docs/reference/security) | Use explicit local development origin and preserve CSRF/trusted-origin enforcement; never add localhost trust to production. |

These are documented constraints, not proof of deployed versions or successful retirement. Implementers verify installed pins/types and record consequences under each task; no dependency upgrades are prescribed.

## Acceptance and stop

513 closes this parent only after a coherent development rollout, exact provider retirement receipts, preserved source and actual retained source/local-auth/native-image/Live behavior. Required unavailable/failed checks stay explicit; 434's named-host deferral remains separate. No new preview/staging system, runtime coordination rewrite, autosave implementation, performance campaign or production environment mutation belongs here. The human subsequently suspended incomplete 513 acceptance and explicitly selected 453 next; that queue exception does not close this parent.


## Implemented child ledger

506: local acceptance complete; [its record](506-dashboard-preview-removal.md)
contains exact focused/package/compiled/fresh gate evidence and inspected before/
after UI. Dashboard iframe/start/capability/message/alias owners are deleted.
Retained workspace observations/setup/source, scope cancellation, Form/Account/
Guide and confirmed-current-versus-next Live assertions remain in their actual
owners. Viewer-exclusive assertions retire with the feature; no disabled viewer
or compatibility script alias remains. Shared backend/cloud/native fixture
migration stays with 512. No hosted cutover or provider deletion occurred; 513
still owns coherent rollout/retirement and retained-product proof.

507: local acceptance complete; [its record](507-local-app-auth-without-preview.md)
contains focused real App/workerd/D1, two isolated native Chromium and fresh
32/32 repository-gate evidence. Managed runtime derives the exact fixed local
origin without preview coordinates and versioned identity replaces prior-origin
roles. Native preview-proxy login assertions retire with that feature; local
signup/login/session/cookies/protected data/logout remain in the native owner,
while 13 additional direct origin/callback cases run in Platform's App-auth fixture.
Original App test/artifact parity and production HTTPS/ownership tests remain.
No root rotation, template publication, hosted cutover or provider deletion;
510/511/513 retain their assigned boundaries.

508: local acceptance complete; [its record](508-preview-api-and-status-removal.md)
contains fresh 32/32 repository, native 2/2 selected and compiled dashboard proof.
Preview API/BFF operations, public fields/schemas, signer/issuer/probe and human IDE
startup wrapper are deleted. Registered not-found tests replace capability-only
assertions. Real PostgreSQL state/admission/auth/source tests, actual modern/legacy
MCP and all scripted AX preserve surviving behavior; original inspection causes
propagate without fabricated cold. Unit694→670 and integration538→512 reductions
are explicitly accounted for in the child. Native receiver/guards and ingress
verifier/markers remain only for 509's existing boundary; signing is test-only.
The cloud preview fixture's private test expectation remains solely until 512
migrates mixed assertions; no public compatibility schema/route/output remains.
No hosted cutover or destructive resource change occurred.

509: local acceptance complete; [its record](509-preview-ingress-and-native-transport-removal.md)
contains fresh32/32 repository-gate and15 distinct native-case proof on a new
isolated image, with all35 owned creations settled and zero residue. Hosted
classification/bootstrap/proxy/token/WebSocket/native-fetch and active-only human
startup are deleted. Old reachability assertions are replaced by real router and
retiring-entrypoint refusal matrices. Private semantic/local readiness, native
response lifetime, source/Git/SQLite/lease/cancellation, local auth/Chromium and
all template application assertions retain real owners. Exclusive local embedding/
HMR helpers retire with the feature; mixed fixtures/test-only host formatting remain
512. apps/preview404 entrypoint and exclusive tests disappear with511's deployment
unit. No template publication or hosted/provider mutation;513 still owns exact old
session/resource settlement without source-destructive reset. Queue now510; user
requested stopping after509, so510 has not begun.


510: local acceptance complete; [its record](510-preview-free-template-artifacts.md)
contains exact source-ref/Git identity transitions, authoring/bundle parity,
standalone local-auth/build proof and fresh32/32 repository acceptance. App/Basic/
Game/internal acceptance bridges, dashboard injection and retained App fallback
are deleted; Website stays byte-identical. Mixed proxy-session assertions retire
with preview; local signup/login/session/Notes/logout and HTTPS Live cookie/origin
proof remain in actual App workerd/D1 owners. Historical migration assertions remain
metadata checks; current catalog resolvability and old-ref refusal have real owners.
Migration0030 atomically checks exact prior refs and all active/archived source
consumers under writer locks; saved checkpoints/backups remain identical. No hosted
publication or customer/source/provider mutation. 513 must verify actual archives
and preserve bootstrap-only consumers while the prior serving revision remains,
then publish the matched candidate; a blocker cannot authorize reset, missing-source
fallback or a retained old platform reader. No task-owned debug/provider residue.


511: local acceptance complete; [its record](511-preview-configuration-and-infrastructure-removal.md)
contains fresh 32/32 uncached repository proof, five backend-free infrastructure
cases, exact development state inventory and inspected non-applying staged plans.
Preview package/deploy/config/Doppler/Worker projections, shared preview flag,
DNS/routes/outputs and viewer framing allowance are deleted. Stub-exclusive one
Platform/six root refusal cases retire with the executable; the real Platform
host/refusal matrix remains. Retained domain/TLS/Live assertions move to the Live
infrastructure owner. Shared domain/certificate addresses and recorded Live/
Dispatch/KV identities are preserved; the development root now passes its existing
Live inputs. Pinned provider host-subset suppression requires an exact-host guard
and staged old-pack preservation until new Active/TLS proof. No apply/deletion,
publication or rotation occurred. Historical cloud fixture host constants remain
only for 512's migration; no runtime compatibility input remains. 513 owns exact
Worker/direct-access/secret/DNS/route/SAN retirement and retained-product acceptance.

## 512 local verification/guidance closure

[512's assertion ledger and completion evidence](512-preview-test-and-guidance-retirement.md#assertion-ownership-ledger--accepted-local-implementation)
map removed viewer contracts to explicit retirement and retained source/D1/auth/HMR/
recovery/release checks to native, supported Project-resource or Live owners. No
hosted navigation helper/host formatter remains. Runner dashboard/Live browsers
and finite image-owned Chromium have separate lifetimes and credentials. Obsolete
feature instructions are deleted with repaired links, while mixed unresolved source/
cleanup evidence and 434's host deferral remain truthful. Fresh deterministic gate
passed; no publication or deployed deletion occurred. Task 513 is the next executable
and owns fresh matched hosted acceptance and exact preview resource retirement.

513: [execution checkpoint](513-preview-removal-development-acceptance.md#execution-checkpoint--2026-10-14)
passed fresh deterministic acceptance and inspected exact development ownership.
The initial old-Game source blocker was subsequently removed by explicit human
authorization: Tamagotchi's compute was destroyed and its Project row deleted.
The separate private DO-state limitation remains explicit. Refreshed retained-source
archives verified, migration 0030 and coherent development publication succeeded,
and exact preview Worker/DNS/route/signing-secret/old-certificate retirement settled.
Provider absence/direct-ingress refusal, retained TLS/Live continuity and a zero-drift
full plan passed. Retained-product hosted acceptance failed again in native App
Notes verification; the human requested suspension, owned cleanup and normal
termination. 513 remains incomplete and requires explicit human resume. The human
subsequently advanced the queue to 453 without certifying 513 complete; its
[handoff](513-preview-removal-development-acceptance.md#suspended-handoff--2026-10-14)
records the exact failure and cleanup. 434's separate named-host obligation is unchanged.
