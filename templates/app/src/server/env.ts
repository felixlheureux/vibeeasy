export type AppBindings = {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  VIBEEASY_APP_ORIGIN: string;
  // Vite serve supplies the fixed capability; Live publication never does.
  VIBEEASY_APP_LOCAL_ORIGIN?: string;
};
export type AppEnv = { Bindings: AppBindings; Variables: { userId: string } };
