# Task 292 — Website Template Catalog and SEO/Working/Live Acceptance

**Status:** Complete — 2026-10-08. Website v1 published; complete hosted acceptance and cleanup passed.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Tasks 289–291 and optional database foundation.
**Successor:** [293 — Game Starter Source](293-game-starter-source.md)

## Task-size gate — coordinated immutable-template promotion
```text
[x] one dominant outcome: publish Website v1 and prove real static/SEO/Cloudflare lifecycle
[x] immutable catalog + real Project acceptance are coupled for this version
[x] no Website source redesign
[x] <=3 milestones
```

## Goal
Add public template key `website`, freeze exact Website v1, and prove a fresh Website Project through Working, source-only checkpoint/recovery, Astro production build, SEO output, and Live with no database.

## Catalog
Create immutable Website v1:
```text
template key = website
database_enabled = false
active version = Website v1
source_ref = website/1/sha256:<exact digest>
initial Git SHA = exact retained Website source
```

App remains default. Do not alter Basic/App/starter retained artifacts.

## Public creation
Prove:
```text
projects.create({ name, template: "website" })
→ exact Website v1
→ database_enabled=false
```

Unknown/inactive keys retain existing validation behavior.

## Working acceptance
Fresh Website Project:
```text
hydrate exact immutable source
frozen install
pnpm check
Astro dev on canonical port 5173
home/about/contact pages render
navigation works
health endpoint works
HMR after focused content/style edit
no DB config/migration
```

Working/private preview must not become a public canonical origin. Prove the starter's chosen development SEO behavior matches Task 291 (e.g. canonical omitted or development-safe/noindex behavior) and does not expose signed preview URL as canonical metadata.

## Source-only checkpoint/recovery
Through public workspace path:
```text
manual checkpoint
snapshot_id=null
no DB snapshot
physical Sandbox destroy
restore source
Website works again
```

## Production build / Live acceptance
Release exact checkpoint using Astro production profile.

Build evidence:
```text
trusted astro build profile selected
VIBEEASY_PUBLIC_URL = exact canonical Live Project URL
normalized artifact accepted
```

Release steps:
```text
build succeeded
database skipped
migrate skipped
publish succeeded
health succeeded
activate succeeded
```

Live proof over canonical URL:
```text
HTML page served
assets served
/health served
navigation/pages served
```

## SEO acceptance — Live
Inspect actual built/served Live HTML and generated static files.

Prove at minimum:
```text
html lang present
unique page title
meta description
canonical points to exact Live URL/path
Open Graph URL/title/description/image are canonical/public
Twitter/social card metadata valid for chosen baseline
robots.txt reachable
sitemap reachable and uses Live origin
sitemap contains expected prerendered routes
favicon reachable
image dimensions/alt/layout behavior correct for starter sample
```

Do not use SEO scores as the only proof. Assert concrete metadata/output.

If a social image URL is absolute, it must use canonical public Live origin.

## Static-first proof
Prove ordinary content pages are prerendered and do not introduce unnecessary client hydration/runtime JS.

Do not require zero JavaScript as an absolute future product invariant; prove the v1 baseline is static-first.

## No-DB proof
Control-plane/provider evidence:
```text
no development DB snapshot
no production database row/provider D1
candidate has no DB binding
database/migrate skipped
```

## Astro build-profile regression
The acceptance should use the same exact profile Task 289 introduced, not a task-local special command.

Also rerun representative App/Basic Vite build regression so the additional framework support did not weaken those profiles.

## Accessibility/responsive
Use existing browser tooling to verify representative desktop/mobile:
```text
semantic landmarks/headings
keyboard navigation/focus
mobile nav/reflow
contrast in starter baseline
no page errors
```

## Cleanup
Follow exact Project/provider ownership cleanup conventions. Capture diagnostics before destructive cleanup.

## Acceptance criteria
- [x] Website v1 immutable identity/source retained;
- [x] public template selector works, App remains default;
- [x] Project starts DB disabled;
- [x] Working Astro pages/health/HMR pass;
- [x] source-only checkpoint/recovery passes;
- [x] Astro profile builds exact checkpoint using canonical public URL coordinate;
- [x] database/migrate skipped and no D1 exists;
- [x] Live HTML/assets/health pass;
- [x] concrete canonical/meta/OG/social/sitemap/robots/favicon assertions pass;
- [x] v1 baseline is static-first with no unnecessary hydration;
- [x] responsive/accessibility checks pass;
- [x] Vite App/Basic build regressions pass;
- [x] owned cleanup verified.

