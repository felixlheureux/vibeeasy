import {
  appIdFromProductionHost,
  productionScriptName,
} from "@vibeeasy/protocol";

interface DispatchEnv {
  APPS_DOMAIN: string;
  DISPATCHER: {
    get(scriptName: string): { fetch(request: Request): Promise<Response> };
  };
}

export default {
  async fetch(request: Request, env: DispatchEnv): Promise<Response> {
    const appId = appIdFromProductionHost(
      new URL(request.url).hostname,
      env.APPS_DOMAIN,
    );
    if (!appId) return new Response("Not Found", { status: 404 });
    try {
      return await env.DISPATCHER.get(productionScriptName(appId)).fetch(
        request,
      );
    } catch (error) {
      console.error("Production dispatch failed", error);
      return new Response("Application unavailable", { status: 502 });
    }
  },
};
