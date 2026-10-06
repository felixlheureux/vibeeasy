import { type PreviewHostPrefix, parsePreviewHost } from "@vibeeasy/contracts";

interface Env {
  PREVIEW_BASE_HOST: string;
  PREVIEW_HOST_PREFIX: PreviewHostPrefix;
  PLATFORM: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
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
