interface SandboxStub {
  destroy(): Promise<void>;
}

interface SandboxNamespace {
  get(id: unknown): unknown;
  idFromName(name: string): unknown;
}

interface Env {
  DESTRUCTOR_TOKEN: string;
  Sandbox: SandboxNamespace;
}

const canonicalUuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (
      request.method !== "POST" ||
      request.headers.get("Authorization") !== `Bearer ${env.DESTRUCTOR_TOKEN}`
    ) {
      return new Response("Not found", { status: 404 });
    }

    const body = (await request.json().catch(() => null)) as {
      sandbox_name?: unknown;
    } | null;
    if (
      typeof body?.sandbox_name !== "string" ||
      !canonicalUuid.test(body.sandbox_name)
    ) {
      return new Response("Invalid request", { status: 400 });
    }

    const stub = env.Sandbox.get(
      env.Sandbox.idFromName(body.sandbox_name),
    ) as SandboxStub;
    await stub.destroy();
    return Response.json({ destroyed: true });
  },
};