## Stop condition
Stop when Website is a real public immutable SEO-ready starter with proven DB-less Working/Live lifecycle.

## Non-goals
```text
No DB enable in fixture
No persisted form
No CMS/auth
No custom domain
No SEO ranking claim
No Game work
```

## Completion report
```text
Website version ID:
Source_ref:
Initial SHA:
Fresh Project:
Working/HMR:
Source-only checkpoint/recovery:
Astro build profile:
Public URL coordinate:
Release steps:
No-D1 proof:
Live pages/health:
SEO assertions:
Static-first evidence:
Accessibility/mobile:
Vite regressions:
Cleanup:
```

## Implementation and validation record

Authoritative path: PostgreSQL immutable catalog → ProjectsService → retained
registry → leased template bootstrap/WorkspaceManager; ordinary checkpoint and
exact-source DeploymentBuilder/publisher. No new transport/provider path.
Text plus base64 binary assets use the same Git SHA/staging/promotion proof;
legacy artifacts stay byte-for-byte unchanged. Retry/unknown outcomes retain
existing Project leases, provenance, checkpoint and deployment semantics.
Docs impact: architecture.md, agent-interface.md, app-standard.md, testing.md,
README.md document Website selection and retained binary source; no new knobs.

Research: pinned Astro 6.4.8, Cloudflare adapter 13.7.0, sitemap 3.7.4,
Wrangler 4.147.0. Checked current official Astro 6 Cloudflare and sitemap docs
and repository's trusted astro-cloudflare-v1 profile. Node prerendering with
compile-time images and workerd health remains supported; sitemap uses Astro.site.
No provider API/lifecycle change or dependency upgrade. Source lacked standalone
.gitignore; add generated-output ignores before freezing so install/check/HMR
cannot dirty checkpoint with build/type/cache artifacts. Two PNGs require exact
binary manifest hydration instead of UTF-8 corruption.

First focused registry proof: 7/7 passed; cloud tooling typecheck passed.
Before image/native test: question is whether exact retained text/binary source,
frozen offline policy cache and managed Astro role actually start on port 5173.
Local source-only tests cannot prove image/offline/native behavior. Build one local
Project image, run selected Website native fixture with network disabled. Exact
fixture IDs/container observer own cleanup; image is normal local development
output. Follow with real PostgreSQL catalog/default/selection/constraint proof,
then fresh full gate and development rollout/hosted journey on credible candidate.

Focused catalog/default/retry/migration proof passed 11/11 on real PostgreSQL;
registry 7/7, image-contract 15/15, Platform/cloud typechecks, docs and architecture
passed. Sandbox-restricted Docker access failed before provider work; the same
commands with authorized Docker access passed. No product correction was needed.
Before fresh full gate: local image fetch is still progressing; source/catalog
and static/type checks are green. Question: do the final candidate's retained
binary hydration and additional catalog leave all deterministic owners intact?
Run corepack pnpm check freshly (default zero-cache), including actual Website
build/local workerd and representative App/Basic Vite regressions. No hosted
provider mutation; existing test teardown owns PostgreSQL/Worker resources.

Offline exact Website native startup passed 1/1 (58.23s test, 75.16s total):
initial Git SHA, actual health/Home/About/Contact, Working noindex/no-canonical,
no application D1 and repeated frozen offline install. Native teardown verified
three owned creations, zero residue. Actual Astro profile regression passed 12/12.
Its first sandboxed run failed binding local port 9229 (EPERM); authorized local
runtime access passed unchanged. No timeout/retry/test weakening.
Before development promotion: question is whether the verified new catalog/source
is served through current hosted native and production images. Local proof cannot
certify deployed images/routing. After fresh gate, inspect exact dev_ops Neon
catalog/migration ledger, apply ordinary additive 0022 only, and use established
development --platform-only rollout (Platform, Dispatch, Preview). No production
rollout, catalog replacement or existing Project deletion. Normal retained images
and Worker history are development resources; disposable hosted acceptance owns
exact synthetic Project/identity/candidates/routes/source resources via fixtures.
Research additionally checked pinned Astro 6.4.8 release and current Wrangler
commands; unchanged repository deploy wrapper remains authoritative.

