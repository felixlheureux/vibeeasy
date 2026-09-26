import {
  productionScriptName,
  projectIdFromProductionHost,
} from "@vibeeasy/contracts";

interface DispatchEnv {
  APPS_DOMAIN: string;
  DISPATCHER: {
    get(scriptName: string): { fetch(request: Request): Promise<Response> };
  };
}

export default {
  async fetch(request: Request, env: DispatchEnv): Promise<Response> {
    const projectId = projectIdFromProductionHost(
      new URL(request.url).hostname,
      env.APPS_DOMAIN,
    );
    if (!projectId) return new Response("Not Found", { status: 404 });
    try {
      return await env.DISPATCHER.get(productionScriptName(projectId)).fetch(
        request,
      );
    } catch (error) {
      console.error("Production dispatch failed", error);
      return new Response("Application unavailable", { status: 502 });
    }
  },
};
