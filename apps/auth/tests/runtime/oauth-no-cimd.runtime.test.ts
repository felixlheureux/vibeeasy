import {
  createExecutionContext,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { createOAuthAuthorizationServer } from "../../src/oauth.js";

it("does not advertise or fetch CIMD without global_fetch_strictly_public", async () => {
  const server = createOAuthAuthorizationServer(env);
  const ctx = createExecutionContext();
  try {
    const response = await server.fetch(
      new Request(
        `${env.BETTER_AUTH_URL}/.well-known/oauth-authorization-server`,
      ),
      env,
      ctx,
    );
    expect(await response.json()).toHaveProperty(
      "client_id_metadata_document_supported",
      false,
    );
    await expect(
      server
        .getOAuthApi(env)
        .lookupClient("https://chatgpt.com/oauth/client.json"),
    ).rejects.toThrow("global_fetch_strictly_public");
  } finally {
    await waitOnExecutionContext(ctx);
  }
});
