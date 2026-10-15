import { z } from "zod";
import { VibeEasyError } from "../errors.js";
import {
  cloudflareCause,
  cloudflareHttpFailure,
  cloudflareJson,
} from "./cloudflare-response.js";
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
    let response: Response | undefined;
    try {
      response = await this.fetcher(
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
        if (
          response.status === 404 &&
          body === undefined &&
          path.startsWith("/")
        ) {
          try {
            await response.body?.cancel();
          } catch (error) {
            throw productionDatabaseFailure(
              "response_cleanup_unknown",
              cloudflareCause(
                error,
                [this.config.apiToken],
                "d1.response_cleanup",
                response,
              ),
            );
          }
          return null;
        }
        const cause = await cloudflareHttpFailure(
          response,
          maxResponseBytes,
          signal,
          [this.config.apiToken],
        );
        if (response.status === 429)
          throw new VibeEasyError("provider.rate_limited", {
            cause,
          });
        throw productionDatabaseFailure(`http_${response.status}`, cause);
      }
      const parsed = envelope.safeParse(
        await cloudflareJson(response, maxResponseBytes, signal),
      );
      if (!parsed.success)
        throw productionDatabaseFailure(
          "invalid_response",
          cloudflareCause(
            new Error(
              "Cloudflare D1 response envelope does not confirm success",
              { cause: parsed.error },
            ),
            [this.config.apiToken],
            "d1.response_validation",
            response,
          ),
        );
      return parsed.data.result;
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      // Fetch/parse messages can contain URLs, bodies or credentials.
      throw productionDatabaseFailure(
        signal.aborted ? "outcome_unknown" : "invalid_or_lost_response",
        cloudflareCause(error, [this.config.apiToken], "d1.request", response),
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
