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
    targetPort = 5173
  ): Promise<Response> {
    if (state.status !== "ready") {
      return new Response(`Workspace is not ready (current status: ${state.status})`, {
        status: 503,
        headers: { "Content-Type": "text/plain" },
      });
    }

    const url = new URL(request.url);
    const upstreamUrl = new URL(url.toString());
    const [pathPart, queryPart] = subpath.split("?");
    const cleanPath = pathPart || "/";
    upstreamUrl.pathname = cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`;
    if (queryPart !== undefined) {
      upstreamUrl.search = queryPart.length > 0 ? `?${queryPart}` : "";
    }

    const upstreamReq = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers: request.headers,
      body: request.body,
      redirect: "manual",
    });

    upstreamReq.headers.set("x-vibeeasy-sandbox-proxy", "1");
    upstreamReq.headers.set("x-vibeeasy-sandbox-port", String(targetPort));

    try {
      return await sandbox.fetch(upstreamReq);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return new Response(`Error proxying to sandbox preview: ${msg}`, {
        status: 502,
        headers: { "Content-Type": "text/plain" },
      });
    }
  }
}
