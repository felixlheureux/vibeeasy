import { projectIdFromProductionHost } from "@vibeeasy/contracts";

interface Env {
  APPS_DOMAIN: string;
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
    return env.PLATFORM.fetch(request);
  },
};
