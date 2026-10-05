export interface AuthOptionsOverrides {
  rateLimitEnabled?: boolean;
}

export function authOptions(baseURL: string, overrides?: AuthOptionsOverrides) {
  return {
    baseURL,
    emailAndPassword: { enabled: true },
    rateLimit: {
      storage: "database" as const,
      modelName: "rateLimit",
      enabled: overrides?.rateLimitEnabled ?? false,
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
    },
  };
}