Fresh full gate passed 31/31 tasks, zero cached, 3m39.902s. The first development
migration preflight stopped before connecting: dev_ops intentionally has no
DATABASE_URL. No mutation occurred. Use the existing test-config direct
VIBEEASY_CLOUD_TEST_DATABASE_URL and cloudTestConfig's verified disposable
development target instead, keeping the exact ledger/catalog preconditions.

Dedicated cloud-test target preflight and exact 22-entry ledger/Basic digest check
passed. Ordinary additive 0022 migration committed; Website v1 active and DB/Accounts
false; every prior retained version compared unchanged. Scratch migration helper
removed before rollout. No catalog/Project replacement or provider operation retry.
Development-only standard --platform-only rollout now follows the green fresh
candidate. It publishes normal Platform images and Dispatch/Preview coordinates.

Representative Vite proof: fresh root gate built Basic and tested retained App,
but does not execute the App build script. Run the actual authored App Vite build
separately to meet Task 292's explicit App/Basic build obligation. This local build
needs workerd ports, no hosted resource or credential; generated dist is normal
ignored output. No product/source changes or full-gate repeat needed.

App actual Vite build passed; Basic actual Vite build passed in fresh gate.
Development rollout's first Project image push is still active; all layers report
Pushed, but no digest/Worker acknowledgement. Read-only exact in-flight tag manifest
inspection (no provider mutation/retry) checks the first unconfirmed registry boundary.
Read-only exact image tag inspection returned not found while Docker push remains
running. This is unconfirmed registry finalization, not a deployment success or
product/native failure. No restart, second push, timeout adjustment or hosted
fixture admitted. Await the owning CLI and inspect its final outcome.

First rollout failed at registry HEAD for build-image layer 80d7b14fe617 after
Project image b8425e0b114ccc41c74b6427b7b975906294300075785c43e6354906b335ce90
and unchanged migration image were prepared. Exact build digest
440359ee090212a2d2cfe5ff77212f964c41fb1058efe667dc4d26d8135459cd is absent
on read-only registry inspection. Platform deployment history's latest is the
acknowledged 2026-10-09T00:58:31.503Z secret refresh
9681a256-03cf-424b-8109-f394452138c8, with the previous code/bindings. No Website
code upload was acknowledged. Pinned Wrangler 4.147.0 prepares every image before
Worker upload; failure was before that boundary. No hosted fixture/Project exists.
First read-only inspection permission review timed out before running; its one
permitted unchanged retry succeeded. This was review latency, not product evidence.

Next bounded experiment: one fresh standard development rollout on unchanged
candidate to distinguish isolated registry HEAD availability from repeat failure.
Existing Project/migration image digests can be resolved read-only; registry content
is immutable and the absent new build manifest is not a deployed candidate.
A cheaper read cannot establish image upload/preparation and code serving. Keep
ordinary provider/CLI bounds; no timeouts/retries or skips added. If this same
boundary fails again, reassess provider observation instead of repeating rollout.

Second unchanged rollout reused acknowledged Project/migration images, then failed
build-image layer PUT (2cee6930fe66) with a closed Docker VM network/proxy connection.
No build-manifest/Website code acknowledgement or hosted fixture exists. This is the
second costly failure at image publication: stop deployment repetition and isolate
image/layer size and registry/Desktop transport. Preserve both first failures;
inspect exact owned image layer sizes, supported provider limits/current CLI source,
and serving state before choosing any correction. No timeout change, Docker reset,
resource deletion or third rollout admitted.

Human identified local internet issues and explicitly requested continued work and
another upload. This supplies new transport evidence/authorization, superseding
repetition without evidence. Exact image size is 667,053,855 bytes; current official
Cloudflare image-management/limits docs impose instance-disk bounds, so no image-size
or source correction is justified. Preserve image/profile/candidate unchanged.
Inspect prior exact digest read-only, then resume normal rollout after restored
connection. No Docker/network reset, timeout change, dependency upgrade or image
format workaround. Normal fixtures still own all later hosted cleanup.

Third agent rollout also timed out on registry layer PUT response headers before
new Worker upload. Human ran the standard deployment command and reported
“Platform deployment complete for development!”. Hosted acceptance now targets
that acknowledged development rollout. Product/source/profile remain unchanged;
required fresh gate is already green. Run the full selected Website cloud file:
public OAuth/create, exact text/binary hydration, frozen check, Working SEO/HMR,
source-only checkpoint/physical recovery, exact Astro Live provenance/SEO/assets,
keyboard/mobile/contrast and no-D1. Local tests cannot prove hosted images/serving.
Existing exact-owned world/release fixtures settle operations and remove synthetic
Projects, identities, candidates/routes and source objects; no production target.

