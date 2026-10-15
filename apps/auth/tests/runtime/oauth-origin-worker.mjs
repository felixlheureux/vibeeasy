// Test-only provider port fault; the actual Auth entrypoint/SDK/RPC remain in use.
import AuthWorker from "../../src/entrypoint.ts";
export default class OAuthOriginWorker extends AuthWorker {
  constructor(ctx, env) {
    super(ctx, {
      ...env,
      OAUTH_KV: new Proxy(env.OAUTH_KV, {
        get(target, key) {
          if (key === "get")
            return async () => {
              throw Object.assign(
                new TypeError(
                  "Token KV read refused user:grant:opaque-token-canary",
                  {
                    cause: new Error("Distinct token storage connection lost"),
                  },
                ),
                {
                  code: "ECONNRESET",
                  request: { headers: { Authorization: "HEADER_CANARY" } },
                },
              );
            };
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      }),
    });
  }
}
