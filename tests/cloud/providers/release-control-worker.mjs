import { DurableObject } from "cloudflare:workers";

class ReleaseControl extends DurableObject {
  async fetch(request) {
    const slot = new URL(request.url).pathname.slice(1);
    if (!/^[a-z][a-z0-9-]{0,31}$/.test(slot))
      return new Response(null, { status: 400 });
    const state = (await this.ctx.storage.get(slot)) ?? {
      action: "hold",
      visits: 0,
    };
    if (request.method === "POST") {
      if (
        request.headers.get("authorization") !==
        `Bearer ${this.env.CONTROL_ACCESS}`
      )
        return new Response(null, { status: 404 });
      const action = await request.text();
      if (!["hold", "release", "fail"].includes(action))
        return new Response(null, { status: 400 });
      await this.ctx.storage.put(slot, { action, visits: state.visits });
      return new Response(null, { status: 204 });
    }
    if (
      request.headers.get("authorization") ===
      `Bearer ${this.env.CONTROL_ACCESS}`
    )
      return Response.json(state);
    if (
      request.headers.get("authorization") !== `Bearer ${this.env.BUILD_ACCESS}`
    )
      return new Response(null, { status: 404 });
    await this.ctx.storage.put(slot, { ...state, visits: state.visits + 1 });
    return Response.json({ action: state.action });
  }
}
var stdin_default = {
  fetch(request, env) {
    return env.CONTROL.getByName("release-acceptance").fetch(request);
  },
};

export { ReleaseControl, stdin_default as default };
