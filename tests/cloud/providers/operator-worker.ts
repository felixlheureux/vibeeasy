interface PlatformOperations {
  destroyWorkspaceCompute(
    projectId: string,
    reason: {
      purpose: "owned_test_reset" | "cleanup" | "operator_retirement";
      correlationId: string;
    },
  ): Promise<{ destroyed: true }>;
}

interface Env {
  PLATFORM_OPERATIONS: PlatformOperations;
  SNAPSHOTS: {
    delete(keys: string[]): Promise<void>;
    head(key: string): Promise<unknown | null>;
  };
}

const canonicalInternalProjectId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ status: "ok" });
    }
    if (request.method === "POST" && url.pathname === "/delete-snapshots") {
      const input = (await request.json().catch(() => null)) as {
        project_id?: unknown;
        keys?: unknown;
      } | null;
      if (
        typeof input?.project_id !== "string" ||
        !canonicalInternalProjectId.test(input.project_id) ||
        !Array.isArray(input.keys) ||
        input.keys.length > 1000 ||
        !input.keys.every(
          (key) =>
            typeof key === "string" &&
            key.startsWith(`development-db/v1/${input.project_id}/`) &&
            /^[0-9a-f]{64}\.sql$/.test(key.split("/").at(-1) ?? "") &&
            key.split("/").length === 4,
        )
      )
        return new Response("Invalid request", { status: 400 });
      await env.SNAPSHOTS.delete(input.keys);
      for (const key of input.keys) {
        if ((await env.SNAPSHOTS.head(key)) !== null)
          return new Response("Snapshot deletion not settled", { status: 409 });
      }
      return Response.json({ deleted: input.keys.length });
    }
    if (request.method !== "POST" || url.pathname !== "/destroy") {
      return new Response("Not found", { status: 404 });
    }
    const body = (await request.json().catch(() => null)) as {
      project_id?: unknown;
      purpose?: unknown;
      correlation_id?: unknown;
    } | null;
    if (
      typeof body?.project_id !== "string" ||
      !canonicalInternalProjectId.test(body.project_id) ||
      !["owned_test_reset", "cleanup", "operator_retirement"].includes(
        String(body.purpose),
      ) ||
      typeof body.correlation_id !== "string" ||
      !/^[0-9a-f-]{36}$/.test(body.correlation_id)
    ) {
      return new Response("Invalid request", { status: 400 });
    }
    return Response.json(
      await env.PLATFORM_OPERATIONS.destroyWorkspaceCompute(body.project_id, {
        purpose: body.purpose as
          | "owned_test_reset"
          | "cleanup"
          | "operator_retirement",
        correlationId: body.correlation_id,
      }),
    );
  },
};