Hosted first failure: run e2e-e0f4bb7a976b, Project
prj_01m4f46y83f58rgb7mhgv5m7qd; serving Platform release
2b1987db88496e6ca3a9332e1d60824237043a0c, contract 1. Exact retained
hydration/install/check passed; browser/HMR failed without a safe source location.
Cleanup verified, zero failures; no checkpoint/deployment was created.
Local actual pinned Chromium navigation reproduced exact Home/About/Contact
assertions successfully: rejected heading-whitespace/role-toolbar hypothesis.
Official Astro dev-toolbar and Playwright locator docs confirm shadow DOM
matching; pinned local DOM observation confirms role headings remain unique.
Next experiment: independently selectable Working browser/HMR journey with identical
real prerequisites and assertions; full journey retained. Add safe source-location
and phase diagnostics, no external bodies/tokens. Local rendering cannot prove
hosted health/SEO/HMR. Development synthetic Project only; existing fixtures own
cleanup. No product correction, deadline increase or deployment required.

Focused run e2e-63b2490e9147 passed Working rendering, health/SEO, navigation
and source HMR; failed only CSS HMR at line 245. Cleanup verified, zero failures.
Local exact CSS mutation passed and computed rgb(20,40,60)/solid/3px; no formatting
correction justified. Next narrow same public ensure/Git identity/browser journey
omits repeated manifest/install/check audits (full journey retains them) and records
only synthetic computed outline values plus websocket counters on failure.
Hypothesis: content reload followed immediately by style edit can precede HMR
connection readiness; alternative is hosted CSS transformation/serving mismatch.
Local cannot distinguish these hosted effects. Development only; exact-owned
fixtures clean resources. No product correction or deadline change. Remove probe
after preserving evidence before final clean acceptance.

CSS probe run e2e-f12f404daa8c failed with computed outline color rgb(37,47,39),
width 3px, style none. Three sockets opened, five frames received; all cleanup
verified. The expected style was not applied, not a CSS color serialization issue.
Pinned Vite 7.3.7 client source confirms connected/update/full-reload handling;
current official server docs confirm proxy websocket requirement. Next change only
experiment ordering: apply CSS before source HMR to falsify reload readiness,
observe source/delivered-content booleans on failure. Same public path, no product
patch or deadline change. Full journey retains all proof; fixtures own cleanup.
Research: https://vite.dev/config/server-options,
https://playwright.dev/docs/locators, https://docs.astro.build/en/guides/dev-toolbar/.

CSS-first focused journey passed (77.56s). Reordering is evidence for content
reload/connection sequencing, not a product correction. Final harness restores
content-before-CSS ordering, tracks the exact pinned Vite `[vite] connected.`
console event per main-frame navigation, and awaits that actual condition before
each edit. No sleep, rerun, deadline increase, or assertion weakening. Temporary
socket/CSS probes removed. Next focused journey verifies correction and exact-owned
cleanup; full source/recovery/Live acceptance still required, along with fresh gate.

Clean corrected Working journey passed (88.89s; one narrow test selected, full
journey intentionally not selected). Original content-before-CSS sequence now
passes without deadline changes. Cloud tooling typecheck and safe-location
regression passed; task-owned local server stopped, authored CSS restored exactly.
Final acceptance question: does the cleaned final catalog/image/harness candidate
prove every deterministic invariant and full hosted source/checkpoint/recovery/Live
path? New evidence: focused browser/HMR correction passed. Run fresh uncached
`corepack pnpm check` plus `corepack pnpm test:cloud
tests/cloud/website-template.cloud.test.ts -t 'complete source-only recovery and Live'`.
Root gate owns local Docker/workerd fixtures; hosted selected full journey owns
exact development Project/identity/candidate/routes/backups cleanup. Independent
targets can run concurrently. Cheaper focused tests cannot prove final complete
contract. Expected cost: ~4min root and one full hosted synthetic lifecycle.
No further rollout: only test synchronization changed since serving deployment.

