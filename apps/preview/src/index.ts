interface Env {
  PLATFORM: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return env.PLATFORM.fetch(request);
  },
};
