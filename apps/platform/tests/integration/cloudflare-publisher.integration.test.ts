import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { expect, inject, it, vi } from "vitest";
import { CloudflareProductionPublisher } from "../../src/deployments/cloudflare-publisher.js";
import { liveAppAuthResolver } from "../../src/deployments/live-app-auth.js";
import { ProductionDatabaseBindingResolver } from "../../src/deployments/production-database-binding.js";
import {
  candidateAssetManifest,
  candidateTags,
  userWorkerCandidateName,
} from "../../src/deployments/publication.js";
import { projectPrivateError, publicError } from "../../src/errors.js";
import { publicationFixture } from "./support/publication-fixture.js";

it("preserves publisher transport/HTTP/partial/cleanup evidence without another upload", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    const auth = await liveAppAuthResolver(
      "0123456789abcdef0123456789abcdef",
      "apps.vibeeasy.dev",
    )(f.projectId);
    const input = {
      projectId: f.projectId,
      artifact: f.artifact,
      payload: f.payload,
      auth,
    };
    const token = "owned-account-token";
    for (const kind of [
      "transport",
      "401",
      "403",
      "429",
      "503",
      "malformed",
      "oversized",
      "cleanup",
    ]) {
      const status = /^\d+$/.test(kind) ? Number(kind) : 503;
      const cancel = vi.fn(() => {
        if (kind === "cleanup")
          throw new Error("owned publisher cancellation failed");
      });
      const fetcher = vi.fn<typeof fetch>(async () => {
        if (kind === "transport")
          throw new Error(`owned publication reply lost ${auth?.secret}`, {
            cause: Object.assign(new Error(`owned socket reset ${token}`), {
              code: "ECONNRESET",
            }),
          });
        if (kind === "oversized" || kind === "cleanup")
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new Uint8Array(257 * 1024));
              },
              cancel,
            }),
            { status },
          );
        if (kind === "malformed")
          return new Response("BODY_CANARY malformed", { status });
        return Response.json(
          {
            errors: [
              {
                code: 10021,
                message: `owned publication authorization denied ${token} ${auth?.secret}`,
                source: "SOURCE_CANARY",
              },
            ],
            result: { source: "BODY_CANARY" },
          },
          { status, headers: { "cf-ray": "abcdef0123456789-AMS" } },
        );
      });
      const provider = new CloudflareProductionPublisher(
        {
          accountId: f.provider.accountId,
          namespace: f.provider.namespace,
          apiToken: token,
        },
        fetcher,
      );
      const error = await provider
        .upload(input, "owned-completion-token", AbortSignal.timeout(30000))
        .catch((error) => error);
      expect(error).toMatchObject({
        code: "deployment.failed",
        outcome: "unknown",
      });
      const evidence = projectPrivateError(error).evidence;
      const text = JSON.stringify(evidence);
      expect(text).not.toMatch(/owned-account-token|BODY_CANARY|SOURCE_CANARY/);
      if (auth) expect(text).not.toContain(auth.secret);
      if (kind === "transport") {
        expect(text).toContain("owned publication reply lost");
        expect(text).toContain("owned socket reset");
      } else {
        expect(evidence.nodes).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              fields: expect.objectContaining({ status }),
            }),
          ]),
        );
        expect(text).toContain(
          kind === "malformed"
            ? "Cloudflare response JSON is malformed"
            : kind === "oversized" || kind === "cleanup"
              ? "Cloudflare response byte limit exceeded"
              : "owned publication authorization denied",
        );
      }
      if (kind === "cleanup")
        expect(text).toContain("owned publisher cancellation failed");
      expect(JSON.stringify(publicError(error))).not.toContain(token);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0]?.[1]?.method).toBe("PUT");
    }
  } finally {
    await f.cleanup();
  }
});

