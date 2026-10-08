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
import { publicationFixture } from "./support/publication-fixture.js";

it.each([
  { accountsEnabled: false, verifierEnabled: false },
  { accountsEnabled: true, verifierEnabled: false },
  { accountsEnabled: true, verifierEnabled: true },
])(
  "maps exact assets/modules, DB, Accounts=$accountsEnabled and verifier=$verifierEnabled, isolates credentials and verifies downloaded modules",
  async ({ accountsEnabled, verifierEnabled }) => {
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
      let ready = verifierEnabled;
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
                    ...(verifierEnabled
                      ? [
                          {
                            type: "plain_text",
                            name: "VIBEEASY_INTERNAL_ACCOUNTS",
                            text:
                              authMismatch === "verifier"
                                ? "wrong"
                                : await input.auth.legacyVerifier?.(),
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
      if (verifierEnabled) {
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
        ? verifierEnabled
          ? (["type", "origin", "duplicate", "verifier", "extra"] as const)
          : (["type", "origin", "duplicate", "extra"] as const)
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
      ).toHaveLength(verifierEnabled ? 0 : 1);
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
