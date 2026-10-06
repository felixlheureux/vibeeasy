import { z } from "zod";
import { VibeEasyError } from "../errors.js";
import {
  type ProductionDatabaseObservation,
  type ProductionDatabaseProvider,
  productionDatabaseFailure,
} from "./production-database.js";

const identity = z.object({ uuid: z.uuid(), name: z.string().min(1).max(256) });
const database = identity.extend({
  jurisdiction: z.enum(["", "eu", "us", "fedramp"]).nullish(),
  read_replication: z.object({ mode: z.enum(["auto", "disabled"]) }),
  version: z.literal("production"),
});
const envelope = z.object({ success: z.literal(true), result: z.unknown() });
// Small control-plane wire safety bounds, not customer data/product quotas.
const maxResponseBytes = 64 * 1024;
const pageSize = 10;
const maxPages = 10;

async function boundedJson(response: Response): Promise<unknown> {
  if (!response.body) throw productionDatabaseFailure("invalid_response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes)
        throw productionDatabaseFailure("response_limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const joined = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(joined));
}

/** Credentials are isolated here; no SDK automatic POST retries. */
export class CloudflareD1 implements ProductionDatabaseProvider {
  readonly accountId: string;
  constructor(
    private readonly config: { accountId: string; apiToken: string },
    private readonly fetcher: typeof fetch = (input, init) =>
      fetch(input, init),
  ) {
    if (!/^[0-9a-f]{32}$/.test(config.accountId) || !config.apiToken.trim())
      throw productionDatabaseFailure("configuration");
    this.accountId = config.accountId;
  }

  private async request(
    path: string,
    signal: AbortSignal,
    body?: unknown,
  ): Promise<unknown | null> {
    try {
      const response = await this.fetcher(
        `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/d1/database${path}`,
        {
          method: body === undefined ? "GET" : "POST",
          headers: {
            Authorization: `Bearer ${this.config.apiToken}`,
            "Content-Type": "application/json",
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal,
          redirect: "manual",
        },
      );
      if (!response.ok) {
        await response.body?.cancel();
        if (
          response.status === 404 &&
          body === undefined &&
          path.startsWith("/")
        )
          return null;
        if (response.status === 429)
          throw new VibeEasyError("provider.rate_limited", {
            cause: new Error("d1_rate_limited"),
          });
        throw productionDatabaseFailure(`http_${response.status}`);
      }
      const parsed = envelope.safeParse(await boundedJson(response));
      if (!parsed.success) throw productionDatabaseFailure("invalid_response");
      return parsed.data.result;
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      // Fetch/parse messages can contain URLs, bodies or credentials.
      throw productionDatabaseFailure(
        signal.aborted ? "outcome_unknown" : "invalid_or_lost_response",
      );
    }
  }

  async list(
    name: string,
    signal: AbortSignal,
  ): Promise<readonly { id: string; name: string }[]> {
    const matches: { id: string; name: string }[] = [];
    for (let page = 1; page <= maxPages; page++) {
      const query = new URLSearchParams({
        name,
        page: String(page),
        per_page: String(pageSize),
      });
      const parsed = z
        .array(identity)
        .max(pageSize)
        .safeParse(await this.request(`?${query}`, signal));
      if (!parsed.success) throw productionDatabaseFailure("invalid_response");
      for (const item of parsed.data) {
        if (item.name === name)
          matches.push({ id: item.uuid, name: item.name });
        if (matches.length > 1) return matches;
      }
      // Do not trust total_count: the documented count ignores search parameters.
      if (parsed.data.length < pageSize) return matches;
    }
    throw productionDatabaseFailure("inventory_limit");
  }

  private observation(value: unknown): ProductionDatabaseObservation {
    const parsed = database.safeParse(value);
    if (!parsed.success) throw productionDatabaseFailure("invalid_response");
    return {
      id: parsed.data.uuid,
      name: parsed.data.name,
      jurisdiction: parsed.data.jurisdiction || "none",
      readReplication: parsed.data.read_replication.mode,
    };
  }

  async create(
    name: string,
    signal: AbortSignal,
  ): Promise<ProductionDatabaseObservation> {
    return this.observation(
      await this.request("", signal, {
        name,
        read_replication: { mode: "disabled" },
      }),
    );
  }

  async get(
    id: string,
    signal: AbortSignal,
  ): Promise<ProductionDatabaseObservation | null> {
    if (!z.uuid().safeParse(id).success)
      throw productionDatabaseFailure("invalid_identity");
    const result = await this.request(`/${id}`, signal);
    return result === null ? null : this.observation(result);
  }
}