it("distinguishes failed multipart/settings observation from a verified mismatch with read-only requests", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    const input = {
      projectId: f.projectId,
      artifact: f.artifact,
      payload: f.payload,
    };
    let invalidSettings = false;
    let invalidReceipt = false;
    let receiptMismatch = false;
    let contentFailure: "read" | "cleanup" | undefined;
    const fetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).endsWith("/settings"))
        return Response.json({
          success: true,
          result: invalidSettings
            ? { bindings: "invalid" }
            : {
                compatibility_date: f.payload.compatibilityDate,
                bindings: [{ name: "ASSETS", type: "assets" }],
              },
        });
      if (String(url).endsWith("/content") && contentFailure) {
        const limit =
          f.payload.modules.reduce(
            (size, entry) => size + Buffer.from(entry.bytes, "base64").length,
            0,
          ) +
          f.payload.modules.length * 4096 +
          4096;
        return new Response(
          new ReadableStream({
            start(controller) {
              if (contentFailure === "read")
                controller.error(
                  new Error("owned candidate content reset owned-token"),
                );
              else controller.enqueue(new Uint8Array(limit + 1));
            },
            cancel() {
              throw new Error("owned candidate content cancellation failed");
            },
          }),
          { headers: { "cf-entrypoint": "index.js" } },
        );
      }
      if (String(url).endsWith("/content"))
        return new Response("MODULE_BODY_CANARY", {
          headers: {
            "cf-entrypoint": "index.js",
            "Content-Type": "multipart/form-data; boundary=fixture",
          },
        });
      return Response.json({
        success: true,
        result: {
          dispatch_namespace: f.provider.namespace,
          script: {
            id: invalidReceipt
              ? 123
              : userWorkerCandidateName(f.projectId, f.deploymentId),
            tag: "fixture-tag",
            etag: "fixture-etag",
            has_assets: !receiptMismatch,
            has_modules: true,
            tags: candidateTags(input),
          },
        },
      });
    });
    const provider = new CloudflareProductionPublisher(
      {
        accountId: f.provider.accountId,
        namespace: f.provider.namespace,
        apiToken: "owned-token",
      },
      fetcher,
    );
    const error = await provider
      .inspect(input, AbortSignal.timeout(30000))
      .catch((error) => error);
    expect(error).toMatchObject({
      code: "deployment.failed",
      outcome: "unknown",
    });
    const evidence = projectPrivateError(error).evidence;
    expect(JSON.stringify(evidence)).toMatch(/multipart|formData|FormData/);
    expect(JSON.stringify(evidence)).not.toContain("MODULE_BODY_CANARY");
    invalidSettings = true;
    const settingsError = await provider
      .inspect(input, AbortSignal.timeout(30000))
      .catch((error) => error);
    expect(settingsError).toMatchObject({
      code: "deployment.failed",
      outcome: "unknown",
    });
    expect(
      JSON.stringify(projectPrivateError(settingsError).evidence),
    ).toContain("Cloudflare returned invalid script settings");
    invalidSettings = false;
    invalidReceipt = true;
    const metadataError = await provider
      .inspect(input, AbortSignal.timeout(30000))
      .catch((error) => error);
    expect(
      JSON.stringify(projectPrivateError(metadataError).evidence),
    ).toContain("Cloudflare returned invalid script metadata");
    invalidReceipt = false;
    receiptMismatch = true;
    expect(await provider.inspect(input, AbortSignal.timeout(30000))).toEqual({
      status: "mismatch",
    });
    receiptMismatch = false;
    for (const kind of ["read", "cleanup"] as const) {
      contentFailure = kind;
      const error = await provider
        .inspect(input, AbortSignal.timeout(30000))
        .catch((error) => error);
      const evidence = projectPrivateError(error).evidence;
      expect(evidence.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fields: expect.objectContaining({ status: 200 }),
          }),
        ]),
      );
      expect(JSON.stringify(evidence)).toContain(
        kind === "read"
          ? "owned candidate content reset [REDACTED]"
          : "Cloudflare response byte limit exceeded",
      );
      if (kind === "cleanup")
        expect(JSON.stringify(evidence)).toContain(
          "owned candidate content cancellation failed",
        );
      expect(JSON.stringify(evidence)).not.toContain("owned-token");
    }
    expect(
      fetcher.mock.calls.every((call) => (call[1]?.method ?? "GET") === "GET"),
    ).toBe(true);
  } finally {
    await f.cleanup();
  }
});

