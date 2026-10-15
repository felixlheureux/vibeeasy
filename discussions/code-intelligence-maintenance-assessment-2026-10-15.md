# Code-intelligence maintenance assessment — 2026-10-15

**Scope:** source review at `3edf339b7152112db3756061a4dcca6dc9512254`, plus current upstream documentation. This is an assessment, not a runtime benchmark, usage report, new execution queue or authorization to remove a product capability.

## Recommendation

Retain the four existing semantic tools during the approved workspace redesign. Keep the service on demand, avoid adding languages or a generic language-server platform, and complete the already-planned separation of source access and optional runtime roles. Whole-feature removal is a credible later product cut, but the available evidence does not establish that users can lose semantic navigation without a material regression.

Removing only diagnostics would leave the shared startup/protocol/synchronization/recovery machinery needed by outline, definition and references. A partial feature cut therefore offers limited structural simplification. Replacing the LSP bridge with direct tsserver calls or a new library is a separate implementation tradeoff, not a demonstrated reduction in maintenance cost.

No code, dependency, public tool, test obligation, configuration or queue position changes as a result of this assessment. [497](../tasks/497-source-only-workspace-preparation.md) and [498](../tasks/498-independent-workspace-observations.md) already own independent source/observation behavior; this review does not expand their assigned acceptance.

## What exists and who calls it

| Layer | Observed responsibility |
| --- | --- |
| [MCP adapter](../apps/platform/src/ide/mcp.ts) | Registers `code.outline`, `code.definition`, `code.references` and advisory `code.diagnostics` under `workspace:read` |
| [REST adapter](../apps/platform/src/ide/http.ts) | Exposes the navigation operations through the same HeadlessIdeService |
| [IDE service](../apps/platform/src/ide/service.ts) and [admitted operations](../apps/platform/src/ide/admitted-operations.ts) | Project authorization, admission, source generation and result freshness; semantic preparation can mutate runtime state even though the public operation reads source |
| [Semantic runtime adapter](../apps/platform/src/sandbox/code-intelligence.ts) | Prepares dependencies, currently supplies development-DB recovery, starts/inspects/stops a managed semantic role, checks health/generation, reads bounded responses and validates public output |
| [Image service](../apps/platform/semantic/outline-server.mjs) | Private HTTP endpoints, request serialization, hand-written LSP frame/request handling, TypeScript version selection, source synchronization and normalization |
| [Docker image](../apps/platform/Dockerfile) | Pins `typescript-language-server@6.0.1`; generated Project dependencies supply the selected TypeScript/tsserver |
| [Public schemas](../packages/contracts/src/code.ts) and [interface contract](../docs/agent-interface.md#18-code-intelligence-semantics) | Workspace-relative bounded locations, one-based positions, omissions/truncation and advisory diagnostics |

The semantic role is started by a semantic request's readiness path; it is not an always-on platform service merely because its tooling is installed in the image. Once started, it has a managed lifetime and shares workspace resources. Source inspection alone cannot quantify memory, CPU, latency or Durable Object billing.

This is a custom integration around existing TypeScript tooling, not a custom compiler. Source files are limited to TS/TSX/JS/JSX; this is not full language coverage for every starter. Diagnostics do not replace an application's own compiler, framework checks or tests.

## Value and maintenance cost

Definitions and references resolve symbols; text search cannot distinguish all aliases, scopes and same-name symbols. Outline supplies bounded structure without returning whole files. Structured diagnostics reduce output parsing but remain advisory and already direct agents to `workspace.exec` for authoritative checks.

The cost is multiple lifecycle/protocol layers: IDE admission → Sandbox role/HTTP → LSP adapter → Project TypeScript. VibeEasy owns freshness barriers, generation checks, bounded reads, path filtering, startup/restart behavior and error transport across those layers. These are real maintenance responsibilities, but several enforce important boundaries while the feature exists.

Existing proof includes [adapter tests](../apps/platform/src/sandbox/code-intelligence.test.ts), [native restart cases](../apps/platform/tests/runtime/native/semantic-restart-fixture.ts), [cloud semantic cases](../tests/cloud/code-intelligence.cloud.test.ts) and [468's diagnostic evidence](../tasks/468-semantic-tool-failure-diagnostics.md). Their presence shows regression obligations, not current user adoption or a fresh pass. This assessment did not run them.

## Options

| Option | What becomes simpler | Cost / recommendation |
| --- | --- | --- |
| Retain current tools, isolate optional runtime dependencies | Source/ordinary observations can continue without healthy semantics | Recommended for the current redesign; use existing owners 497/498 |
| Remove only diagnostics | Diagnostic discovery/normalization and one public surface | Most shared process/protocol machinery remains; not the first cut |
| Remove all four tools and the service | Removes the semantic role, image dependency, protocol/synchronization code, tool contracts and exclusive tests/config | Largest cut, but loses semantic navigation and structured diagnostics; requires explicit product scope and demonstrated replacement workflow |
| Replace custom framing or use direct tsserver | May remove one protocol layer or some bespoke framing | Still needs ownership, freshness, bounds, error handling and upstream compatibility proof; no proven saving from source inspection alone |

If whole-feature removal is chosen later, inventory all actual callers, contracts/manifest/discovery, semantic role/native proxy, image tooling, quotas/timeouts, test fixtures and instructions. Delete only exclusive machinery; preserve shared command ownership, filesystem confinement, authorization and useful failure evidence. Do not leave disabled tools or advertise text search as semantic references.

## Evidence needed to revisit the recommendation

Use a bounded comparison on representative existing Project tasks: symbol navigation/refactoring with aliases and same-name symbols; type-error repair after an edit; and repair when dependencies or semantic startup fail. Compare the current tools with file reads/search plus the Project's own check command on the same starting source and agent configuration.

Record completion correctness, missed references, calls/output/context required, wall time, cold/warm startup and peak memory/resource pressure. Exercise local availability constraints of remote MCP clients; a host's local language server cannot be assumed to see the remote Project. Check existing aggregate operation telemetry if available; never record source, file contents or raw tool results to manufacture usage analytics. Synthetic calls are not user adoption.

No new analytics service, benchmark framework or queue task is proposed here. A future decision can use a small evaluation with explicit acceptance criteria. Until then the concrete decision is to retain the capability and avoid widening its scope; unknown adoption or resource cost is not a claim of zero value or proven savings.

## Research and limits

The repository image pins `typescript-language-server@6.0.1`. The upstream [README](https://github.com/typescript-language-server/typescript-language-server/blob/master/README.md) describes its LSP bridge to TypeScript and the `typescript.tsserverRequest` escape hatch; [configuration documentation](https://github.com/typescript-language-server/typescript-language-server/blob/master/docs/configuration.md) describes TypeScript selection and server settings. Those current docs explain the layers; they do not verify behavior of the installed pin, a deployed image or a proposed replacement. No dependency upgrade or upstream compatibility claim follows from this review.

Runtime/provider usage metrics, representative cross-agent comparisons and measured savings were not available in this source review. The conclusion is a maintainability judgment grounded in the current integration and retained product capabilities, with those limits explicit.
