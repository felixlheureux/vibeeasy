import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";
import {
  ListProjectsInputSchema,
  ProjectsListResultSchema,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createDatabaseClient } from "@vibeeasy/db";
import { z } from "zod";
import { MAX_TOOL_CALLS, REQUEST_TIMEOUT_MS } from "./config.js";
import { boundedJson } from "./lm-studio.js";

export class OAuthHostError extends Error {}

export const PLUGIN_NAME = "vibeeasy-development";
export const PLUGIN_ID = `mcp/${PLUGIN_NAME}`;
export const target = getEnvironmentConfig("development");
export const coordinates = getDerivedCoordinates(target);
export function installation() {
  const config = { url: coordinates.mcpResourceUrl };
  const link = new URL("lmstudio://add_mcp");
  link.searchParams.set("name", PLUGIN_NAME);
  link.searchParams.set(
    "config",
    Buffer.from(JSON.stringify(config)).toString("base64"),
  );
  return {
    config: { mcpServers: { [PLUGIN_NAME]: config } },
    link: link.toString(),
  };
}

export async function preflight(
  fetchFn: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  const request = async (url: string, method = "GET") => {
    try {
      return await fetchFn(url, {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new OAuthHostError(
        "Development OAuth endpoint unavailable (details suppressed)",
      );
    }
  };
  const challenge = await request(coordinates.mcpResourceUrl, "POST");
  const metadataUrl = new URL(
    "/.well-known/oauth-protected-resource/mcp",
    target.platformUrl,
  ).toString();
  const header = challenge.headers.get("www-authenticate") ?? "";
  await challenge.body?.cancel();
  if (
    challenge.status !== 401 ||
    !header.includes(`resource_metadata="${metadataUrl}"`)
  )
    throw new OAuthHostError(
      "Development MCP did not advertise the canonical OAuth resource challenge",
    );
  const read = async (url: string) => {
    const response = await request(url);
    if (!response.ok) {
      await response.body?.cancel();
      throw new OAuthHostError(
        `Development OAuth metadata HTTP ${response.status}`,
      );
    }
    return boundedJson(response);
  };
  const resource = z
    .object({
      resource: z.string(),
      authorization_servers: z.array(z.string()),
    })
    .safeParse(await read(metadataUrl));
  if (
    !resource.success ||
    resource.data.resource !== coordinates.mcpResourceUrl ||
    !resource.data.authorization_servers.includes(coordinates.authIssuerUrl)
  )
    throw new OAuthHostError(
      "Development protected-resource metadata disagrees with canonical target",
    );
  const metadata = z
    .object({
      issuer: z.string(),
      authorization_endpoint: z.string(),
      token_endpoint: z.string(),
      registration_endpoint: z.string().optional(),
    })
    .safeParse(
      await read(
        new URL(
          "/.well-known/oauth-authorization-server/api/auth",
          target.authUrl,
        ).toString(),
      ),
    );
  if (!metadata.success || metadata.data.issuer !== coordinates.authIssuerUrl)
    throw new OAuthHostError(
      "Development authorization-server metadata disagrees with canonical issuer",
    );
  for (const endpoint of [
    metadata.data.authorization_endpoint,
    metadata.data.token_endpoint,
    metadata.data.registration_endpoint,
  ].filter((value): value is string => !!value)) {
    const url = new URL(endpoint);
    if (
      url.origin !== target.authUrl ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    )
      throw new OAuthHostError(
        "Development OAuth metadata contains an unexpected endpoint",
      );
  }
  return {
    challenge: 401,
    registration_advertised: !!metadata.data.registration_endpoint,
  };
}

/** Native plugin output is evidence; model prose and reasoning are discarded. */
export function verifyPluginResult(value: unknown) {
  const response = z
    .object({ output: z.array(z.object({ type: z.string() }).passthrough()) })
    .safeParse(value);
  if (!response.success)
    throw new OAuthHostError(
      "Malformed native chat response (values suppressed)",
    );
  const calls = response.data.output.filter(
    (item) => item.type === "tool_call",
  );
  if (
    !calls.length ||
    calls.length > MAX_TOOL_CALLS ||
    response.data.output.some((item) => item.type === "invalid_tool_call")
  )
    throw new OAuthHostError(
      "Missing, invalid or over-budget native plugin calls",
    );
  return calls.map((item) => {
    const call = z
      .object({
        tool: z.literal("projects.list"),
        arguments: z.record(z.string(), z.unknown()),
        output: z.string(),
        provider_info: z.object({
          type: z.literal("plugin"),
          plugin_id: z.literal(PLUGIN_ID),
        }),
      })
      .safeParse(item);
    if (!call.success)
      throw new OAuthHostError(
        "Native call did not use the configured projects.list plugin",
      );
    const args = ListProjectsInputSchema.safeParse(call.data.arguments);
    if (
      !args.success ||
      Object.keys(call.data.arguments).some(
        (key) => !Object.hasOwn(args.data, key),
      ) ||
      args.data.cursor ||
      args.data.include_archived
    )
      throw new OAuthHostError(
        "Unexpected projects.list arguments; use a first active page",
      );
    let output: unknown;
    try {
      output = JSON.parse(call.data.output);
    } catch {
      throw new OAuthHostError(
        "Native tool output is not structured JSON (values suppressed)",
      );
    }
    // Hosts may return the complete MCP result or its structuredContent directly.
    const envelope = z
      .object({
        isError: z.boolean().optional(),
        structuredContent: z.unknown().optional(),
      })
      .passthrough()
      .safeParse(output);
    if (envelope.success && envelope.data.isError)
      throw new OAuthHostError(
        "VibeEasy tool returned an error; reconnect through normal OAuth",
      );
    const parsed = ProjectsListResultSchema.safeParse(
      envelope.success && envelope.data.structuredContent !== undefined
        ? envelope.data.structuredContent
        : output,
    );
    if (
      !parsed.success ||
      !parsed.data.projects.length ||
      !ListProjectsInputSchema.safeParse({ limit: parsed.data.projects.length })
        .success ||
      new Set(parsed.data.projects.map((project) => project.id)).size !==
        parsed.data.projects.length
    )
      throw new OAuthHostError(
        "Expected a structured nonempty Project list for the dedicated acceptance account",
      );
    for (const project of parsed.data.projects) {
      try {
        parseProjectId(project.id);
      } catch {
        throw new OAuthHostError("Tool returned a noncanonical Project ID");
      }
    }
    return parsed.data;
  });
}

/** Fixture-only independent oracle. No writes or arbitrary account/source dumps. */
export async function verifyAccount(
  databaseUrl: string,
  email: string,
  lists: ReturnType<typeof verifyPluginResult>,
) {
  const db = createDatabaseClient({
    connectionString: databaseUrl,
    connectionTimeoutMillis: REQUEST_TIMEOUT_MS,
    statement_timeout: REQUEST_TIMEOUT_MS,
  });
  try {
    await db.query("BEGIN READ ONLY");
    for (const list of lists) {
      const ids = list.projects.map((project) => parseProjectId(project.id));
      const result = await db.query<{ id: string; name: string }>(
        'SELECT p.id, p.name FROM projects p JOIN workspace_members m ON m.workspace_id = p.workspace_id JOIN "user" u ON u.id = m.user_id WHERE u.email = $1 AND p.id = ANY($2::uuid[]) AND p.archived_at IS NULL LIMIT $3',
        [email, ids, ids.length],
      );
      if (
        result.rows.length !== ids.length ||
        list.projects.some(
          (project) =>
            !result.rows.some(
              (row) =>
                row.id === parseProjectId(project.id) &&
                row.name === project.name,
            ),
        )
      )
        throw new OAuthHostError(
          "Plugin Project result disagrees with dedicated account PostgreSQL truth",
        );
    }
    await db.query("COMMIT");
  } catch {
    throw new OAuthHostError(
      "Independent account verification failed (database details suppressed)",
    );
  } finally {
    await db.end();
  }
}