it.each([
  { accountsEnabled: false, existingCandidate: false },
  { accountsEnabled: true, existingCandidate: false },
  { accountsEnabled: true, existingCandidate: true },
])(
  "maps exact assets/modules, DB, Accounts=$accountsEnabled and existing=$existingCandidate, isolates credentials and verifies downloaded modules",
  async ({ accountsEnabled, existingCandidate }) => {
    const f = await publicationFixture(inject("databaseUrl"));
    try {
      const input = {
        projectId: f.projectId,
        artifact: f.artifact,
        payload: f.payload,
        ...(accountsEnabled
          ? {
              auth: await liveAppAuthResolver(
                "0123456789abcdef0123456789abcdef",
                "apps.vibeeasy.dev",
              )(f.projectId),
            }
          : {}),
        database: await new ProductionDatabaseBindingResolver(
          f.db,
          f.provider.accountId,
        ).resolve(
          parseProjectId(formatProjectId(f.projectId)),
          f.deploymentId,
          f.artifact.migrationManifestSha256,
        ),
      };
      const manifest = candidateAssetManifest(input);
      const hashes = Object.values(manifest).map((entry) => entry.hash);
      const name = userWorkerCandidateName(f.projectId, f.deploymentId);
      const path = `/workers/dispatch/namespaces/${f.provider.namespace}/scripts/${name}`;
      let ready = existingCandidate;
      let missingHttp404 = false;
      let codeMismatch = false;
      let tagMismatch = false;
      let bindingMismatch = false;
      let authMismatch:
        | "none"
        | "type"
        | "origin"
        | "duplicate"
        | "unexpected"
        | "verifier"
        | "extra" = "none";
      let bucketIndex = 0;
      let failAsset = false;
      let reuseAssets = false;
      const envelope = (result: unknown) =>
        Response.json({ success: true, result });
      const fetcher = vi.fn<typeof fetch>(async (url, init) => {
        const request = new Request(url, init);
        const target = new URL(request.url);
        expect(target.origin).toBe("https://api.cloudflare.com");
        expect(request.redirect).toBe("manual");
        if (target.pathname.endsWith("/assets-upload-session")) {
          expect(request.method).toBe("POST");
          expect(request.headers.get("authorization")).toBe(
            "Bearer private-account-token",
          );
          expect(await request.json()).toEqual({ manifest });
          return envelope({
            jwt: "private-session-token",
            buckets: reuseAssets ? [] : hashes.map((hash) => [hash]),
          });
        }
        if (target.pathname.endsWith("/assets/upload")) {
          expect(request.headers.get("authorization")).toBe(
            "Bearer private-session-token",
          );
          expect(target.searchParams.get("base64")).toBe("true");
          if (failAsset) {
            failAsset = false;
            return new Response(null, { status: 503 });
          }
          const form = await request.formData();
          const hash = hashes[bucketIndex++];
          expect([...form.keys()]).toEqual([hash]);
          const file = form.get(hash ?? "");
          expect(file).toBeInstanceOf(File);
          if (!file || typeof file === "string")
            throw new Error("Missing upload");
          const expected = f.payload.assets.find(
            (entry) => manifest[`/${entry.path}`]?.hash === hash,
          );
          expect(await file.text()).toBe(expected?.bytes);
          return envelope(
            bucketIndex === hashes.length
              ? { jwt: "private-completion-token" }
              : {},
          );
        }
        if (request.method === "PUT") {
          const form = await request.formData();
          const metadata = form.get("metadata");
          if (!metadata || typeof metadata === "string")
            throw new Error("Missing metadata");
          expect(JSON.parse(await metadata.text())).toMatchObject({
            main_module: "index.js",
            bindings: [
              { type: "d1", name: "DB", database_id: f.providerId },
              ...(input.auth
                ? [
                    {
                      type: "secret_text",
                      name: "BETTER_AUTH_SECRET",
                      text: input.auth.secret,
                    },
                    {
                      type: "plain_text",
                      name: "VIBEEASY_APP_ORIGIN",
                      text: input.auth.origin,
                    },
                  ]
                : []),
              { type: "assets", name: "ASSETS" },
            ],
            keep_bindings: [],
            tags: candidateTags(input),
            assets: { jwt: "private-completion-token" },
          });
          for (const module of input.payload.modules) {
            const part = form.get(module.path);
            if (!part || typeof part === "string")
              throw new Error("Missing module");
            expect(
              Buffer.from(await part.arrayBuffer()).toString("base64"),
            ).toBe(module.bytes);
          }
          ready = true;
          return envelope({});
        }
        if (target.pathname.endsWith("/content")) {
          const form = new FormData();
          for (const module of f.payload.modules)
            form.set(
              module.path,
              new Blob(
                [
                  codeMismatch
                    ? "different"
                    : Buffer.from(module.bytes, "base64"),
                ],
                { type: "application/javascript+module" },
              ),
              module.path,
            );
          return new Response(form, {
            headers: { "cf-entrypoint": "index.js" },
          });
        }
        if (target.pathname.endsWith("/settings"))
          return envelope({
            compatibility_date: f.payload.compatibilityDate,
            compatibility_flags: [],
            bindings: [
              {
                name: "DB",
                type: "d1",
                database_id: bindingMismatch ? newUuidV7() : f.providerId,
              },
              ...(input.auth
                ? [
                    {
                      name: "BETTER_AUTH_SECRET",
                      type:
                        authMismatch === "type" ? "plain_text" : "secret_text",
                    },
                    {
                      name: "VIBEEASY_APP_ORIGIN",
                      type: "plain_text",
                      text:
                        authMismatch === "origin"
                          ? "https://wrong.example"
                          : input.auth.origin,
                    },
                    ...(authMismatch === "verifier"
                      ? [
                          {
                            type: "plain_text",
                            name: "VIBEEASY_INTERNAL_ACCOUNTS",
                            text: "obsolete-verifier",
                          },
                        ]
                      : []),
                  ]
                : []),
              ...(authMismatch === "duplicate" || authMismatch === "unexpected"
                ? [{ name: "BETTER_AUTH_SECRET", type: "secret_text" }]
                : []),
              ...(authMismatch === "extra"
                ? [{ name: "UNEXPECTED", type: "plain_text", text: "extra" }]
                : []),
              { type: "assets", name: "ASSETS" },
            ],
          });
        expect(target.pathname).toBe(
          `/client/v4/accounts/${f.provider.accountId}${path}`,
        );
        return ready
          ? envelope({
              dispatch_namespace: f.provider.namespace,
              script: {
                id: name,
                tag: "provider-immutable-tag",
                etag: "content-etag",
                has_assets: true,
                has_modules: true,
                tags: tagMismatch ? [] : candidateTags(input),
              },
            })
          : missingHttp404
            ? new Response(null, { status: 404 })
            : envelope({
                dispatch_namespace: f.provider.namespace,
                script: null,
              });
      });
      const provider = new CloudflareProductionPublisher(
        {
          accountId: f.provider.accountId,
          namespace: f.provider.namespace,
          apiToken: "private-account-token",
        },
        fetcher,
      );
      const signal = AbortSignal.timeout(30_000);
      let completion = "unused-for-existing-candidate";
      if (existingCandidate) {
        // A retained candidate after a lost acknowledgement is read-only: no PUT.
        expect(await provider.inspect(input, signal)).toEqual({
          status: "ready",
          receipt: { tag: "provider-immutable-tag", etag: "content-etag" },
        });
        expect(
          fetcher.mock.calls.every(
            (call) => (call[1]?.method ?? "GET") === "GET",
          ),
        ).toBe(true);
      } else {
        expect(await provider.inspect(input, signal)).toEqual({
          status: "missing",
        });
        missingHttp404 = true;
        expect(await provider.inspect(input, signal)).toEqual({
          status: "missing",
        });
        completion = await provider.prepare(input, signal);
        await provider.upload(input, completion, signal);
      }
      expect(await provider.inspect(input, signal)).toEqual({
        status: "ready",
        receipt: { tag: "provider-immutable-tag", etag: "content-etag" },
      });
      for (const kind of accountsEnabled
        ? (["type", "origin", "duplicate", "verifier", "extra"] as const)
        : (["unexpected", "extra"] as const)) {
        authMismatch = kind;
        expect(await provider.inspect(input, signal)).toEqual({
          status: "mismatch",
        });
      }
      authMismatch = "none";
      codeMismatch = true;
      expect(await provider.inspect(input, signal)).toEqual({
        status: "mismatch",
      });
      codeMismatch = false;
      tagMismatch = true;
      expect(await provider.inspect(input, signal)).toEqual({
        status: "mismatch",
      });
      tagMismatch = false;
      bindingMismatch = true;
      expect(await provider.inspect(input, signal)).toEqual({
        status: "mismatch",
      });
      failAsset = true;
      await expect(provider.prepare(input, signal)).rejects.toThrow();
      reuseAssets = true;
      expect(await provider.prepare(input, signal)).toBe(
        "private-session-token",
      );
      const calls = fetcher.mock.calls.length;
      await expect(
        provider.upload(
          { ...input, database: { ...input.database } },
          completion,
          signal,
        ),
      ).rejects.toThrow();
      expect(fetcher.mock.calls).toHaveLength(calls);
      expect(
        fetcher.mock.calls.filter((call) => call[1]?.method === "PUT"),
      ).toHaveLength(existingCandidate ? 0 : 1);
      if (input.auth) {
        for (const transportFailure of [false, true]) {
          const rejected = new CloudflareProductionPublisher(
            {
              accountId: f.provider.accountId,
              namespace: f.provider.namespace,
              apiToken: "private-account-token",
            },
            async () => {
              if (transportFailure) throw new Error(input.auth?.secret);
              return new Response(input.auth?.secret, { status: 503 });
            },
          );
          let failure: unknown;
          try {
            await rejected.upload(input, completion, signal);
          } catch (error) {
            failure = error;
          }
          expect(failure).toBeInstanceOf(Error);
          if (!(failure instanceof Error))
            throw new Error("Missing semantic error");
          expect(failure.message.includes(input.auth.secret)).toBe(false);
          expect(
            failure.cause instanceof Error &&
              failure.cause.message.includes(input.auth.secret),
          ).toBe(false);
        }
      }
    } finally {
      await f.cleanup();
    }
  },
);
