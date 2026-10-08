export type AppBindings = {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  VIBEEASY_APP_ORIGIN: string;
};
export type AppEnv = { Bindings: AppBindings; Variables: { userId: string } };
