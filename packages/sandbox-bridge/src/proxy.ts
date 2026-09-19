import type { FenceRecord } from "./types.js";

/**
 * PreviewProxyHandler encapsulates port-forwarding to the running dev server in the sandbox container.
 * 
 * Rules:
 * 1. Checks that preview status is 'ready'.
 * 2. Re-routes path-based requests (/p/:token/*) to the container's internal dev server port (5173).
 * 3. Handles upstream errors gracefully with 502/503 responses.
 */
export class PreviewProxyHandler {
  async handleProxyRequest(
    sandbox: any,
    fence: FenceRecord,
    request: Request,
    subpath: string,
    targetPort = 5173
  ): Promise<Response> {
    if (fence.status !== "ready") {
      return new Response(`Preview is not ready (current status: ${fence.status})`, {
        status: 503,
        headers: { "Content-Type": "text/plain" },
      });
    }

    const url = new URL(request.url);
    const upstreamUrl = new URL(url.toString());
    upstreamUrl.pathname = subpath || "/";

    // Build upstream request preserving method, headers, and body
    const upstreamReq = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers: request.headers,
      body: request.body,
      redirect: "manual",
    });

    try {
      // Use documented containerFetch forwarding primitive on the sandbox instance
      if (typeof sandbox.containerFetch === "function") {
        return await sandbox.containerFetch(upstreamReq, targetPort);
      }
      // Fallback to fetch if containerFetch is not directly available
      return await sandbox.fetch(upstreamReq);
    } catch (err: any) {
      return new Response(`Error proxying to sandbox preview: ${err.message || String(err)}`, {
        status: 502,
        headers: { "Content-Type": "text/plain" },
      });
    }
  }
}
