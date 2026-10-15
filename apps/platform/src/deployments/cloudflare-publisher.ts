import { z } from "zod";
import { getDiagnosticContext, VibeEasyError } from "../errors.js";
import { digest } from "./build-artifact.js";
import {
  cloudflareProductionUploadMetadata,
  verifyCloudflareProductionAuthBindings,
  verifyCloudflareProductionDatabaseBinding,
} from "./cloudflare-production-bindings.js";
import {
  cloudflareBytes,
  cloudflareCause,
  cloudflareHttpFailure,
  cloudflareJson,
} from "./cloudflare-response.js";
import { assertProductionDatabaseBinding } from "./production-database-binding.js";
import {
  candidateAssetManifest,
  candidateTags,
  type ProductionPublisher,
  type PublicationInput,
  publicationFailure,
  userWorkerCandidateName,
} from "./publication.js";

const envelope = z.object({ success: z.literal(true), result: z.unknown() });
// Bounded small provider control responses; customer artifacts use their own quota.
const controlBytes = 256 * 1024;
const sessionSchema = z.object({
  jwt: z.string().min(1),
  buckets: z
    .array(z.array(z.string().regex(/^[a-f0-9]{32}$/)))
    .optional()
    .default([]),
});
const receiptSchema = z.object({
  dispatch_namespace: z.string(),
  script: z.object({
    id: z.string(),
    tag: z.string().min(1),
    etag: z.string().min(1),
    has_assets: z.boolean(),
    has_modules: z.boolean(),
    tags: z.array(z.string()),
  }),
});
export function moduleContentType(path: string): string {
  if (/\.(js|mjs)$/.test(path)) return "application/javascript+module";
  if (path.endsWith(".wasm")) return "application/wasm";
  if (/\.(txt|html|css|json)$/.test(path)) return "text/plain";
  if (path.endsWith(".bin")) return "application/octet-stream";
  throw publicationFailure("publication_module_type", "never");
}
function assetContentType(path: string): string {
  const extension = path.split(".").at(-1) ?? "";
  const types: Record<string, string> = {
    html: "text/html",
    css: "text/css",
    js: "application/javascript",
    mjs: "application/javascript",
    json: "application/json",
    svg: "image/svg+xml",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    ico: "image/x-icon",
    woff: "font/woff",
    woff2: "font/woff2",
    txt: "text/plain",
    wasm: "application/wasm",
    map: "application/json",
  };
  return types[extension] ?? "application/octet-stream";
}
/** Narrow no-retry REST adapter. Account token and short-lived asset JWT stay here. */
export class CloudflareProductionPublisher implements ProductionPublisher {
  readonly accountId: string;
  readonly namespace: string;
  private readonly base: string;
  constructor(
    private readonly config: {
      accountId: string;
      namespace: string;
      apiToken: string;
    },
    private readonly fetcher: typeof fetch = (input, init) =>
      fetch(input, init),
  ) {
    if (
      !/^[a-f0-9]{32}$/.test(config.accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,62}$/.test(config.namespace) ||
      !config.apiToken.trim()
    )
      throw publicationFailure("publication_configuration", "never");
    this.accountId = config.accountId;
    this.namespace = config.namespace;
    this.base = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}`;
  }
  private path(input: PublicationInput) {
    if (input.database) assertProductionDatabaseBinding(input.database);
    if (
      input.database &&
      (input.database.projectId !== input.projectId ||
        input.database.deploymentId !== input.artifact.deploymentId ||
        input.database.checkpointId !== input.artifact.checkpointId ||
        input.database.manifestSha256 !==
          input.artifact.migrationManifestSha256 ||
        input.database.resourceScope !== this.accountId)
    )
      throw publicationFailure("publication_binding_provenance", "never");
    return `/workers/dispatch/namespaces/${this.namespace}/scripts/${userWorkerCandidateName(input.projectId, input.artifact.deploymentId)}`;
  }
  private async request(
    path: string,
    signal: AbortSignal,
    method = "GET",
    body?: BodyInit,
    token = this.config.apiToken,
  ): Promise<Response> {
    try {
      return await this.fetcher(`${this.base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(typeof body === "string"
            ? { "Content-Type": "application/json" }
            : {}),
        },
        ...(body === undefined ? {} : { body }),
        signal,
        redirect: "manual",
      });
    } catch (error) {
      throw publicationFailure(
        "publication_transport_unknown",
        "unknown",
        cloudflareCause(
          error,
          [this.config.apiToken, token],
          "publication.transport",
        ),
      );
    }
  }
  private async json(
    response: Response,
    signal: AbortSignal,
    secrets: readonly string[] = [],
  ): Promise<unknown> {
    const known = [this.config.apiToken, ...secrets];
    if (!response.ok)
      throw publicationFailure(
        `publication_http_${response.status}`,
        "unknown",
        await cloudflareHttpFailure(response, controlBytes, signal, known),
      );
    try {
      const parsed = envelope.safeParse(
        await cloudflareJson(response, controlBytes, signal),
      );
      if (!parsed.success)
        throw new Error(
          "Cloudflare publication response envelope does not confirm success",
          { cause: parsed.error },
        );
      return parsed.data.result;
    } catch (error) {
      throw publicationFailure(
        "publication_response_unknown",
        "unknown",
        cloudflareCause(error, known, "publication.response", response),
      );
    }
  }
  private async inspectCandidate(input: PublicationInput, signal: AbortSignal) {
    const path = this.path(input);
    const response = await this.request(path, signal);
    if (response.status === 404) {
      try {
        await response.body?.cancel();
      } catch (error) {
        throw publicationFailure(
          "publication_response_cleanup_unknown",
          "unknown",
          cloudflareCause(
            error,
            [this.config.apiToken, input.auth?.secret ?? ""],
            "publication.response_cleanup",
            response,
          ),
        );
      }
      return { status: "missing" as const };
    }
    const result = await this.json(response, signal);
    // Real WfP GET also returns HTTP 200 with explicit script:null for absence.
    const absent = z
      .object({
        dispatch_namespace: z.literal(this.namespace),
        script: z.null(),
      })
      .safeParse(result);
    if (absent.success) return { status: "missing" as const };
    const detail = receiptSchema.safeParse(result);
    if (!detail.success)
      throw publicationFailure(
        "publication_receipt_inspection_unknown",
        "unknown",
        new Error("Cloudflare returned invalid script metadata", {
          cause: detail.error,
        }),
      );
    if (
      !detail.data.script.has_assets ||
      !detail.data.script.has_modules ||
      detail.data.dispatch_namespace !== this.namespace ||
      detail.data.script.id !==
        userWorkerCandidateName(input.projectId, input.artifact.deploymentId) ||
      JSON.stringify([...detail.data.script.tags].sort()) !==
        JSON.stringify(candidateTags(input).sort())
    )
      return { status: "mismatch" as const };
    const settings = z
      .object({
        compatibility_date: z.string(),
        compatibility_flags: z.array(z.string()).optional().default([]),
        bindings: z.array(
          z.unknown().transform((value, ctx) => {
            if (
              !value ||
              typeof value !== "object" ||
              !("name" in value) ||
              typeof value.name !== "string" ||
              !("type" in value) ||
              typeof value.type !== "string"
            ) {
              ctx.addIssue({ code: "custom", message: "Invalid binding" });
              return z.NEVER;
            }
            return {
              name: value.name,
              type: value.type,
              ...(value.type === "d1" &&
              "database_id" in value &&
              typeof value.database_id === "string"
                ? { database_id: value.database_id }
                : {}),
              ...(value.name !== "BETTER_AUTH_SECRET" &&
              value.type === "plain_text" &&
              "text" in value &&
              typeof value.text === "string"
                ? { text: value.text }
                : {}),
            };
          }),
        ),
      })
      .safeParse(
        await this.json(await this.request(`${path}/settings`, signal), signal),
      );
    if (!settings.success)
      throw publicationFailure(
        "publication_settings_inspection_unknown",
        "unknown",
        new Error("Cloudflare returned invalid script settings", {
          cause: settings.error,
        }),
      );
    let authBindingCount: number;
    try {
      authBindingCount = await verifyCloudflareProductionAuthBindings(
        input.auth,
        settings.data,
      );
      verifyCloudflareProductionDatabaseBinding(
        input.database,
        this.accountId,
        settings.data,
      );
    } catch (error) {
      if (
        error instanceof VibeEasyError &&
        [
          "publication_auth_settings_mismatch",
          "binding_settings_mismatch",
        ].includes(getDiagnosticContext(error)?.provider_failure_kind ?? "")
      )
        return { status: "mismatch" as const };
      throw publicationFailure(
        "publication_settings_inspection_unknown",
        "unknown",
        error,
      );
    }
    if (
      settings.data.compatibility_date !== input.payload.compatibilityDate ||
      JSON.stringify([...settings.data.compatibility_flags].sort()) !==
        JSON.stringify([...input.payload.compatibilityFlags].sort()) ||
      settings.data.bindings.length !==
        1 + (input.database ? 1 : 0) + authBindingCount ||
      !settings.data.bindings.some(
        (b) => b.name === "ASSETS" && b.type === "assets",
      )
    )
      return { status: "mismatch" as const };
    const content = await this.request(`${path}/content`, signal);
    if (!content.ok) {
      throw publicationFailure(
        "publication_content_unavailable",
        "unknown",
        await cloudflareHttpFailure(content, controlBytes, signal, [
          this.config.apiToken,
          input.auth?.secret ?? "",
        ]),
      );
    }
    if (content.headers.get("cf-entrypoint") !== "index.js") {
      await content.body?.cancel();
      return { status: "mismatch" as const };
    }
    // Cloudflare returns multipart modules. Bound the wire before parsing multipart.
    const moduleBytes = input.payload.modules.reduce(
      (size, entry) => size + Buffer.from(entry.bytes, "base64").length,
      0,
    );
    const bytes = await cloudflareBytes(
      content,
      moduleBytes + input.payload.modules.length * 4096 + 4096,
      signal,
    );
    try {
      const form = await new Response(new Uint8Array(bytes).buffer, {
        headers: content.headers,
      }).formData();
      const parts = [...form.entries()];
      if (parts.length !== input.payload.modules.length)
        return { status: "mismatch" as const };
      for (const entry of input.payload.modules) {
        const matches = parts.filter(([name]) => name === entry.path);
        const part = matches[0]?.[1];
        if (
          matches.length !== 1 ||
          part === undefined ||
          (typeof part !== "string" && part.name !== entry.path) ||
          digest(
            typeof part === "string"
              ? Buffer.from(part, "utf8")
              : new Uint8Array(await part.arrayBuffer()),
          ) !== digest(Buffer.from(entry.bytes, "base64"))
        )
          return { status: "mismatch" as const };
      }
    } catch (error) {
      throw publicationFailure(
        "publication_content_inspection_unknown",
        "unknown",
        error,
      );
    }
    return {
      status: "ready" as const,
      receipt: { tag: detail.data.script.tag, etag: detail.data.script.etag },
    };
  }
  private async prepareAssets(
    input: PublicationInput,
    signal: AbortSignal,
  ): Promise<string> {
    // Reject unsupported module forms before any provider side effect.
    for (const module of input.payload.modules) moduleContentType(module.path);
    const manifest = candidateAssetManifest(input);
    const session = sessionSchema.parse(
      await this.json(
        await this.request(
          `${this.path(input)}/assets-upload-session`,
          signal,
          "POST",
          JSON.stringify({ manifest }),
        ),
        signal,
      ),
    );
    if (!session.buckets.length) return session.jwt;
    const byHash = new Map(
      input.payload.assets.map((entry) => [
        manifest[`/${entry.path}`]?.hash,
        entry,
      ]),
    );
    const requested = new Set<string>();
    let completion: string | undefined;
    for (const bucket of session.buckets) {
      if (!bucket.length) throw publicationFailure("publication_asset_bucket");
      const form = new FormData();
      for (const hash of bucket) {
        const entry = byHash.get(hash);
        if (!entry || requested.has(hash))
          throw publicationFailure("publication_asset_bucket");
        requested.add(hash);
        form.set(
          hash,
          new Blob([entry.bytes], { type: assetContentType(entry.path) }),
          hash,
        );
      }
      const result = z
        .object({ jwt: z.string().min(1).optional() })
        .parse(
          await this.json(
            await this.request(
              "/workers/assets/upload?base64=true",
              signal,
              "POST",
              form,
              session.jwt,
            ),
            signal,
            [session.jwt],
          ),
        );
      if (result.jwt) completion = result.jwt;
    }
    if (!completion) throw publicationFailure("publication_assets_incomplete");
    return completion;
  }
  private async uploadCandidate(
    input: PublicationInput,
    completionToken: string,
    signal: AbortSignal,
  ): Promise<void> {
    const metadata = cloudflareProductionUploadMetadata(
      input.database,
      this.accountId,
      {
        main_module: "index.js",
        compatibility_date: input.payload.compatibilityDate,
        compatibility_flags: input.payload.compatibilityFlags,
      },
      input.auth,
    );
    const form = new FormData();
    form.set(
      "metadata",
      new Blob(
        [
          JSON.stringify({
            ...metadata,
            bindings: [
              ...metadata.bindings,
              { type: "assets", name: "ASSETS" },
            ],
            tags: candidateTags(input),
            assets: {
              jwt: completionToken,
              config: {
                html_handling: "auto-trailing-slash",
                not_found_handling: "single-page-application",
              },
            },
          }),
        ],
        { type: "application/json" },
      ),
    );
    for (const module of input.payload.modules)
      form.set(
        module.path,
        new Blob([Buffer.from(module.bytes, "base64")], {
          type: moduleContentType(module.path),
        }),
        module.path,
      );
    await this.json(
      await this.request(this.path(input), signal, "PUT", form),
      signal,
      [completionToken, input.auth?.secret ?? ""],
    );
  }
  private failure(
    error: unknown,
    input: PublicationInput,
    phase: string,
    extra: readonly string[] = [],
  ): never {
    const secrets = [this.config.apiToken, input.auth?.secret ?? "", ...extra];
    if (error instanceof VibeEasyError) {
      error.cause = cloudflareCause(error.cause, secrets, phase);
      throw error;
    }
    throw publicationFailure(
      "publication_inspection_or_outcome_unknown",
      "unknown",
      cloudflareCause(error, secrets, phase),
    );
  }
  async inspect(
    input: PublicationInput,
    signal: AbortSignal,
  ): ReturnType<ProductionPublisher["inspect"]> {
    try {
      return await this.inspectCandidate(input, signal);
    } catch (error) {
      this.failure(error, input, "publication.inspect");
    }
  }
  async prepare(input: PublicationInput, signal: AbortSignal): Promise<string> {
    try {
      return await this.prepareAssets(input, signal);
    } catch (error) {
      this.failure(error, input, "publication.prepare");
    }
  }
  async upload(
    input: PublicationInput,
    completionToken: string,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      return await this.uploadCandidate(input, completionToken, signal);
    } catch (error) {
      this.failure(error, input, "publication.upload", [completionToken]);
    }
  }
}
