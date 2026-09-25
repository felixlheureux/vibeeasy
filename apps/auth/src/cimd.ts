/**
 * Safe CIMD Client Metadata Transport Module for Better Auth.
 *
 * Current Upstream & Runtime Capability Evaluation (Cloudflare Workers, compatibility_date 2026-09-21):
 *
 * Better Auth 1.7's `@better-auth/cimd` plugin requires an injected `fetchClientMetadataResource`
 * transport on non-Node runtimes that satisfies the following security contract:
 * 1. Resolves the original hostname exactly once.
 * 2. Rejects if ANY returned address is RFC 6890 special-use, private, loopback, link-local,
 *    metadata, multicast, or reserved.
 * 3. Pins the approved connection target address for the TCP connection.
 * 4. Preserves the original URL hostname as the HTTP Host, TLS SNI, and TLS certificate
 *    verification identity.
 * 5. Refuses redirects (never follows).
 * 6. Preserves the caller's AbortSignal and bounds.
 *
 * Cloudflare Worker Runtime Primitives Assessment:
 * - `node:dns`: In `workerd`, `dns.lookup`, `dns.lookupService`, and `dns.resolve` throw
 *   `ERR_OPTION_NOT_IMPLEMENTED`.
 * - `node:https`: Implemented as a thin wrapper over Web `fetch()`; ignores custom `lookup`
 *   and socket-level address pinning.
 * - `globalThis.fetch`: Resolves hostnames dynamically at the edge on every connection attempt.
 *   A DNS precheck followed by `fetch()` suffers from DNS rebinding / TOCTOU vulnerabilities.
 *   Furthermore, fetching by IP (`https://<ip>/`) sends the IP in TLS SNI and validates the
 *   certificate against the IP rather than the hostname, failing certificate validation for
 *   standard domains.
 * - `cloudflare:sockets`: `connect()` creates a raw TCP socket (not an HTTP client). It does not
 *   support setting an independent TLS SNI / servername when connecting to an IP destination,
 *   so pinning to an IP while validating the certificate for the original domain cannot be achieved.
 *
 * Conclusion & Fail-Closed Invariant:
 * Because the pinned Cloudflare Worker runtime cannot satisfy IP pinning together with original-host
 * TLS verification, VibeEasy refuses to use an unsafe approximation (e.g., DNS precheck + global fetch).
 * Unknown-client CIMD metadata retrieval remains strictly fail-closed.
 * Public clients that cannot use CIMD must use the supported DCR (RFC 7591) compatibility fallback.
 */

export class CimdTransportUnavailableError extends Error {
  constructor(
    message = "CIMD metadata transport is disabled: Cloudflare Worker runtime cannot satisfy DNS-pinning and TLS-verification invariants",
  ) {
    super(message);
    this.name = "CimdTransportUnavailableError";
  }
}

/**
 * Fail-closed transport for Better Auth CIMD plugin.
 * Throws immediately to ensure no unsafe, unpinned network requests can be made.
 */
export async function failClosedCimdFetch(
  _input: RequestInfo | URL,
  _init?: RequestInit,
): Promise<Response> {
  throw new CimdTransportUnavailableError();
}

/** Backwards-compatible alias for existing options references */
export const rejectUnconfiguredCimdFetch = failClosedCimdFetch;
