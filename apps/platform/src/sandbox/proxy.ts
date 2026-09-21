import type { WorkspaceStatusResult } from "./workspace.js";

export interface FetchableSandbox {
  fetch: (request: Request) => Promise<Response>;
}

export class SandboxProxyHandler {
  async handleProxyRequest(
    sandbox: FetchableSandbox,
    state: WorkspaceStatusResult,
    request: Request,
    subpath: string,
    targetPort = 5173,
  ): Promise<Response> {
    if (state.status !== "ready") {
      return new Response(
        `Workspace is not ready (current status: ${state.status})`,
        {
          status: 503,
          headers: { "Content-Type": "text/plain" },
        },
      );
    }

    const url = new URL(request.url);
    const [pathPart, queryPart] = subpath.split("?");
    const cleanPath = pathPart || "/";
    const normalizedPath = cleanPath.startsWith("/")
      ? cleanPath
      : `/${cleanPath}`;
    const queryString =
      queryPart !== undefined && queryPart.length > 0 ? `?${queryPart}` : "";
    const upstreamUrl = `http://localhost:${targetPort}${normalizedPath}${queryString}`;

    const headers = new Headers(request.headers);
    headers.set("Host", `localhost:${targetPort}`);
    headers.set("x-forwarded-host", url.host);
    headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
    headers.set("x-vibeeasy-sandbox-proxy", "1");
    headers.set("x-vibeeasy-sandbox-port", String(targetPort));
    headers.set("cf-container-target-port", String(targetPort));

    const upstreamInit: RequestInit = {
      method: request.method,
      headers,
      redirect: "manual",
    };
    if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
      upstreamInit.body = request.body;
    }

    const canRetry = request.method === "GET" || request.method === "HEAD";
    const maxAttempts = canRetry ? 3 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const upstreamReq = new Request(upstreamUrl.toString(), upstreamInit);
      try {
        const res = await sandbox.fetch(upstreamReq);
        if (canRetry && res.status >= 500 && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 100 * attempt));
          continue;
        }
        return res;
      } catch (err: unknown) {
        if (canRetry && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 100 * attempt));
          continue;
        }
        const msg = err instanceof Error ? err.message : String(err);
        return new Response(`Error proxying to sandbox preview: ${msg}`, {
          status: 502,
          headers: { "Content-Type": "text/plain" },
        });
      }
    }
    return new Response("Unexpected proxy termination", { status: 502 });
  }
}
