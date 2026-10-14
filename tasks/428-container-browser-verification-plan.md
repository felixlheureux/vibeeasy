# Task 428 — Container Browser Verification

**Status:** Native replacement implemented; remaining acceptance stays in [434](434-container-browser-hosted-acceptance.md). **Parent plan, not executable.**
**Current scope amendment — 2026-10-14:** [505](505-hosted-preview-removal-plan.md) supersedes the previously retained human preview. 506–513 remove it after in-flight 452. No preview-preservation requirement below is executable authority to restore the feature.
**Retained children/evidence:** 429 tooling, 430 images, 431 local application origin, 432 agent tool cutover and 433 Browser Run retirement. Completed 436–440 evidence is historical; their feature is retired, not retroactively marked failed.
**Queue:** 434 remains after 337, followed by 339 then 341–345; [README.md](README.md) is authoritative.

## Human outcome and current boundaries

Agents verify applications with finite ordinary Playwright/Chromium inside Project compute through workspace.exec and bounded workspace.read_image. Local startup and verification are optional development tools, not prerequisites for source access or saving. Humans review confirmed Live releases; there is no hosted development URL, dashboard iframe or preview API.

Keep image-owned tooling, Project-authorized image access, ephemeral screenshot/profile exclusion from saved source, exact local App origin and real App auth/D1 checks. Preserve Project isolation, command unknown-outcome handling and owned process cleanup. Do not recreate Browser Run, MCP browser tools, preview ingress or a compatibility layer.

507 removes the prior hosted-origin dependency from local App auth; 510 packages exact preview-free artifacts; 513 accepts their coherent development rollout. 434 retains meaningful native interaction/failure/image and actual supported-host image-consumption proof. Protocol-shaped output is not proof a host used the image. Existing human deferrals and unresolved cleanup remain explicit.

## Research and proof

Use current pins and official Container/Playwright/MCP/Better Auth sources under docs/external-dependency-research.md. Prior research and implementation records are observations of their named revision, not current provider acceptance. Default ensure still does not start the app; explicit local startup supports browser checks without any public route.

Complete this parent only for the retained native replacement after 434's actual evidence/deferrals are reconciled. 513's preview retirement is separate; no task may label retired human-preview checks passed because their feature was removed.

## Local MCP cutover status — 2026-10-13

Tasks429–433 are locally complete.432 removes all five MCP browser tools and
advertises finite standard Playwright plus image reading; actual modern/legacy,
PostgreSQL, native PNG/cleanup and fresh32/32 gate passed. No rollout or named-host
image claim.433 removes the REST/provider/session/observer/quota path locally;
actual router/DO/PG/native preview+PNG proof and fresh32/32 gate passed. Its
ownership-safe drain recipe gates the isolated quota namespace deletion;434 owns
actual development drain/rollout.436–438 are complete locally with native/fresh
deterministic proof;439 is next.439–440 and434 remain required before parent completion.

