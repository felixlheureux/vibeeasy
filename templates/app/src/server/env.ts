export type AppBindings = {
  DB: D1Database;
  // Verification-only runtime projection; absent until managed provisioning ships.
  VIBEEASY_INTERNAL_ACCOUNTS?: string;
  BETTER_AUTH_SECRET: string;
  VIBEEASY_APP_ORIGIN: string;
};
export type AppEnv = { Bindings: AppBindings; Variables: { userId: string } };
