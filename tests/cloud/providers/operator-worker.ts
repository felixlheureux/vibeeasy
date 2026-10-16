import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";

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
  SOURCE_CONTROL?: {
    writeB(mode: "reply_lost" | "request_lost"): Promise<unknown>;
    inspect(): Promise<unknown>;
    reconcile(owner: { token: string; epoch: number }): Promise<unknown>;
    stale(owner: { token: string; epoch: number }): Promise<unknown>;
  };
  PLATFORM_OPERATIONS: PlatformOperations;
  MAINTENANCE?: {
    checkpoint(projectId: string, intentId: string): Promise<unknown>;
  };
  ARTIFACTS?: Env["SNAPSHOTS"];
  SOURCE_BACKUPS: Env["SNAPSHOTS"];
  SNAPSHOTS: {
    list?(options: {
      prefix: string;
      limit: number;
    }): Promise<{ objects: { key: string }[]; truncated: boolean }>;
    delete(keys: string[]): Promise<void>;
    head(key: string): Promise<{ size: number } | null>;
    get(
      key: string,
    ): Promise<{ size: number; body: ReadableStream<Uint8Array> } | null>;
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
    if (request.method === "POST" && url.pathname === "/source-control") {
      const input = (await request.json()) as {
        action?: string;
        argument?: unknown;
      };
      if (!env.SOURCE_CONTROL) return new Response(null, { status: 503 });
      if (input.action === "inspect")
        return Response.json(await env.SOURCE_CONTROL.inspect());
      if (
        input.action === "writeB" &&
        ["reply_lost", "request_lost"].includes(String(input.argument))
      )
        return Response.json(
          await env.SOURCE_CONTROL.writeB(
            input.argument as "reply_lost" | "request_lost",
          ),
        );
      if (
        ["reconcile", "stale"].includes(String(input.action)) &&
        input.argument &&
        typeof input.argument === "object"
      ) {
        const owner = input.argument as { token?: unknown; epoch?: unknown };
        if (
          typeof owner.token === "string" &&
          /^[a-f0-9-]{36}$/.test(owner.token) &&
          typeof owner.epoch === "number" &&
          Number.isSafeInteger(owner.epoch) &&
          owner.epoch > 0
        )
          return Response.json(
            input.action === "reconcile"
              ? await env.SOURCE_CONTROL.reconcile({
                  token: owner.token,
                  epoch: owner.epoch,
                })
              : await env.SOURCE_CONTROL.stale({
                  token: owner.token,
                  epoch: owner.epoch,
                }),
          );
      }
      return new Response(null, { status: 400 });
    }
    if (request.method === "POST" && url.pathname === "/copy-build") {
      const input = (await request.json()) as { key?: unknown };
      if (
        !env.ARTIFACTS ||
        typeof input.key !== "string" ||
        !/^deployment-build\/v1\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.json$/.test(
          input.key,
        )
      )
        return new Response(null, { status: 400 });
      const object = await env.ARTIFACTS.get(input.key);
      if (!object) return new Response(null, { status: 404 });
      if (
        object.size >
        DEFAULT_QUOTA_POLICY.deployments.maxBuildArtifactBytes * 2
      ) {
        await object.body.cancel();
        return new Response(null, { status: 413 });
      }
      return new Response(object.body, {
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
        },
      });
    }
    if (
      request.method === "POST" &&
      url.pathname === "/inspect-snapshot-absence"
    ) {
      const input = (await request.json().catch(() => null)) as {
        project_id?: unknown;
      } | null;
      if (
        typeof input?.project_id !== "string" ||
        !canonicalInternalProjectId.test(input.project_id)
      )
        return new Response(null, { status: 400 });
      if (!env.SNAPSHOTS.list) return new Response(null, { status: 503 });
      const result = await env.SNAPSHOTS.list({
        prefix: `development-db/v1/${input.project_id}/`,
        limit: 1,
      });
      return Response.json({
        absent: result.objects.length === 0 && !result.truncated,
      });
    }
    if (request.method === "POST" && url.pathname === "/safety-checkpoint") {
      const input = (await request.json()) as {
        project_id?: unknown;
        intent_id?: unknown;
      };
      if (
        typeof input.project_id !== "string" ||
        !canonicalInternalProjectId.test(input.project_id) ||
        typeof input.intent_id !== "string" ||
        !canonicalInternalProjectId.test(input.intent_id) ||
        !env.MAINTENANCE
      )
        return new Response(null, { status: 400 });
      return Response.json(
        await env.MAINTENANCE.checkpoint(input.project_id, input.intent_id),
      );
    }
    if (
      request.method === "POST" &&
      url.pathname === "/delete-build-artifacts"
    ) {
      const input = (await request.json()) as { keys?: unknown };
      if (
        !env.ARTIFACTS ||
        !Array.isArray(input.keys) ||
        input.keys.length > 100 ||
        !input.keys.every(
          (key) =>
            typeof key === "string" &&
            /^deployment-build\/v1\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.json$/.test(
              key,
            ),
        )
      )
        return new Response(null, { status: 400 });
      await env.ARTIFACTS.delete(input.keys);
      for (const key of input.keys)
        if (await env.ARTIFACTS.head(key))
          return new Response(null, { status: 409 });
      return Response.json({ deleted: input.keys.length });
    }
    if (
      request.method === "POST" &&
      ["/inspect-source", "/copy-source", "/delete-source"].includes(
        url.pathname,
      )
    ) {
      const input = (await request.json().catch(() => null)) as {
        project_id?: unknown;
        key?: unknown;
        keys?: unknown;
      } | null;
      // Object names alone do not prove ownership. The caller supplies exact keys
      // from PostgreSQL records for its owned Project; no bucket scan is allowed.
      const keys =
        url.pathname !== "/delete-source" ? [input?.key] : input?.keys;
      if (
        typeof input?.project_id !== "string" ||
        !canonicalInternalProjectId.test(input.project_id) ||
        !Array.isArray(keys) ||
        keys.length > 1000 ||
        !keys.every(
          (key) =>
            typeof key === "string" &&
            /^development-source\/v1\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.tar\.zst$/.test(
              key,
            ),
        )
      )
        return new Response("Invalid request", { status: 400 });
      if (url.pathname === "/inspect-source") {
        const object = await env.SOURCE_BACKUPS.head(keys[0] as string);
        if (!object) return new Response("Source absent", { status: 404 });
        return Response.json({ sizeBytes: object.size });
      }
      if (url.pathname === "/copy-source") {
        const object = await env.SOURCE_BACKUPS.get(keys[0] as string);
        if (!object) return new Response(null, { status: 404 });
        if (
          object.size > DEFAULT_QUOTA_POLICY.workspace.maxSourceArchiveBytes
        ) {
          await object.body.cancel();
          return new Response(null, { status: 413 });
        }
        return new Response(object.body, {
          headers: {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "no-store",
          },
        });
      }
      await env.SOURCE_BACKUPS.delete(keys as string[]);
      for (const key of keys as string[])
        if (await env.SOURCE_BACKUPS.head(key))
          return new Response("Source deletion not settled", { status: 409 });
      return Response.json({ deleted: keys.length });
    }
    if (request.method === "POST" && url.pathname === "/inspect-snapshot") {
      const input = (await request.json().catch(() => null)) as {
        project_id?: unknown;
        key?: unknown;
        marker?: unknown;
      } | null;
      if (
        typeof input?.project_id !== "string" ||
        !canonicalInternalProjectId.test(input.project_id) ||
        typeof input.key !== "string" ||
        !input.key.startsWith(`development-db/v1/${input.project_id}/`) ||
        !/^[0-9a-f]{64}\.sql$/.test(input.key.split("/").at(-1) ?? "") ||
        input.key.split("/").length !== 4 ||
        typeof input.marker !== "string" ||
        !/^(?:LIFECYCLE_cloud-[0-9a-f]{8}_[12]|DEVELOPMENT_e2e-[0-9a-f]{12})$/.test(
          input.marker,
        )
      )
        return new Response("Invalid request", { status: 400 });
      const object = await env.SNAPSHOTS.get(input.key);
      if (!object) return new Response("Snapshot absent", { status: 404 });
      const bound = DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes;
      if (object.size > bound) {
        await object.body.cancel();
        return new Response("Snapshot exceeds bound", { status: 413 });
      }
      const reader = object.body.getReader();
      const chunks: Uint8Array[] = [];
      let sizeBytes = 0;
      try {
        for (;;) {
          const next = await reader.read();
          if (next.done) break;
          sizeBytes += next.value.byteLength;
          if (sizeBytes > bound) {
            await reader.cancel();
            return new Response("Snapshot exceeds bound", { status: 413 });
          }
          chunks.push(next.value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(sizeBytes);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      return Response.json({
        sha256: Array.from(hash, (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(""),
        sizeBytes,
        markerFound: new TextDecoder().decode(bytes).includes(input.marker),
      });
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
