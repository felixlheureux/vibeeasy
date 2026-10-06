import {
  type PreviewHostPrefix,
  parsePreviewHost,
  projectIdFromProductionHost,
} from "@vibeeasy/contracts";

interface Env {
  APPS_DOMAIN: string;
  PREVIEW_BASE_HOST: string;
  PREVIEW_HOST_PREFIX: PreviewHostPrefix;
  DISPATCH: {
    fetch(request: Request): Promise<Response>;
  };
  PLATFORM: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (
      projectIdFromProductionHost(
        new URL(request.url).hostname,
        env.APPS_DOMAIN,
      )
    )
      return env.DISPATCH.fetch(request);
    if (
      parsePreviewHost(
        new URL(request.url).hostname,
        env.PREVIEW_BASE_HOST,
        env.PREVIEW_HOST_PREFIX,
      )
    )
      return env.PLATFORM.fetch(request);
    return new Response("Not Found", { status: 404 });
  },
};