Fresh gate passed 31/31, zero cached, 3m1.242s. Full hosted run
e2e-6e47325c4d4d / prj_01m4f5bf9kezvvnagjqamdmjgh passed Working/HMR,
source-only physical recovery, exact deployment provenance/steps and provider
no-D1 proof, then failed the blanket script regex on the Cloudflare-injected
analytics beacon. All cleanup verified (2026-10-09T01:50:26.543Z), zero failures.
Official RUM docs document edge injection, and beacon changelog documents module
format (2026-07-13) and automatic SRI. Repository has no authored beacon.
https://developers.cloudflare.com/speed/observatory/rum-beacon/
https://developers.cloudflare.com/web-analytics/changelog/
Preserve zero-script standalone production-build proof. Hosted assertion now
rejects islands, inline/application scripts and every external script except at
most one exact Cloudflare analytics module/SRI beacon; negative tests cover
spoofed host, credentials, path, query, inline code and missing attributes. No
provider setting or authored source change. This follows the task's explicit
static-first invariant rather than imposing zero JavaScript at the serving edge.
Next: focused classifier/typecheck, then fresh gate and complete hosted journey.
Cheap fixture test proves the observed assertion classification; only full hosted
acceptance can verify remaining SEO/assets/mobile/keyboard assertions. Same
development target and exact-owned cleanup, no deployment needed.

Final strict-classifier regression and cloud tooling typecheck passed. Fresh final
gate passed 31/31 tasks, zero cached, 2m58.719s. Current full acceptance owner:
e2e-2c7696a21bbd / prj_01m4f5t2nrejjr7ykeknhbc7ac
(internal 01a11e5d-0ab8-74a5-83fa-6e9d62b61d4c); identity read from its
private fixture ownership receipt and bounded read-only PostgreSQL lookup.
Previous failed full run cleanup completed; no parallel hosted lifecycle exists.

## Final completion report

| Evidence | Result |
| --- | --- |
| Website version | `01995b6f-0000-7000-8000-000000000007` |
| Source reference | `website/1/sha256:4289e1bf771afa0bc3979a5338f5a6a13aef3de4bddefd202f1e3ed87965b0c8` |
| Initial Git SHA | `fd1aa90695332b1475b3ad53838e27f12092e2e9` |
| Fresh Project | `prj_01m4f5t2nrejjr7ykeknhbc7ac`, run `e2e-2c7696a21bbd` |
| Working/HMR | Home/About/Contact, health, private SEO and content/CSS HMR passed |
| Source-only recovery | Snapshot null, exact durable backup, physical destruction, saved SHA/content restored; unsaved content discarded |
| Astro build | Exact checkpoint/source-backup provenance and Git SHA verified against accepted artifact |
| Public coordinate | Exact canonical Project Live origin in artifact, canonical/OG/social metadata and sitemap |
| Release steps | Build/publish/health/activate succeeded; database/migrate skipped; active pointer confirmed |
| No D1 | Project disabled; no production database/candidate binding/provider D1 or snapshot |
| Live output | Home/About/Contact, health, favicon, social image, compiled responsive images and CSS served |
| SEO | Unique titles/descriptions, language, canonical/OG/Twitter values, robots and sitemap paths/origin verified |
| Static-first | Authored build has no scripts/islands; hosted HTML only permits strictly identified edge analytics beacon |
| Accessibility/mobile | Actual text contrast >=4.5, 1280/320px reflow, keyboard navigation and skip-to-main focus passed |
| Vite regressions | Actual App build passed separately; actual Basic build passed in fresh gate |
| Cleanup | All full-journey assertions and cleanup guard passed; all seven exact owned Projects absent in bounded PostgreSQL verification |

Final full hosted selection passed: **1/1**, 356.38s (357.37s total).
The separate Working test was intentionally not selected in this full run; its
clean original-order content/CSS regression previously passed 1/1 (88.89s).
Fresh `corepack pnpm check`: **31/31 tasks, zero cached**, 2m58.719s.
Native retained Website startup: 1/1, three owned creations, zero residue.
Focused registry/image/PostgreSQL/build-profile proof remains green as recorded
above. Research used official docs/changelogs and exact pinned source plus observed
local/hosted behavior; no dependency upgrade or provider setting change.

Debug residues: removed — temporary CSS/socket probes, scratch migration script,
owned private run logs and exact settled ownership receipts. Local browser/dev
processes stopped; authored CSS restored byte-for-byte. Redacted first failures
are preserved above. Intentionally retained: normal ignored dependency/build/image
caches and private Wrangler CLI diagnostics (local tool owner), and the intended
development deployment/image history (platform deployment owner). Unresolved: none.
Final worktree contains only intended source, tests, migration and active docs.
Next executable task: **293**, Game starter source; no Game changes made here.
